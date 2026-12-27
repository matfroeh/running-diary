import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { tauriDatabase as db } from "../db/database";
import { deleteRun, getRun, listWorkoutTypes, updateRun, type Run, type WorkoutType } from "../db/runs";
import { useData } from "../useData";

export function EditRunScreen() {
  const id = useParams().id!;
  const { data, error } = useData(id, async () => ({ run: await getRun(db, id), types: await listWorkoutTypes(db) }));

  if (error) return <p className="message">{error}</p>;
  if (!data) return null;
  if (!data.run) return <p className="message">This run does not exist any more.</p>;
  return <EditForm run={data.run} types={data.types} />;
}

function EditForm({ run, types }: { run: Run; types: WorkoutType[] }) {
  const navigate = useNavigate();
  const [effort, setEffort] = useState(run.effort);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await updateRun(db, run.id, {
        title: String(form.get("title")).trim(),
        notes: String(form.get("notes")).trim(),
        workoutTypeId: String(form.get("type")) || null,
        effort,
      });
      navigate(-1);
    } catch (error) {
      setError(String(error));
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    try {
      await deleteRun(db, run.id);
      navigate(-2); // back to the week, as the run screen has nothing to show any more
    } catch (error) {
      setError(String(error));
    }
  };

  return (
    <main>
      <form onSubmit={handleSubmit}>
        <header>
          <button type="button" aria-label="Back" onClick={() => navigate(-1)}>‹</button>
          <h1>Edit run</h1>
          <button type="submit">Save</button>
        </header>
        {error && <p className="message">{error}</p>}

        <label>
          Title
          <input name="title" defaultValue={run.title} placeholder="e.g. 4x6" autoComplete="off" />
        </label>
        <label>
          Type
          <select name="type" defaultValue={run.workoutTypeId ?? ""}>
            <option value="">–</option>
            {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>Effort</legend>
          <div className="effort">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === effort}
                onClick={() => setEffort(value === effort ? null : value)}
              >
                {value}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Notes
          <textarea name="notes" defaultValue={run.notes} rows={6} />
        </label>
      </form>
      <button className="delete" onClick={handleDelete}>
        {confirmDelete ? "Tap again to delete this run" : "Delete run"}
      </button>
    </main>
  );
}
