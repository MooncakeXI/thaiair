"use client";

import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import type {CSSProperties} from "react";
import {MapLoader} from "./MapLoader";
import {WeatherPanel} from "./WeatherPanel";
import {methodLabel, nearestStation, QUALITY_LEVELS, readingFor, thaiTime, type AirQualityStandard} from "@/lib/readings";
import type {MapData} from "@/lib/types";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export function Dashboard() {
  const [data, setData] = useState<MapData | null>(null);
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [horizonIndex, setHorizonIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [standard, setStandard] = useState<AirQualityStandard>("us");
  const geolocationRequested = useRef(false);

  const load = useCallback(async () => {
    const slowTimer = window.setTimeout(() => setSlow(true), 3500);
    try {
      const response = await fetch(`${API_URL}/map-data`);
      if (!response.ok) throw new Error(`API ตอบ ${response.status}`);
      const payload: MapData = await response.json();
      setError("");
      setData(payload);
      setSelectedId((current) => current && payload.stations.some((s) => s.station_id === current)
        ? current
        : payload.stations.find((s) => s.freshness === "fresh")?.station_id ?? payload.stations[0]?.station_id ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      window.clearTimeout(slowTimer);
      setSlow(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(load, 0);
    const timer = window.setInterval(load, data?.source_status === "snapshot" ? 10_000 : 5 * 60 * 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [data?.source_status, load]);

  useEffect(() => {
    if (!data || geolocationRequested.current || !navigator.geolocation) return;
    geolocationRequested.current = true;
    const candidates = data.stations.filter((station) => station.freshness === "fresh");
    const fallbackId = candidates[0]?.station_id ?? data.stations[0]?.station_id ?? null;
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const closest = nearestStation(candidates.length ? candidates : data.stations, coords.latitude, coords.longitude);
      if (closest) setSelectedId((current) => current === null || current === fallbackId ? closest.station_id : current);
    }, () => {}, {enableHighAccuracy: false, timeout: 8_000, maximumAge: 5 * 60 * 1000});
  }, [data]);

  const horizons = data
    ? [0, ...data.available_horizons.filter((hours) => hours !== 0)]
    : [0, 3, 6, 9, 12, 15, 18, 21, 24];
  const safeIndex = Math.min(horizonIndex, horizons.length - 1);
  const horizon = horizons[safeIndex];
  const selected = data?.stations.find((station) => station.station_id === selectedId);
  const reading = selected ? readingFor(selected, horizon, standard) : null;
  const readingTime = horizon === 0 ? reading?.timestamp : reading?.predicted_for;
  const lastHorizon = horizons.at(-1) ?? 0;
  const lastReading = selected ? readingFor(selected, lastHorizon, standard) : null;
  const lastReadingTime = lastHorizon === 0 ? lastReading?.timestamp : lastReading?.predicted_for;
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("th");
    if (!needle) return data?.stations ?? [];
    return (data?.stations ?? []).filter((station) =>
      `${station.name} ${station.station_id}`.toLocaleLowerCase("th").includes(needle));
  }, [data, query]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="ThaiAir หน้าแรก">
          <span className="brand-mark" aria-hidden="true">อ</span><span>ThaiAir</span>
        </a>
        <div className="topbar-actions">
          <button
            className="standard-toggle"
            onClick={() => setStandard((current) => current === "us" ? "th" : "us")}
            aria-label={`มาตรฐาน ${standard === "us" ? "US AQI+; กดเพื่อเปลี่ยนเป็น AQI ไทย" : "AQI ไทย; กดเพื่อเปลี่ยนเป็น US AQI+"}`}
          >
            {standard === "us" ? "US AQI+" : "AQI ไทย"}<span>เปลี่ยน</span>
          </button>
          <div className={`live-badge ${data?.source_status === "live" ? "is-live" : "is-snapshot"}`}>
            {data?.source_status === "live" ? "ข้อมูลสด" : "ข้อมูลสำรอง"}
          </div>
        </div>
      </header>

      <section className="hero" id="top">
        <div>
          <p className="eyebrow">Bangkok · PM2.5 forecast map</p>
          <h1><span>วันนี้ถึงพรุ่งนี้</span><span>อากาศเป็นไง?</span></h1>
        </div>
        <p>ดู PM2.5 อุณหภูมิ และโอกาสฝน พร้อมพยากรณ์ล่วงหน้าทุก 3 ชั่วโมง รอบกรุงเทพฯ 25 กิโลเมตร</p>
      </section>

      <section className="workspace" aria-busy={!data && !error}>
        <div className="map-panel">
          {!data && !error && <div className="map-loading">{slow ? "กำลังปลุกเซิร์ฟเวอร์ฟรี อาจใช้เวลาประมาณหนึ่งนาที…" : "กำลังโหลดข้อมูลล่าสุด…"}</div>}
          {error && <div className="map-loading error-state"><strong>เชื่อมต่อข้อมูลไม่ได้</strong><span>{error}</span><button onClick={load}>ลองอีกครั้ง</button></div>}
          {data && <MapLoader stations={data.stations} horizon={horizon} standard={standard} selectedId={selectedId} onSelect={setSelectedId} />}
          <div className="map-hint">คลิกจุดสถานีเพื่อดูข้อมูล</div>
          <div className="map-legend" aria-label="ระดับ PM2.5">
            {QUALITY_LEVELS[standard].map(([, label, color]) =>
              <span key={label}><i style={{backgroundColor: color}} />{label}</span>)}
          </div>
        </div>

        <aside className="detail-panel">
          <div className="time-control">
            <div><span>ช่วงเวลา</span><strong>{thaiTime(readingTime)}</strong></div>
            <input
              aria-label="เลือกเวลาพยากรณ์"
              aria-valuetext={thaiTime(readingTime)}
              type="range"
              min="0"
              max={Math.max(horizons.length - 1, 0)}
              step="1"
              value={safeIndex}
              onChange={(event) => setHorizonIndex(Number(event.target.value))}
            />
            <div className="time-ticks"><span>{thaiTime(selected?.observed.timestamp)}</span><span>{thaiTime(lastReadingTime)}</span></div>
          </div>

          {selected && reading ? (
            <article className="reading-card" style={{"--tone": reading.color} as CSSProperties}>
              <div className="station-heading"><div><span>สถานีที่เลือก</span><h2>{selected.name}</h2></div><i /></div>
              <div className="reading"><strong>{reading.pm25 ?? "—"}</strong><span>µg/m³<br />PM2.5</span></div>
              <div className="level-pill">{standard === "us" ? "US AQI+" : "AQI ไทย"} · {reading.level}</div>
              <WeatherPanel station={selected} targetTime={readingTime} />
              <dl>
                <div><dt>{horizon === 0 ? "เวลาตรวจวัด" : "เวลาที่พยากรณ์"}</dt><dd>{thaiTime(readingTime)}</dd></div>
                <div><dt>แหล่งข้อมูล</dt><dd>{selected.provider}</dd></div>
                <div><dt>วิธีคาดการณ์</dt><dd>{horizon === 0 ? "ค่าตรวจวัด" : methodLabel(reading.method)}</dd></div>
                <div><dt>ความสดของข้อมูล</dt><dd>{selected.freshness === "fresh" ? "ไม่เกิน 3 ชั่วโมง" : selected.freshness === "stale" ? "เก่ากว่า 3 ชั่วโมง" : "ข้อมูลเก่าเกินไป"}</dd></div>
              </dl>
              <p className="disclaimer">ค่าพยากรณ์จากแบบจำลองเพื่อการศึกษา ไม่ใช่คำแนะนำทางการแพทย์</p>
            </article>
          ) : <div className="empty-card">เลือกสถานีบนแผนที่เพื่อดูรายละเอียด</div>}

          <details className="station-browser">
            <summary><span>ค้นหา/เลือกสถานีอื่น</span><strong>{data?.stations.length ?? 0} สถานี</strong></summary>
            <div className="station-browser-content">
              <label htmlFor="station-search">ค้นหาสถานี</label>
              <input id="station-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ชื่อหรือรหัสสถานี" />
              <div className="station-list">
                {filtered.map((station) => {
                  const stationReading = readingFor(station, horizon, standard);
                  return <button className={station.station_id === selectedId ? "selected" : ""} key={station.station_id} onClick={() => setSelectedId(station.station_id)}>
                    <i style={{backgroundColor: stationReading.color}} /><span><strong>{station.name}</strong><small>{stationReading.pm25 === null ? "ข้อมูลไม่พอ" : `${stationReading.pm25} µg/m³`}</small></span>
                  </button>;
                })}
              </div>
            </div>
          </details>
        </aside>
      </section>

      <footer>
        <span>อัปเดตล่าสุด {thaiTime(data?.refreshed_at)}</span>
        <span>ข้อมูลจาก OpenAQ และ Open-Meteo · แผนที่ © OpenStreetMap contributors</span>
      </footer>
    </main>
  );
}
