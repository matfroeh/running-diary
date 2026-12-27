import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { migrate, tauriDatabase } from "./db/database";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);

try {
  await migrate(tauriDatabase);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} catch (error) {
  root.render(<p className="message">The database could not be opened: {String(error)}</p>);
}
