import FitParser from "fit-file-parser";
import { toLocalDate } from "./dates";
import type { ImportedRun } from "./importFile";

const round = (value: number | undefined) => (value ? Math.round(value) : null);

export async function readFit(content: ArrayBuffer): Promise<ImportedRun> {
  const parser = new FitParser({ force: true, speedUnit: "m/s", lengthUnit: "m", mode: "list" });
  const fit = await parser.parseAsync(content);
  const session = fit.sessions?.[0];
  if (!session?.start_time || !session.total_distance || !session.total_timer_time) throw new Error("This file contains no run");
  if (session.sport !== "running") throw new Error(`This is not a run, but: ${session.sport}`);

  const start = new Date(session.start_time);
  return {
    source: "fit",
    startedAt: start.toISOString(),
    localDate: toLocalDate(start),
    distance: session.total_distance,
    duration: session.total_timer_time,
    totalTime: session.total_elapsed_time ?? session.total_timer_time,
    heartRate: round(session.avg_heart_rate),
    cadence: round((session.avg_cadence ?? 0) * 2), // the file counts one leg
    ascent: session.total_ascent ?? null,
    laps: (fit.laps ?? []).map((lap) => ({
      distance: lap.total_distance ?? 0,
      duration: lap.total_timer_time ?? 0,
      heartRate: round(lap.avg_heart_rate),
    })),
  };
}
