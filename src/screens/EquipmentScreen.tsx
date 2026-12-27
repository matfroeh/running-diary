import { Link } from "react-router";
import { Header } from "../components/Header";
import { tauriDatabase as db } from "../db/database";
import { listEquipment, type Equipment } from "../db/equipment";
import { formatKm } from "../lib/format";
import { useData } from "../useData";

export function EquipmentScreen() {
  const { data, error } = useData("equipment", () => listEquipment(db), { showLast: true });
  const retired = data?.filter((item) => item.isRetired) ?? [];
  return (
    <main>
      <Header title="Equipment" />
      {error && <p className="message">{error}</p>}
      {data?.length === 0 && <p className="empty">Add your shoes to see how far they have run.</p>}
      {data?.filter((item) => !item.isRetired).map((item) => <Row key={item.id} item={item} />)}
      {retired.length > 0 && <h2>Retired</h2>}
      {retired.map((item) => <Row key={item.id} item={item} />)}
      <Link className="add low" to="/equipment/new">+ Add equipment</Link>
    </main>
  );
}

const Row = ({ item }: { item: Equipment }) => (
  <Link className="row" to={`/equipment/${item.id}`}>
    <span>
      <strong>{item.name}</strong>
      <small>{[item.brand, item.model].filter(Boolean).join(" ")}</small>
    </span>
    <span className="end">
      <strong>{formatKm(item.distance, 0)} km</strong>
      <small>{item.runs} {item.runs === 1 ? "run" : "runs"}</small>
    </span>
  </Link>
);
