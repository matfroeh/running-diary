import { Link } from "react-router";
import { listBlocks } from "../db/blocks";
import { tauriDatabase as db } from "../db/database";
import { listAllRuns } from "../db/runs";
import { formatPeriod, today } from "../lib/dates";
import { formatKm } from "../lib/format";
import { getStats } from "../lib/stats";
import { useData } from "../useData";

export function BlocksScreen() {
  const { data, error } = useData(
    "blocks",
    async () => ({ blocks: await listBlocks(db), runs: await listAllRuns(db) }),
    { showLast: true },
  );
  return (
    <main>
      <header><h1>Training blocks</h1></header>
      {error && <p className="message">{error}</p>}
      {data?.blocks.length === 0 && <p className="empty">A block groups the runs of a period, e.g. before a race.</p>}
      {data?.blocks.map(({ id, title, startDate, endDate }) => {
        const runs = data.runs.filter((run) => run.trainingBlockId === id);
        const stats = getStats(runs, startDate, endDate, today());
        const isCurrent = startDate <= today() && today() <= endDate;
        return (
          <Link key={id} to={`/block/${id}`} className={isCurrent ? "row current" : "row"}>
            <span>
              <strong>{title}</strong>
              <small>{formatPeriod(startDate, endDate)}{isCurrent && " · now"}</small>
            </span>
            <span className="end">
              <strong>{formatKm(stats.distance, 0)} km</strong>
              <small>{stats.weeklyDistance !== null && `${formatKm(stats.weeklyDistance, 0)} km / week`}</small>
            </span>
          </Link>
        );
      })}
      <Link className="add" to="/block/new">+ New block</Link>
    </main>
  );
}
