// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { addDays, mondayOf } from "../src/lib/dates";
import { formatPace, formatTime } from "../src/lib/format";
import { importFile } from "../src/lib/importFile";
import { getIntervals } from "../src/lib/intervals";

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
