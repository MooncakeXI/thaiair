import {describe, expect, it} from "vitest";
import {airQuality, methodLabel, nearestStation, readingFor} from "./readings";
import type {Station} from "./types";

const station = {
  observed: {pm25: 12, level: "ดีมาก", color: "blue"},
  forecasts: [{horizon_hours: 3, pm25: 18, level: "ดี", color: "green", method: "model"}],
} as Station;

describe("readingFor", () => {
  it("returns observed data for now and the matching forecast for the future", () => {
    expect(readingFor(station, 0).pm25).toBe(12);
    expect(readingFor(station, 3).pm25).toBe(18);
    expect(readingFor(station, 6).pm25).toBeNull();
  });

  it("labels baseline forecasts honestly", () => {
    expect(methodLabel("persistence")).toContain("baseline");
  });

  it("uses US AQI+ by default and can switch to the Thai standard", () => {
    expect(airQuality(18, "us").level).toBe("ปานกลาง");
    expect(airQuality(18, "th").level).toBe("ดี");
    expect(airQuality(9.09, "us").level).toBe("ดี");
  });

  it("finds the station nearest to the user's coordinates", () => {
    const far = {...station, station_id: "far", latitude: 13.9, longitude: 100.7};
    const near = {...station, station_id: "near", latitude: 13.756, longitude: 100.502};
    expect(nearestStation([far, near] as Station[], 13.755, 100.501)?.station_id).toBe("near");
  });
});
