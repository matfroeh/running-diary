import { toLocalDate } from "./dates";
import type { ImportedRun } from "./importFile";

// A longer gap between two points means that the watch was stopped
const PAUSE_SECONDS = 10;
const EARTH_RADIUS = 6371000;
// GPX has no official field for the heart rate. Most brands use "hr", with different prefixes
const HEART_RATE_TAGS = ["hr", "heartrate", "heart_rate"];

type Point = { time: number; lat: number; lon: number; heartRate: number; cadence: number };

const metresBetween = (a: Point, b: Point) => {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
};

const average = (values: number[]) => {
  const valid = values.filter((value) => value > 0);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
};

/** GPX files only contain points, so the totals are calculated and there are no laps. */
export function readGpx(xml: string): ImportedRun {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const points = [...doc.getElementsByTagNameNS("*", "trkpt")]
    .map((point): Point => {
      const text = (tag: string) => point.getElementsByTagNameNS("*", tag)[0]?.textContent ?? "";
      return {
        time: Date.parse(text("time")) / 1000,
        lat: Number(point.getAttribute("lat")),
        lon: Number(point.getAttribute("lon")),
        heartRate: Number(HEART_RATE_TAGS.map(text).find(Boolean) ?? 0),
        cadence: Number(text("cad")),
      };
    })
    .filter((point) => !Number.isNaN(point.time));
  if (points.length < 2) throw new Error("This file contains no recorded run");

  let distance = 0;
  let duration = 0;
  for (let i = 1; i < points.length; i++) {
    const seconds = points[i].time - points[i - 1].time;
    if (seconds > PAUSE_SECONDS) continue;
    distance += metresBetween(points[i - 1], points[i]);
    duration += seconds;
  }

  const start = new Date(points[0].time * 1000);
  const heartRate = average(points.map((point) => point.heartRate));
  const cadence = average(points.map((point) => point.cadence));
  return {
    source: "gpx",
    startedAt: start.toISOString(),
    localDate: toLocalDate(start),
    distance,
    duration,
    totalTime: points[points.length - 1].time - points[0].time,
    heartRate: heartRate && Math.round(heartRate),
    cadence: cadence && Math.round(cadence * 2), // the file counts one leg
    ascent: null, // raw GPS altitude is too inaccurate to add up
    laps: [],
  };
}
