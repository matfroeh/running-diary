import { useNavigate, useParams } from "react-router";
import { tauriDatabase as db } from "../db/database";
import { getRun, listLaps } from "../db/runs";
import { formatDay } from "../lib/dates";
import { formatKm, formatPace, formatTime } from "../lib/format";
import { getIntervals } from "../lib/intervals";
import { useData } from "../useData";

export function RunScreen() {
  const id = useParams().id!;
  const navigate = useNavigate();
  const { data, error } = useData(id, async () => ({ run: await getRun(db, id), laps: await listLaps(db, id) }));

  if (error) return <p className="message">{error}</p>;
  if (!data) return null;
  const { run, laps } = data;
  if (!run) return <p className="message">This run does not exist any more.</p>;

  const intervals = getIntervals(laps);
  const stops = laps.length - intervals.length;
  const facts = [
    ["Distance", run.distance > 0 && `${formatKm(run.distance, 2)} km`],
    ["Time", run.duration > 0 && formatTime(run.duration)],
    ["Pace", run.distance > 0 && run.duration > 0 && `${formatPace(run.distance, run.duration)} /km`],
    ["Heart rate", run.heartRate],
    ["Cadence", run.cadence],
    ["Ascent", run.ascent !== null && `${Math.round(run.ascent)} m`],
    ["With breaks", run.totalTime > run.duration && formatTime(run.totalTime)],
    ["Effort", run.effort && `${run.effort} / 10`],
  ].filter(([, value]) => value);

  return (
    <main>
      <header>
        <button aria-label="Back" onClick={() => navigate(-1)}>‹</button>
        <h1>{run.title || run.workoutType || "Run"}</h1>
        <button onClick={() => navigate(`/run/${id}/edit`)}>Edit</button>
      </header>
      <p className="subtitle">
        {formatDay(run.localDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        {run.title && run.workoutType && ` · ${run.workoutType}`}
      </p>

      {facts.length > 0 && <dl>
        {facts.map(([name, value]) => (
          <div key={name as string}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>}

      {run.notes && <p className="notes">{run.notes}</p>}

      {intervals.length > 1 && (
        <section>
          <h2>Intervals</h2>
          <table>
            <thead>
              <tr><th></th><th>Time</th><th>km</th><th>/km</th><th>HR</th></tr>
            </thead>
            <tbody>
              {intervals.map((lap, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{formatTime(lap.duration)}</td>
                  <td>{formatKm(lap.distance, 2)}</td>
                  <td>{formatPace(lap.distance, lap.duration)}</td>
                  <td>{lap.heartRate ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {stops > 0 && <small>{stops} {stops === 1 ? "break" : "breaks"} left out</small>}
        </section>
      )}
    </main>
  );
}
