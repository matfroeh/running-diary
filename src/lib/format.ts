export const formatKm = (metres: number, digits = 1) => (metres / 1000).toFixed(digits);

/** 3759 → 1:02:39 */
export const formatTime = (seconds: number) => {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours ? `${hours}:${pad(minutes)}:${pad(total % 60)}` : `${minutes}:${pad(total % 60)}`;
};

/** Pace per km. */
export const formatPace = (metres: number, seconds: number) =>
  metres > 0 ? formatTime(seconds / (metres / 1000)) : "–";
