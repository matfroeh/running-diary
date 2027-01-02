import { invoke } from "@tauri-apps/api/core";
import { blockFileName, blockToMarkdown } from "../lib/blockMarkdown";
import { today } from "../lib/dates";
import { getBlock } from "./blocks";
import { tauriDatabase as db } from "./database";
import { listLapsOfBlock, listRunsOfBlock } from "./runs";

/** Only Android has a share menu. */
export const canShare = /Android/.test(navigator.userAgent);

async function createFile(blockId: string) {
  const block = await getBlock(db, blockId);
  if (!block) throw new Error("This block does not exist any more");
  const runs = await listRunsOfBlock(db, blockId);
  const laps = await listLapsOfBlock(db, blockId);
  return { fileName: blockFileName(block), content: blockToMarkdown(block, runs, laps, today()) };
}

/** Returns false if the user cancels. */
export const saveBlockFile = async (blockId: string) => invoke<boolean>("export_save", await createFile(blockId));

export const shareBlockFile = async (blockId: string) => invoke<void>("export_share", await createFile(blockId));
