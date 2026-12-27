// Calendar days are text (YYYY-MM-DD). Calculating in UTC avoids errors when the clocks change.
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

/** The day on the wall calendar at this moment, in the time zone of the device. */
export const toLocalDate = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

export const today = () => toLocalDate(new Date());

export const addDays = (day: string, days: number) => toDay(new Date(toDate(day).getTime() + days * 86400000));

/** 0 if both are the same day. */
export const daysBetween = (from: string, to: string) =>
  Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000);

/** The Monday of the week that contains this day. */
export const mondayOf = (day: string) => addDays(day, -((toDate(day).getUTCDay() + 6) % 7));

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  toDate(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** "21 Dec – 3 Jan 2027" */
export const formatPeriod = (from: string, to: string) => {
  const isSameYear = from.slice(0, 4) === to.slice(0, 4);
  const start = formatDay(from, { day: "numeric", month: "short", ...(!isSameYear && { year: "numeric" }) });
  return `${start} – ${formatDay(to, { day: "numeric", month: "short", year: "numeric" })}`;
};
