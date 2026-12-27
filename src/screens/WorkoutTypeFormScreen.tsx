import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { DeleteButton } from "../components/DeleteButton";
import { Header } from "../components/Header";
import { tauriDatabase as db } from "../db/database";
import { deleteWorkoutType, listWorkoutTypes, saveWorkoutType, type WorkoutType } from "../db/workoutTypes";
import { useData } from "../useData";

export function WorkoutTypeFormScreen() {
  const { id } = useParams();
  const { data: types, error } = useData(`type form ${id}`, () => listWorkoutTypes(db));
  if (error) return <p className="message">{error}</p>;
  if (!types) return null;
  const type = types.find((item) => item.id === id);
  if (id && !type) return <p className="message">This type does not exist any more.</p>;
  return <WorkoutTypeForm type={type} others={types.filter((item) => item.id !== id)} />;
}

function WorkoutTypeForm({ type, others }: { type?: WorkoutType; others: WorkoutType[] }) {
  const navigate = useNavigate();
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      navigate(-1);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    if (!name) return setError("Please enter a name");
    run(() => saveWorkoutType(db, type?.id ?? null, name, form.has("counts")));
  };

  return (
    <main>
      <form onSubmit={handleSubmit}>
        <Header title={type ? "Edit type" : "New type"}>
          <button type="submit">Save</button>
        </Header>
        {error && <p className="message">{error}</p>}
        <label>Name<input name="name" defaultValue={type?.name} autoComplete="off" /></label>
        <label className="check">
          <input type="checkbox" name="counts" defaultChecked={type ? Boolean(type.countsInStats) : true} />
          Counts in the statistics
        </label>
      </form>
      {type && (
        <section className="block">
          <h2>Merge or delete</h2>
          <p>{type.runs ? `Give the ${type.runs === 1 ? "run" : `${type.runs} runs`} of this type another one:` : "No run has this type."}</p>
          {type.runs > 0 && (
            <select aria-label="New type" value={target} onChange={(event) => setTarget(event.target.value)}>
              <option value="">No type</option>
              {others.map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
            </select>
          )}
          <DeleteButton
            key={target}
            label={target ? "Merge" : "Delete type"}
            onDelete={() => run(() => deleteWorkoutType(db, type.id, target || null))}
          />
        </section>
      )}
    </main>
  );
}
