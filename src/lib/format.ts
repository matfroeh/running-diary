export const formatKm = (metres: number, digits = 1) => (metres / 1000).toFixed(digits);

/** 3759 → 1:02:39 */
export const formatTime = (seconds: number) => {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours ? `${hours}:${pad(minutes)}:${pad(total % 60)}` : `${minutes}:${pad(total % 60)}`;
};

/** "1:02:39" → 3759, "45:00" → 2700, "45" → 2700 (minutes). Returns null if it is not a time. */
export const parseTime = (text: string) => {
  const parts = text.trim().split(":");
  if (parts.length > 3 || !parts.every((part) => /^\d+$/.test(part))) return null;
  if (parts.slice(1).some((part) => Number(part) > 59)) return null;
  if (parts.length === 1) return Number(parts[0]) * 60;
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
};

/** "10.5" or "10,5" km → 10500. Returns null if it is not a distance. */
export const parseKm = (text: string) =>
  /^\d+([.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) * 1000 : null;

/** Pace per km. */
export const formatPace = (metres: number, seconds: number) =>
  metres > 0 ? formatTime(seconds / (metres / 1000)) : "–";
