import type { TrainingBlock } from "../db/blocks";
import type { Run } from "../db/runs";
import { addDays, daysBetween, formatDay, mondayOf } from "./dates";
import { formatKm, formatPace, formatTime } from "./format";
import type { Lap } from "./importFile";
import { getIntervals } from "./intervals";
import { getStats } from "./stats";

const UNKNOWN = "not recorded";

const GUIDE = `## How to read this file

- Distance in km, time as h:mm:ss or m:ss without breaks, pace in min/km, heart rate in beats per minute (average), cadence in steps per minute, effort from 1 (very easy) to 10 (maximum).
- "${UNKNOWN}" means that the value is unknown, not zero.
- Averages are weighted by running time. Entries marked "not in totals" are listed but not counted.
- Laps are those recorded by the watch. Laps of standing or walking are left out.
- Text after ">" was written by the runner.`;

/** Marks every line, so that headings or lists in the text cannot be mistaken for parts of the file. */
const quote = (text: string) => text.trim().split(/\r?\n/).map((line) => `> ${line}`.trimEnd()).join("\n");

const known = (value: string | number | null, unit = "") => (value ? `${value}${unit}` : UNKNOWN);

const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

/** Describes a training block with all its runs, so that an AI can analyse it. */
export function blockToMarkdown(block: TrainingBlock, runs: Run[], lapsOfRun: Map<string, Lap[]>, today: string) {
  const { startDate, endDate } = block;
  const firstMonday = mondayOf(startDate);
  const weekOf = (day: string) => daysBetween(firstMonday, mondayOf(day)) / 7 + 1;
  const weeks = weekOf(endDate);
  const state =
    today < startDate ? "not started" : today > endDate ? "finished" : `in progress, now in week ${weekOf(today)}`;
  const isInBlock = (run: Run) => startDate <= run.localDate && run.localDate <= endDate;

  const totals = (name: string, from: string, to: string) => {
    const stats = getStats(runs, from, to, today);
    if (!stats.runs) return [name, 0, "–", "–", "–", "–", "–", "–"];
    return [
      name,
      stats.runs,
      formatKm(stats.distance),
      formatTime(stats.duration),
      known(stats.pace && formatTime(stats.pace)),
      known(stats.heartRate && Math.round(stats.heartRate)),
      known(stats.effort && stats.effort.toFixed(1)),
      formatKm(stats.longest),
    ];
  };

  // Weeks that have not begun yet would look like weeks without training
  const weekRows = Array.from({ length: weeks }, (_, i) => addDays(firstMonday, i * 7))
    .filter((monday) => monday <= today || runs.some((run) => mondayOf(run.localDate) === monday))
    .map((monday) => {
      const sunday = addDays(monday, 6);
      const from = monday < startDate ? startDate : monday;
      return totals(`${weekOf(monday)} (from ${from})`, from, sunday < endDate ? sunday : endDate);
    });

  const describe = (run: Run) => {
    const hasValues = run.distance > 0 || run.duration > 0;
    const isCounted = run.countsInStats && isInBlock(run);
    const facts = [
      `Week: ${isInBlock(run) ? weekOf(run.localDate) : "outside the dates of the block"}`,
      `Type: ${run.workoutType ?? UNKNOWN}${isCounted ? "" : " (not in totals)"}`,
      // A rest day has nothing to measure
      ...(hasValues || run.countsInStats
        ? [
            `Distance: ${known(run.distance && formatKm(run.distance, 2), " km")}`,
            `Time: ${known(run.duration && formatTime(run.duration))}`,
            `Time with breaks: ${known(run.totalTime && formatTime(run.totalTime))}`,
            `Pace: ${known(run.distance && run.duration && formatPace(run.distance, run.duration), " /km")}`,
            `Heart rate: ${known(run.heartRate)}`,
            `Cadence: ${known(run.cadence)}`,
            `Ascent: ${run.ascent === null ? UNKNOWN : `${Math.round(run.ascent)} m`}`,
            `Effort: ${known(run.effort, " / 10")}`,
          ]
        : run.effort ? [`Effort: ${run.effort} / 10`] : []),
      run.notes.trim() ? "Notes:" : "Notes: none",
    ];
    const date = `${formatDay(run.localDate, { weekday: "short" })} ${run.localDate}`;
    const laps = getIntervals(lapsOfRun.get(run.id) ?? []);
    return [
      `### ${date}: ${run.title || run.workoutType || "Run"}`,
      facts.map((fact) => `- ${fact}`).join("\n"),
      run.notes.trim() && quote(run.notes),
      laps.length > 1 &&
        table(
          ["Lap", "Distance", "Time", "Pace", "Heart rate"],
          laps.map((lap, i) => [
            i + 1, formatKm(lap.distance, 2), formatTime(lap.duration), formatPace(lap.distance, lap.duration), known(lap.heartRate),
          ]),
        ),
    ];
  };

  const parts = [
    `# Training block: ${block.title}`,
    `- Period: ${startDate} to ${endDate} (${weeks} ${weeks === 1 ? "week" : "weeks"}, ${state})\n- Exported: ${today}`,
    "## Goal",
    block.goal.trim() ? quote(block.goal) : "No goal was written down.",
    GUIDE,
    "## Totals",
    table(
      ["Week", "Runs", "Distance", "Time", "Pace", "Heart rate", "Effort", "Longest"],
      [...weekRows, totals("All", startDate, endDate)],
    ),
    "## Runs",
    ...(runs.length ? runs.flatMap(describe) : ["No runs yet."]),
  ];
  return `${parts.filter(Boolean).join("\n\n")}\n`;
}

/** "Half marathon: spring" → half-marathon-spring-2026-03-02.md */
export const blockFileName = ({ title, startDate }: TrainingBlock) => {
  const name = title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").slice(0, 60).replace(/^-|-$/g, "");
  return `${name || "training-block"}-${startDate}.md`;
};
