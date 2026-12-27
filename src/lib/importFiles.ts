import type { Database } from "../db/database";
import { addRun } from "../db/runs";
import { importFile } from "./importFile";

/** A file from any source: chosen, shared or downloaded. */
export type SourceFile = { name: string; title?: string; read: () => Promise<ArrayBuffer> };

export type ImportSummary = {
  message: string;
  /** Only set if exactly one run was imported, so that it can be opened. */
  runId?: string;
  /** Day of the last run. */
  day?: string;
};

/** Imports files one after the other. A faulty file does not stop the others. */
export async function importFiles(db: Database, files: SourceFile[]): Promise<ImportSummary> {
  const count = { added: 0, completed: 0, known: 0 };
  const problems: string[] = [];
  let last: { id: string; day: string } | undefined;

  for (const file of files) {
    try {
      const run = await importFile(await file.read());
      const { id, result } = await addRun(db, { ...run, title: file.title });
      last = { id, day: run.localDate };
      count[result]++;
    } catch (error) {
      problems.push(`${file.name}: ${error instanceof Error ? error.message : error}`);
    }
  }

  const lines = [
    `${count.added} added`,
    count.completed && `${count.completed} completed with intervals`,
    count.known && `${count.known} already there`,
    ...problems,
  ];
  return {
    message: lines.filter(Boolean).join("\n"),
    day: last?.day,
    runId: files.length === 1 && count.added + count.completed === 1 ? last?.id : undefined,
  };
}
