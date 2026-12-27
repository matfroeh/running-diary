import { Link } from "react-router";
import { getLogin } from "../coros/login";
import { getLastBackup } from "../db/backup";
import { formatDay } from "../lib/dates";

export function MoreScreen() {
  const lastBackup = getLastBackup();
  return (
    <main>
      <header><h1>More</h1></header>
      <Link className="row" to="/equipment"><strong>Equipment</strong></Link>
      <Link className="row" to="/types"><strong>Workout types</strong></Link>
      <Link className="row" to="/coros">
        <span>
          <strong>COROS</strong>
          <small>{getLogin() ? "Connected" : "Not connected"}</small>
        </span>
      </Link>
      <Link className="row" to="/backup">
        <span>
          <strong>Backup</strong>
          <small>
            {lastBackup
              ? `Last one: ${formatDay(lastBackup, { day: "numeric", month: "long", year: "numeric" })}`
              : "No backup yet"}
          </small>
        </span>
      </Link>
    </main>
  );
}
