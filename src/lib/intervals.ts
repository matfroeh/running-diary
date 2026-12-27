import type { Lap } from "./importFile";

const MIN_DISTANCE = 50; // metres
const MIN_DURATION = 15; // seconds
const MAX_PACE = 12 * 60; // seconds per km, slower counts as standing or walking

const isStop = ({ distance, duration }: Lap) =>
  distance < MIN_DISTANCE || duration < MIN_DURATION || duration / (distance / 1000) > MAX_PACE;

/** The laps recorded by the watch, without breaks. */
export const getIntervals = (laps: Lap[]) => laps.filter((lap) => !isStop(lap));
