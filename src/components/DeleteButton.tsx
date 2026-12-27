import { useState } from "react";

/** Deletes only after a second tap. */
export function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <button type="button" className="delete" onClick={() => (isAsking ? onDelete() : setIsAsking(true))}>
      {isAsking ? `Tap again: ${label}` : label}
    </button>
  );
}
