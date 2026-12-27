import { readFit } from "./readFit";
import { readGpx } from "./readGpx";

export type Lap = { distance: number; duration: number; heartRate: number | null };

/** What every import delivers, no matter where the run comes from. */
export type ImportedRun = {
  source: "fit" | "gpx";
  startedAt: string;
  localDate: string;
  distance: number;
  duration: number;
  totalTime: number;
  heartRate: number | null;
  cadence: number | null;
  ascent: number | null;
  laps: Lap[];
  /** Files contain no title, but COROS knows it. */
  title?: string;
};

/** Recognises the format by the content, as Android does not always pass on the file name. */
export async function importFile(content: ArrayBuffer): Promise<ImportedRun> {
  const start = new TextDecoder().decode(content.slice(0, 1000));
  if (start.slice(8, 12) === ".FIT") return readFit(content);
  if (start.includes("<gpx")) return readGpx(new TextDecoder().decode(content));
  throw new Error("This is not a FIT or GPX file");
}
