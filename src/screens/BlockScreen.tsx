import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Header } from "../components/Header";
import { RunCard } from "../components/RunCard";
import { StatsGrid } from "../components/StatsGrid";
import { getBlock } from "../db/blocks";
import { tauriDatabase as db } from "../db/database";
import { canShare, saveBlockFile, shareBlockFile } from "../db/exportBlock";
import { listRunsOfBlock, type Run } from "../db/runs";
import { addDays, formatDay, formatPeriod, mondayOf, today } from "../lib/dates";
import { formatKm } from "../lib/format";
import { getStats, sum } from "../lib/stats";
import { useData } from "../useData";

export function BlockScreen() {
  const id = useParams().id!;
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const showsNotes = search.get("view") === "notes";
  const { data, error } = useData(
    `block ${id}`,
    async () => ({ block: await getBlock(db, id), runs: await listRunsOfBlock(db, id) }),
    { showLast: true },
  );

  if (error) return <p className="message">{error}</p>;
  if (!data) return null;
  const { block, runs } = data;
  if (!block) return <p className="message">This block does not exist any more.</p>;

  return (
    <main>
      <Header title={block.title}>
        <button onClick={() => navigate(`/block/${id}/edit`)}>Edit</button>
      </Header>
      <p className="subtitle">{formatPeriod(block.startDate, block.endDate)}</p>
      {block.goal && <p className="goal">{block.goal}</p>}
      <StatsGrid stats={getStats(runs, block.startDate, block.endDate, today())} />
      <Export blockId={id} />
      <div className="switch">
        <button aria-pressed={!showsNotes} onClick={() => setSearch({}, { replace: true })}>Weeks</button>
        <button aria-pressed={showsNotes} onClick={() => setSearch({ view: "notes" }, { replace: true })}>Notes</button>
      </div>
      {showsNotes ? <Notes runs={runs} /> : <Weeks runs={runs} from={block.startDate} to={block.endDate} />}
    </main>
  );
}

/** Creates a file about the block that an AI can read. */
function Export({ blockId }: { blockId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");

  const run = async (action: () => Promise<string>) => {
    setIsOpen(false);
    setMessage("");
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };
  const save = () => run(async () => ((await saveBlockFile(blockId)) ? "File saved" : ""));
  const share = () => run(async () => (await shareBlockFile(blockId), ""));

  return (
    <>
      <button className="export" onClick={() => setIsOpen(true)}>Export for AI</button>
      {message && <p className="message">{message}</p>}
      {isOpen && (
        <div className="menu" onClick={() => setIsOpen(false)}>
          <div onClick={(event) => event.stopPropagation()}>
            <p className="hint">Creates a text file with the goal, all runs and their notes.</p>
            {canShare && <button onClick={share}>Share</button>}
            <button onClick={save}>Save as file</button>
            <button onClick={() => setIsOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}

function Weeks({ runs, from, to }: { runs: Run[]; from: string; to: string }) {
  const weeks: { monday: string; distance: number }[] = [];
  for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
    const inWeek = runs.filter((run) => run.countsInStats && mondayOf(run.localDate) === monday);
    weeks.push({ monday, distance: sum(inWeek, (run) => run.distance) });
  }
  const max = Math.max(1, ...weeks.map((week) => week.distance));
  return weeks.map(({ monday, distance }, i) => (
    <Link key={monday} to={`/week/${monday}`} className={monday === mondayOf(today()) ? "week current" : "week"}>
      <span>{i + 1}</span>
      <small>{formatDay(monday, { day: "numeric", month: "short" })}</small>
      <span className="bar">{distance > 0 && <span style={{ width: `${(distance / max) * 100}%` }} />}</span>
      <strong>{distance > 0 ? formatKm(distance, 0) : "–"}</strong>
    </Link>
  ));
}

function Notes({ runs }: { runs: Run[] }) {
  const [type, setType] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const withNotes = runs.filter((run) => run.notes);
  const types = [...new Set(withNotes.map((run) => run.workoutType ?? "No type"))].sort();
  const shown = withNotes.filter((run) => !type || (run.workoutType ?? "No type") === type);

  if (!withNotes.length) return <p className="empty">No notes in this block</p>;
  return (
    <>
      <div className="filter">
        <select aria-label="Type" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">All types</option>
          {types.map((name) => <option key={name}>{name}</option>)}
        </select>
        <button onClick={() => setIsOpen(!isOpen)}>{isOpen ? "Shorten all" : "Expand all"}</button>
      </div>
      {/* A new key resets the notes that were opened one by one */}
      {shown.map((run) => <RunCard key={`${run.id} ${isOpen}`} run={run} withDate isOpen={isOpen} />)}
    </>
  );
}
