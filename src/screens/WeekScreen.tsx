import { useEffect, useRef, useState, type ChangeEvent, type TouchEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { RunCard } from "../components/RunCard";
import { tauriHttp } from "../coros/http";
import { getLogin } from "../coros/login";
import { syncCoros } from "../coros/sync";
import { tauriDatabase as db } from "../db/database";
import { listRuns } from "../db/runs";
import { addDays, formatDay, formatPeriod, mondayOf, today } from "../lib/dates";
import { formatKm, formatTime } from "../lib/format";
import { importFiles, type ImportSummary } from "../lib/importFiles";
import { sum } from "../lib/stats";
import { useData } from "../useData";

const SWIPE_DISTANCE = 60; // pixels

export function WeekScreen() {
  const monday = mondayOf(useParams().monday!);
  const sunday = addDays(monday, 6);
  const navigate = useNavigate();
  const { data: runs, error, reload } = useData(`week ${monday}`, () => listRuns(db, monday, sunday), { showLast: true });
  const [message, setMessage] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const showWeek = (day: string) => {
    setMessage("");
    navigate(`/week/${mondayOf(day)}`, { replace: true });
  };

  const handleTouchEnd = ({ changedTouches }: TouchEvent) => {
    if (!swipeStart.current) return;
    const x = changedTouches[0].clientX - swipeStart.current.x;
    const y = changedTouches[0].clientY - swipeStart.current.y;
    swipeStart.current = null;
    if (Math.abs(x) > SWIPE_DISTANCE && Math.abs(x) > 2 * Math.abs(y)) showWeek(addDays(monday, x < 0 ? 7 : -7));
  };

  const handleSync = async () => {
    setIsAdding(false);
    if (!getLogin()) return navigate("/coros");
    setMessage("Getting runs from COROS…");
    try {
      showResult(await syncCoros(db, tauriHttp));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  // Other screens can open this one with a message or start the sync
  const { state } = useLocation();
  useEffect(() => {
    if (!state) return;
    navigate(".", { replace: true, state: null }); // only once
    if (state.message) setMessage(state.message);
    if (state.sync) handleSync();
    reload();
  }, [state]);

  const showResult = ({ message, runId, day }: ImportSummary) => {
    if (runId) return navigate(`/run/${runId}`);
    if (day) navigate(`/week/${mondayOf(day)}`, { replace: true });
    setMessage(message);
    reload();
  };

  const handleFiles = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const files = [...(target.files ?? [])];
    setIsAdding(false);
    setMessage("Importing…");
    const summary = await importFiles(db, files.map((file) => ({ name: file.name, read: () => file.arrayBuffer() })));
    target.value = ""; // allows to choose the same file again
    showResult(summary);
  };

  const counted = runs?.filter((run) => run.countsInStats) ?? [];
  const newRunDay = monday <= today() && today() <= sunday ? today() : monday;

  return (
    <main
      onTouchStart={({ touches }) => (swipeStart.current = { x: touches[0].clientX, y: touches[0].clientY })}
      onTouchEnd={handleTouchEnd}
    >
      <header>
        <button aria-label="Previous week" onClick={() => showWeek(addDays(monday, -7))}>‹</button>
        <h1>{formatPeriod(monday, sunday)}</h1>
        <button aria-label="Next week" onClick={() => showWeek(addDays(monday, 7))}>›</button>
      </header>

      <div className="days">
        {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((day) => {
          const distance = sum(counted.filter((run) => run.localDate === day), (run) => run.distance);
          return (
            <div key={day} className={day === today() ? "today" : undefined}>
              <small>{formatDay(day, { weekday: "short" })}</small>
              <strong>{distance ? formatKm(distance, 0) : "·"}</strong>
            </div>
          );
        })}
      </div>

      <p className="total">
        <strong>{formatKm(sum(counted, (run) => run.distance))} km</strong> · {formatTime(sum(counted, (run) => run.duration))}
        {monday !== mondayOf(today()) && <button onClick={() => showWeek(today())}>This week</button>}
      </p>

      {error && <p className="message">{error}</p>}
      {message && <p className="message">{message}</p>}
      {runs?.length === 0 && <p className="empty">No runs this week</p>}
      {runs?.map((run) => <RunCard key={run.id} run={run} />)}

      {isAdding && (
        <div className="menu" onClick={() => setIsAdding(false)}>
          <div onClick={(event) => event.stopPropagation()}>
            <label className="button">
              Choose FIT or GPX files
              {/* Without "accept", because Android does not know FIT files and would grey them out */}
              <input type="file" multiple onChange={handleFiles} />
            </label>
            <button onClick={handleSync}>Get from COROS</button>
            <button onClick={() => navigate(`/run/new?date=${newRunDay}`)}>Enter by hand</button>
            <button onClick={() => setIsAdding(false)}>Cancel</button>
          </div>
        </div>
      )}
      <button className="add" onClick={() => setIsAdding(true)}>+ Add run</button>
    </main>
  );
}
