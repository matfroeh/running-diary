import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { DeleteButton } from "../components/DeleteButton";
import { Header } from "../components/Header";
import { deleteBlock, getBlock, saveBlock, type TrainingBlock } from "../db/blocks";
import { tauriDatabase as db } from "../db/database";
import { addDays, mondayOf, today } from "../lib/dates";
import { useData } from "../useData";

export function BlockFormScreen() {
  const { id } = useParams();
  const { data, error } = useData(`block form ${id}`, async () => ({ block: id ? await getBlock(db, id) : undefined }));
  if (error) return <p className="message">{error}</p>;
  if (!data) return null;
  if (id && !data.block) return <p className="message">This block does not exist any more.</p>;
  return <BlockForm block={data.block} />;
}

function BlockForm({ block }: { block?: TrainingBlock }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const monday = mondayOf(today());

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    const goal = String(form.get("goal")).trim();
    const startDate = String(form.get("start"));
    const endDate = String(form.get("end"));
    if (!title) return setError("Please enter a title");
    if (!startDate || !endDate || startDate > endDate) return setError("The end must be after the start");
    try {
      const id = await saveBlock(db, block?.id ?? null, { title, goal, startDate, endDate });
      block ? navigate(-1) : navigate(`/block/${id}`, { replace: true });
    } catch (error) {
      setError(String(error));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteBlock(db, block!.id);
      navigate(-2);
    } catch (error) {
      setError(String(error));
    }
  };

  return (
    <main>
      <form onSubmit={handleSubmit}>
        <Header title={block ? "Edit block" : "New block"}>
          <button type="submit">Save</button>
        </Header>
        {error && <p className="message">{error}</p>}
        <label>
          Title
          <input name="title" defaultValue={block?.title} placeholder="e.g. Half marathon spring" autoComplete="off" />
        </label>
        <label>
          Goal (optional)
          <textarea
            name="goal"
            defaultValue={block?.goal}
            rows={4}
            placeholder="e.g. Half marathon under 1:35, two hard sessions per week"
          />
        </label>
        <label>
          Start
          <input type="date" name="start" defaultValue={block?.startDate ?? monday} />
        </label>
        <label>
          End
          <input type="date" name="end" defaultValue={block?.endDate ?? addDays(monday, 12 * 7 - 1)} />
        </label>
        <p className="hint">Runs between these days are added, unless they already belong to another block.</p>
      </form>
      {block && (
        <>
          <DeleteButton label="Delete block" onDelete={handleDelete} />
          <p className="hint">The runs of the block are kept.</p>
        </>
      )}
    </main>
  );
}
