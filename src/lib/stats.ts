import type { Run } from "../db/runs";
import { addDays, daysBetween, mondayOf } from "./dates";

type StatsRun = Pick<Run, "localDate" | "countsInStats" | "distance" | "duration" | "heartRate" | "effort">;

export const sum = <T>(items: T[], value: (item: T) => number) =>
  items.reduce((total, item) => total + value(item), 0);

/** Average over the running time, so that a long run counts more than a short one. */
const averageByTime = (runs: StatsRun[], value: (run: StatsRun) => number | null) => {
  const valid = runs.filter((run) => value(run) && run.duration > 0);
  return valid.length ? sum(valid, (run) => value(run)! * run.duration) / sum(valid, (run) => run.duration) : null;
};

export type Stats = ReturnType<typeof getStats>;

/**
 * The only calculation of totals and averages in the app.
 * Days after today do not count, so the weekly averages of a running training block are correct.
 */
export function getStats(allRuns: StatsRun[], from: string, to: string, today: string) {
  const runs = allRuns.filter((run) => run.countsInStats && from <= run.localDate && run.localDate <= to);
  const lastDay = to < today ? to : today;
  const weeks = Math.max(daysBetween(from, lastDay) + 1, 0) / 7;
  const withPace = runs.filter((run) => run.distance > 0 && run.duration > 0);
  const distance = sum(runs, (run) => run.distance);
  const duration = sum(runs, (run) => run.duration);
  return {
    runs: runs.length,
    distance,
    duration,
    weeks,
    // Less than a week has no weekly average yet
    weeklyDistance: weeks >= 1 ? distance / weeks : null,
    weeklyDuration: weeks >= 1 ? duration / weeks : null,
    /** Seconds per km. */
    pace: withPace.length ? sum(withPace, (run) => run.duration) / (sum(withPace, (run) => run.distance) / 1000) : null,
    heartRate: averageByTime(runs, (run) => run.heartRate),
    effort: averageByTime(runs, (run) => run.effort),
    longest: Math.max(0, ...runs.map((run) => run.distance)),
  };
}

const MAX_WEEKS = 27;

/** Divides a period into weeks, or into months if it is long. The first and last can be incomplete. */
export function getPeriods(from: string, to: string) {
  const isWeekly = daysBetween(from, to) < MAX_WEEKS * 7;
  const periods: { from: string; to: string }[] = [];
  for (let start = from; start <= to; ) {
    const next = isWeekly ? addDays(mondayOf(start), 7) : firstOfNextMonth(start);
    const last = addDays(next, -1);
    periods.push({ from: start, to: last < to ? last : to });
    start = next;
  }
  return { isWeekly, periods };
}

const firstOfNextMonth = (day: string) => `${addDays(`${day.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;
