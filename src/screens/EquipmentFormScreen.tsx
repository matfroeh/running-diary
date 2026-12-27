import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { DeleteButton } from "../components/DeleteButton";
import { Header } from "../components/Header";
import { tauriDatabase as db } from "../db/database";
import { deleteEquipment, getEquipment, saveEquipment, type Equipment } from "../db/equipment";
import { today } from "../lib/dates";
import { formatKm, formatTime, parseKm } from "../lib/format";
import { useData } from "../useData";

export function EquipmentFormScreen() {
  const { id } = useParams();
  const { data, error } = useData(`equipment form ${id}`, async () => ({ item: id ? await getEquipment(db, id) : undefined }));
  if (error) return <p className="message">{error}</p>;
  if (!data) return null;
  if (id && !data.item) return <p className="message">This equipment does not exist any more.</p>;
  return <EquipmentForm item={data.item} />;
}

function EquipmentForm({ item }: { item?: Equipment }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const baseText = item?.baseDistance ? formatKm(item.baseDistance, 0) : "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const baseDistance = text("base") === baseText ? (item?.baseDistance ?? 0) : text("base") ? parseKm(text("base")) : 0;
    if (!text("name")) return setError("Please enter a name");
    if (baseDistance === null) return setError("Please enter the distance in km, e.g. 120");
    try {
      await saveEquipment(db, item?.id ?? null, {
        name: text("name"),
        type: text("type"),
        brand: text("brand"),
        model: text("model"),
        description: text("description"),
        inUseSince: text("since") || null,
        isRetired: form.has("retired") ? 1 : 0,
        baseDistance,
      });
      navigate(-1);
    } catch (error) {
      setError(String(error));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteEquipment(db, item!.id);
      navigate(-1);
    } catch (error) {
      setError(String(error));
    }
  };

  return (
    <main>
      <form onSubmit={handleSubmit}>
        <Header title={item?.name ?? "New equipment"}>
          <button type="submit">Save</button>
        </Header>
        {error && <p className="message">{error}</p>}
        {item && (
          <p className="subtitle">
            {formatKm(item.distance, 0)} km · {formatTime(item.duration)} · {item.runs} {item.runs === 1 ? "run" : "runs"}
          </p>
        )}
        <label>Name<input name="name" defaultValue={item?.name} autoComplete="off" /></label>
        <label>Type<input name="type" defaultValue={item?.type} placeholder="e.g. Shoes" autoComplete="off" /></label>
        <div className="columns two">
          <label>Brand<input name="brand" defaultValue={item?.brand} autoComplete="off" /></label>
          <label>Model<input name="model" defaultValue={item?.model} autoComplete="off" /></label>
        </div>
        <div className="columns two">
          <label>In use since<input type="date" name="since" defaultValue={item ? (item.inUseSince ?? "") : today()} /></label>
          <label>Used before (km)<input name="base" inputMode="decimal" defaultValue={baseText} placeholder="0" /></label>
        </div>
        <label>Description<textarea name="description" rows={3} defaultValue={item?.description} /></label>
        <label className="check"><input type="checkbox" name="retired" defaultChecked={Boolean(item?.isRetired)} />Retired</label>
      </form>
      {item && (
        <>
          <DeleteButton label="Delete equipment" onDelete={handleDelete} />
          {item.runs > 0 && <p className="hint">It is then removed from its runs. "Retired" keeps it there.</p>}
        </>
      )}
    </main>
  );
}
