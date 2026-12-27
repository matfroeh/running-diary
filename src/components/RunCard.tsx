import { useState } from "react";
import { Link } from "react-router";
import type { Run } from "../db/runs";
import { formatDay } from "../lib/dates";
import { formatKm, formatPace } from "../lib/format";

type Props = {
  run: Run;
  /** Shows the date instead of only the weekday. */
  withDate?: boolean;
  isOpen?: boolean;
};

export function RunCard({ run, withDate, isOpen: isInitiallyOpen = false }: Props) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const details = [
    run.distance > 0 && run.duration > 0 && `${formatPace(run.distance, run.duration)} /km`,
    run.heartRate && `HR ${run.heartRate}`,
    run.title && run.workoutType, // without a title, the type is the heading
  ];
  return (
    <article>
      <Link to={`/run/${run.id}`}>
        <span className="weekday">
          {formatDay(run.localDate, withDate ? { day: "numeric", month: "short" } : { weekday: "short" })}
        </span>
        <strong>{run.title || run.workoutType || "Run"}</strong>
        <strong>{run.distance > 0 && `${formatKm(run.distance)} km`}</strong>
        <span className="details">{details.filter(Boolean).join(" · ")}</span>
      </Link>
      {run.notes && (
        <button className={isOpen ? "note open" : "note"} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {run.notes}
        </button>
      )}
    </article>
  );
}
