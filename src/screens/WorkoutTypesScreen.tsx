import { Link } from "react-router";
import { Header } from "../components/Header";
import { tauriDatabase as db } from "../db/database";
import { listWorkoutTypes } from "../db/workoutTypes";
import { useData } from "../useData";

export function WorkoutTypesScreen() {
  const { data, error } = useData("types", () => listWorkoutTypes(db), { showLast: true });
  return (
    <main>
      <Header title="Workout types" />
      {error && <p className="message">{error}</p>}
      {data?.map((type) => (
        <Link key={type.id} className="row" to={`/types/${type.id}`}>
          <span>
            <strong>{type.name}</strong>
            {!type.countsInStats && <small>Not in the statistics</small>}
          </span>
          <small>{type.runs} {type.runs === 1 ? "run" : "runs"}</small>
        </Link>
      ))}
      <Link className="add low" to="/types/new">+ New type</Link>
    </main>
  );
}
