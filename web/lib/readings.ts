import type {Reading, Station} from "./types";

export type AirQualityStandard = "us" | "th";

type AirQualityLevel = readonly [limit: number, label: string, color: string];

export const QUALITY_LEVELS: Record<AirQualityStandard, readonly AirQualityLevel[]> = {
  us: [
    [9, "ดี", "#67c6a3"],
    [35.4, "ปานกลาง", "#f3d451"],
    [55.4, "ไม่ดีต่อกลุ่มเสี่ยง", "#f39b4a"],
    [125.4, "ไม่ดีต่อสุขภาพ", "#e46666"],
    [225.4, "ไม่ดีต่อสุขภาพอย่างมาก", "#9b6bc6"],
    [Infinity, "อันตราย", "#7e405a"],
  ],
  th: [
    [15, "ดีมาก", "#58bcd5"],
    [25, "ดี", "#67c6a3"],
    [37.5, "ปานกลาง", "#f3d451"],
    [75, "เริ่มมีผลกระทบ", "#f39b4a"],
    [Infinity, "มีผลกระทบ", "#e46666"],
  ],
};

export function airQuality(pm25: number | null, standard: AirQualityStandard) {
  if (pm25 === null) return {level: "ข้อมูลไม่พอ", color: "#9aa7a5"};
  // US EPA truncates PM2.5 to one decimal before applying AQI breakpoints.
  const value = standard === "us" ? Math.floor(Math.max(pm25, 0) * 10) / 10 : pm25;
  const [, level, color] = QUALITY_LEVELS[standard].find(([limit]) => value <= limit)!;
  return {level, color};
}

export function readingFor(station: Station, horizon: number, standard: AirQualityStandard = "us"): Reading {
  const reading = horizon === 0 ? station.observed : station.forecasts.find((item) => item.horizon_hours === horizon) ?? {
    pm25: null,
    level: "ข้อมูลไม่พอ",
    color: "#9aa7a5",
    method: "unavailable",
    horizon_hours: horizon,
  };
  return {...reading, ...airQuality(reading.pm25, standard)};
}

export function nearestStation(stations: Station[], latitude: number, longitude: number): Station | undefined {
  const radians = Math.PI / 180;
  const score = (station: Station) => {
    const latitudeDelta = (station.latitude - latitude) * radians;
    const longitudeDelta = (station.longitude - longitude) * radians;
    return Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(latitude * radians) * Math.cos(station.latitude * radians) * Math.sin(longitudeDelta / 2) ** 2;
  };
  return stations.reduce<Station | undefined>((closest, station) =>
    !closest || score(station) < score(closest) ? station : closest, undefined);
}

export function thaiTime(value?: string): string {
  if (!value) return "—";
  const normalized = /[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(normalized)) + " น.";
}

export function methodLabel(method?: string): string {
  if (method === "model") return "โมเดลพยากรณ์";
  if (method === "persistence") return "ใช้ค่าล่าสุด (baseline)";
  return "ข้อมูลไม่พอสำหรับพยากรณ์";
}
