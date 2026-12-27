import type { ReactNode } from "react";
import { useNavigate } from "react-router";

/** Title bar with a back button and an optional action on the right. */
export function Header({ title, children }: { title: string; children?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header>
      <button type="button" aria-label="Back" onClick={() => navigate(-1)}>‹</button>
      <h1>{title}</h1>
      {children ?? <span className="placeholder" />}
    </header>
  );
}
