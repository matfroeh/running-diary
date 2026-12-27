import { useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { DeleteButton } from "../components/DeleteButton";
import { Header } from "../components/Header";
import { findBlock, listBlocks, type TrainingBlock } from "../db/blocks";
import { tauriDatabase as db } from "../db/database";
import { listEquipment, type Equipment } from "../db/equipment";
import { deleteRun, getRun, saveRun, type Run } from "../db/runs";
import { listWorkoutTypes, type WorkoutType } from "../db/workoutTypes";
import { formatPeriod, today } from "../lib/dates";
import { formatKm, formatTime, parseKm, parseTime } from "../lib/format";
import { useData } from "../useData";

/** Enters a new run by hand or changes an existing one. */
export function RunFormScreen() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { data, error } = useData(`run form ${id}`, async () => ({
    run: id ? await getRun(db, id) : undefined,
    types: await listWorkoutTypes(db),
    blocks: await listBlocks(db),
    equipment: await listEquipment(db),
  }));

  if (error) return <p className="message">{error}</p>;
  if (!data) return null;
  if (id && !data.run) return <p className="message">This run does not exist any more.</p>;
  return <RunForm {...data} initialDate={data.run?.localDate ?? search.get("date") ?? today()} />;
}

type Props = {
  run?: Run;
  types: WorkoutType[];
  blocks: TrainingBlock[];
  equipment: Equipment[];
  initialDate: string;
};

function RunForm({ run, types, blocks, equipment, initialDate }: Props) {
  const navigate = useNavigate();
  const [effort, setEffort] = useState(run?.effort ?? null);
  const [date, setDate] = useState(initialDate);
  const [blockId, setBlockId] = useState(run ? run.trainingBlockId : (findBlock(blocks, initialDate)?.id ?? null));
  const [error, setError] = useState("");

  const kmText = run?.distance ? formatKm(run.distance, 2) : "";
  const timeText = run?.duration ? formatTime(run.duration) : "";

  const handleDate = (day: string) => {
    setDate(day);
    setBlockId(findBlock(blocks, day)?.id ?? null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();

    // Unchanged values keep their full accuracy. Rest days have neither distance nor time.
    const distance = text("km") === kmText ? (run?.distance ?? 0) : text("km") ? parseKm(text("km")) : 0;
    const duration = text("time") === timeText ? (run?.duration ?? 0) : text("time") ? parseTime(text("time")) : 0;
    if (!date) return setError("Please choose a date");
    if (distance === null) return setError("Please enter the distance in km, e.g. 10.5");
    if (duration === null) return setError("Please enter the time as minutes or like 45:30 or 1:02:39");

    try {
      await saveRun(db, run?.id ?? null, {
        localDate: date,
        title: text("title"),
        notes: text("notes"),
        workoutTypeId: text("type") || null,
        effort,
        distance,
        duration,
        heartRate: Number(text("heartRate")) || null,
        trainingBlockId: blockId,
        equipmentId: text("equipment") || null,
      });
      navigate(-1);
    } catch (error) {
      setError(String(error));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteRun(db, run!.id);
      navigate(-2); // back to the list, as the run screen has nothing to show any more
    } catch (error) {
      setError(String(error));
    }
  };

  const recorded = (
    <>
      <label>
        Date
        <input type="date" value={date} onChange={(event) => handleDate(event.target.value)} />
      </label>
      <div className="columns">
        <label>
          Distance (km)
          <input name="km" defaultValue={kmText} inputMode="decimal" placeholder="10.5" autoComplete="off" />
        </label>
        <label>
          Time
          <input name="time" defaultValue={timeText} placeholder="45:30" autoComplete="off" />
        </label>
        <label>
          Heart rate
          <input name="heartRate" type="number" min="30" max="250" defaultValue={run?.heartRate ?? ""} />
        </label>
      </div>
    </>
  );

  return (
    <main>
      <form onSubmit={handleSubmit}>
        <Header title={run ? "Edit run" : "New run"}>
          <button type="submit">Save</button>
        </Header>
        {error && <p className="message">{error}</p>}
        {!run && recorded}

        <label>
          Title
          <input name="title" defaultValue={run?.title} placeholder="e.g. 4x6" autoComplete="off" />
        </label>
        <label>
          Type
          <select name="type" defaultValue={run?.workoutTypeId ?? ""}>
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
          <textarea name="notes" defaultValue={run?.notes} rows={6} />
        </label>
        <label>
          Equipment
          <select name="equipment" defaultValue={run?.equipmentId ?? ""}>
            <option value="">–</option>
            {equipment
              .filter((item) => !item.isRetired || item.id === run?.equipmentId)
              .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          Training block
          <select value={blockId ?? ""} onChange={(event) => setBlockId(event.target.value || null)}>
            <option value="">–</option>
            {blocks.map((block) => (
              <option key={block.id} value={block.id}>
                {block.title} ({formatPeriod(block.startDate, block.endDate)})
              </option>
            ))}
          </select>
        </label>
        {run && (
          <details>
            <summary>Date, distance, time, heart rate</summary>
            {recorded}
          </details>
        )}
      </form>
      {run && <DeleteButton label="Delete run" onDelete={handleDelete} />}
    </main>
  );
}
