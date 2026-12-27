// Everything private (tokens, downloads) goes to .local, which is not in git.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("./.local/", import.meta.url);

export const save = (name, content) => {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const isRaw = typeof content === "string" || content instanceof Uint8Array;
  writeFileSync(new URL(name, dir), isRaw ? content : JSON.stringify(content, null, 2), { mode: 0o600 });
};

export const load = (name) => {
  try {
    return JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  } catch {
    return null;
  }
};
