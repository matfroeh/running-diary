// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { addDays, mondayOf } from "../src/lib/dates";
import { formatPace, formatTime, parseKm, parseTime } from "../src/lib/format";
import { importFile } from "../src/lib/importFile";
import { getIntervals } from "../src/lib/intervals";
import { getPeriods, getStats } from "../src/lib/stats";

const bytes = (data: string | Uint8Array) =>
  new Uint8Array(typeof data === "string" ? new TextEncoder().encode(data) : data).buffer as ArrayBuffer;

test("weeks start on Monday, also when the clocks change", () => {
  expect(mondayOf("2026-03-29")).toBe("2026-03-23");
  expect(mondayOf("2026-03-23")).toBe("2026-03-23");
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
});

test("rounds times without showing 60 seconds", () => {
  expect(formatTime(3758.69)).toBe("1:02:39");
  expect(formatTime(299.7)).toBe("5:00");
  expect(formatPace(1000, 299.7)).toBe("5:00");
  expect(formatPace(0, 10)).toBe("–");
});

test("reads typed times and distances", () => {
  expect(["1:02:39", "45:00", "45", " 5:07 "].map(parseTime)).toEqual([3759, 2700, 2700, 307]);
  expect(["", "abc", "1:75", "1:2:3:4", "-5"].map(parseTime)).toEqual([null, null, null, null, null]);
  expect(["10.5", "10,5", "8"].map(parseKm)).toEqual([10500, 10500, 8000]);
  expect(["", "ten", "1.2.3"].map(parseKm)).toEqual([null, null, null]);
});

const statsRun = (localDate: string, km: number, minutes: number, heartRate: number | null = null, countsInStats: 0 | 1 = 1) =>
  ({ localDate, distance: km * 1000, duration: minutes * 60, heartRate, effort: null, countsInStats });

test("weekly average only counts the days up to today", () => {
  const runs = [statsRun("2026-03-02", 30, 150), statsRun("2026-03-14", 30, 150)];
  // A block of 8 weeks, of which 2 are over
  expect(getStats(runs, "2026-03-02", "2026-04-26", "2026-03-15")).toMatchObject({ weeks: 2, weeklyDistance: 30000 });
  expect(getStats(runs, "2026-03-02", "2026-03-29", "2026-12-01").weeklyDistance).toBe(15000);
  expect(getStats(runs, "2026-03-02", "2026-04-26", "2026-03-04").weeklyDistance).toBeNull();
  expect(getStats([], "2027-01-01", "2027-02-01", "2026-03-04")).toMatchObject({ weeks: 0, weeklyDistance: null, pace: null });
});

test("averages are weighted by running time", () => {
  const runs = [
    statsRun("2026-03-02", 20, 120, 140), statsRun("2026-03-03", 5, 20, 170), statsRun("2026-03-04", 5, 30),
    statsRun("2026-03-05", 0, 60, 90, 0), // cross training
  ];
  const stats = getStats(runs, "2026-03-02", "2026-03-08", "2026-03-08");
  expect(stats.heartRate).toBeCloseTo((140 * 120 + 170 * 20) / 140);
  expect(stats.pace).toBeCloseTo((170 * 60) / 30);
  expect(stats).toMatchObject({ runs: 3, longest: 20000, effort: null });
});

test("divides a period into weeks or months without gaps", () => {
  expect(getPeriods("2026-03-04", "2026-03-17").periods).toEqual([
    { from: "2026-03-04", to: "2026-03-08" }, { from: "2026-03-09", to: "2026-03-15" }, { from: "2026-03-16", to: "2026-03-17" },
  ]);
  const { isWeekly, periods } = getPeriods("2025-11-15", "2026-11-14");
  expect(isWeekly).toBe(false);
  expect(periods).toHaveLength(13);
  expect(periods[3]).toEqual({ from: "2026-02-01", to: "2026-02-28" });
});

test("leaves out breaks", () => {
  const lap = (distance: number, duration: number) => ({ distance, duration, heartRate: null });
  const kept = [lap(1297, 366), lap(270, 61.5)];
  expect(getIntervals([kept[0], lap(4, 4), kept[1], lap(60, 14), lap(100, 90), lap(0, 0)])).toEqual(kept);
});

test("reads a GPX file and leaves out the pause", async () => {
  // 0.001 degrees of latitude are 111.2 m
  const point = (lat: number, time: string, hr: number) =>
    `<trkpt lat="${lat}" lon="11"><time>2026-03-02T10:${time}Z</time><extensions><x:TrackPointExtension>` +
    `<x:hr>${hr}</x:hr><x:cad>90</x:cad></x:TrackPointExtension></extensions></trkpt>`;
  const run = await importFile(bytes(
    `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:x="urn:x"><trk><trkseg>` +
      point(48, "00:00", 140) + point(48.00002, "00:01", 150) + point(48.001, "05:00", 150) + point(48.00102, "05:01", 160) +
      `</trkseg></trk></gpx>`,
  ));
  expect(run).toMatchObject({ source: "gpx", duration: 2, totalTime: 301, heartRate: 150, cadence: 180, laps: [] });
  expect(run.distance).toBeCloseTo(4.45, 1);
});

test.each([
  "<a:TrackPointExtension><a:hr>150</a:hr></a:TrackPointExtension>",
  "<b:hr>150</b:hr>",
  "<hr>150</hr>",
  "<heartrate>150</heartrate>",
  "<a:heart_rate>150</a:heart_rate>",
])("finds the heart rate of different brands: %s", async (heartRate) => {
  const point = (second: number) =>
    `<trkpt lat="48" lon="11"><time>2026-03-02T10:00:0${second}Z</time><extensions>${heartRate}</extensions></trkpt>`;
  const run = await importFile(bytes(
    `<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:a="urn:a" xmlns:b="urn:b"><trk><trkseg>${point(0)}${point(1)}</trkseg></trk></gpx>`,
  ));
  expect(run.heartRate).toBe(150);
});

test("rejects other files", async () => {
  await expect(importFile(bytes("hello"))).rejects.toThrow("not a FIT or GPX");
  await expect(importFile(bytes("<gpx></gpx>"))).rejects.toThrow("no recorded run");
});

// A real run is private and not in git, so this test only runs where the file exists
const realRun = "experiments/coros/.local/run.fit";
test.runIf(existsSync(realRun))("reads a FIT file from COROS", async () => {
  const run = await importFile(bytes(readFileSync(realRun)));
  expect(run).toMatchObject({ source: "fit", startedAt: "2026-12-26T10:58:38.000Z", heartRate: 150, cadence: 184 });
  expect(run.distance).toBeCloseTo(12707.05);
  expect(formatTime(run.duration)).toBe("1:02:39");
  expect(run.laps).toHaveLength(22);
  expect(getIntervals(run.laps)).toHaveLength(13);
});
