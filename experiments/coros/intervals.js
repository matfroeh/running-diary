// Lists the laps of a FIT file as intervals and leaves out stops.
// Usage: node intervals.js file.fit
import { readFileSync } from "node:fs";
import FitParser from "fit-file-parser";

const MIN_DISTANCE = 50; // metres
const MIN_TIME = 15; // seconds
const MAX_PACE = 12 * 60; // seconds per km, slower counts as standing or walking

const Parser = FitParser.default ?? FitParser;
const fit = await new Parser({ force: true, speedUnit: "m/s", lengthUnit: "m", mode: "list" }).parseAsync(readFileSync(process.argv[2]));

const clock = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const laps = fit.laps.map((lap) => ({
  distance: lap.total_distance,
  time: lap.total_timer_time,
  pace: lap.total_timer_time / (lap.total_distance / 1000),
  hr: lap.avg_heart_rate,
}));
const isStop = (lap) => !(lap.distance >= MIN_DISTANCE && lap.time >= MIN_TIME && lap.pace <= MAX_PACE);
const kept = laps.filter((lap) => !isStop(lap));

console.log(`${laps.length} laps, ${laps.length - kept.length} stops left out`);
console.table(kept.map((l) => ({ time: clock(l.time), km: (l.distance / 1000).toFixed(2), pace: clock(l.pace), hr: l.hr })));
const sum = (list, key) => list.reduce((total, lap) => total + lap[key], 0);
console.log(`Left out in total: ${sum(laps.filter(isStop), "distance").toFixed(0)} m, ${clock(sum(laps.filter(isStop), "time"))}`);
