import { useRef, useState, type ChangeEvent, type TouchEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { tauriDatabase as db } from "../db/database";
import { addRun, listRuns, type Run } from "../db/runs";
import { addDays, formatDay, mondayOf, today } from "../lib/dates";
import { formatKm, formatPace, formatTime } from "../lib/format";
import { importFile } from "../lib/importFile";
import { useData } from "../useData";

const SWIPE_DISTANCE = 60; // pixels

const sum = (runs: Run[], key: "distance" | "duration") => runs.reduce((total, run) => total + run[key], 0);

export function WeekScreen() {
  const monday = mondayOf(useParams().monday!);
  const sunday = addDays(monday, 6);
  const navigate = useNavigate();
  const { data: runs, error, reload } = useData(monday, () => listRuns(db, monday, sunday));
  const [message, setMessage] = useState("");
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const showWeek = (day: string) => {
    setMessage("");
    navigate(`/week/${mondayOf(day)}`, { replace: true });
  };

  const handleTouchEnd = ({ changedTouches }: TouchEvent) => {
    const touch = changedTouches[0];
    if (!swipeStart.current) return;
    const x = touch.clientX - swipeStart.current.x;
    const y = touch.clientY - swipeStart.current.y;
    swipeStart.current = null;
    if (Math.abs(x) > SWIPE_DISTANCE && Math.abs(x) > 2 * Math.abs(y)) showWeek(addDays(monday, x < 0 ? 7 : -7));
  };

  const handleFiles = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const files = [...(target.files ?? [])];
    const problems: string[] = [];
    const count = { added: 0, completed: 0, known: 0 };
    let last: { id: string; day: string } | undefined;

    setMessage("Importing…");
    for (const file of files) {
      try {
        const run = await importFile(await file.arrayBuffer());
        const { id, result } = await addRun(db, run);
        last = { id, day: run.localDate };
        count[result]++;
      } catch (error) {
        problems.push(`${file.name}: ${error instanceof Error ? error.message : error}`);
      }
    }
    target.value = ""; // allows to choose the same file again

    if (files.length === 1 && count.added + count.completed === 1) return navigate(`/run/${last!.id}`);
    if (last) navigate(`/week/${mondayOf(last.day)}`, { replace: true });
    const lines = [
      `${count.added} added`,
      count.completed && `${count.completed} completed with intervals`,
      count.known && `${count.known} already there`,
      ...problems,
    ];
    setMessage(lines.filter(Boolean).join("\n"));
    reload();
  };

  const counted = runs?.filter((run) => run.countsInStats) ?? [];

  return (
    <main
      onTouchStart={({ touches }) => (swipeStart.current = { x: touches[0].clientX, y: touches[0].clientY })}
      onTouchEnd={handleTouchEnd}
    >
      <header>
        <button aria-label="Previous week" onClick={() => showWeek(addDays(monday, -7))}>‹</button>
        <h1>
          {formatDay(monday, { day: "numeric", month: "short" })} –{" "}
          {formatDay(sunday, { day: "numeric", month: "short", year: "numeric" })}
        </h1>
        <button aria-label="Next week" onClick={() => showWeek(addDays(monday, 7))}>›</button>
      </header>

      <div className="days">
        {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((day) => {
          const distance = sum(counted.filter((run) => run.localDate === day), "distance");
          return (
            <div key={day} className={day === today() ? "today" : undefined}>
              <small>{formatDay(day, { weekday: "short" })}</small>
              <strong>{distance ? formatKm(distance, 0) : "·"}</strong>
            </div>
          );
        })}
      </div>

      <p className="total">
        <strong>{formatKm(sum(counted, "distance"))} km</strong> · {formatTime(sum(counted, "duration"))}
        <span>
          {monday !== mondayOf(today()) && <button onClick={() => showWeek(today())}>This week</button>}
          <button onClick={() => navigate("/backup")}>Backup</button>
        </span>
      </p>

      {error && <p className="message">{error}</p>}
      {message && <p className="message">{message}</p>}
      {runs?.length === 0 && <p className="empty">No runs this week</p>}
      {runs?.map((run) => <RunCard key={run.id} run={run} />)}

      <label className="add">
        + Add runs
        {/* Without "accept", because Android does not know FIT files and would grey them out */}
        <input type="file" multiple onChange={handleFiles} />
      </label>
    </main>
  );
}

function RunCard({ run }: { run: Run }) {
  const [isOpen, setIsOpen] = useState(false);
  const details = [
    run.distance > 0 && `${formatPace(run.distance, run.duration)} /km`,
    run.heartRate && `HR ${run.heartRate}`,
    run.title && run.workoutType, // without a title, the type is the heading
  ];
  return (
    <article>
      <Link to={`/run/${run.id}`}>
        <span className="weekday">{formatDay(run.localDate, { weekday: "short" })}</span>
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
