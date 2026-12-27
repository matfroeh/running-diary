// Step 3: download one FIT file and show what it contains.
// Usage: npm run fit -- <labelId> <sportType>   or   npm run fit -- file.fit
import { readFileSync } from "node:fs";
import FitParser from "fit-file-parser";
import { save } from "./store.js";

// The file server sometimes drops the connection, so try up to three times
const download = async (url, attempt = 1) => {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(30000) });
  } catch (error) {
    if (attempt === 3) throw error;
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    return download(url, attempt + 1);
  }
};

const [first, sportType] = process.argv.slice(2);
let file;
if (first?.endsWith(".fit")) file = readFileSync(first);
else {
  if (!first || !sportType) throw new Error("Usage: npm run fit -- <labelId> <sportType>");
  const { callTool, connect } = await import("./coros.js");
  await connect();
  const answer = await callTool("queryActivityFitFileDownloadUrls", { labelId: first, sportType: Number(sportType) });
  save("fit-answer.json", answer.raw);
  const url = `${answer.text}\n${JSON.stringify(answer.data ?? "")}`.match(/https:\/\/[^\s"'<>)\]]+/)?.[0];
  if (!url) throw new Error(`No download link in the answer:\n${answer.text}`);
  const res = await download(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  file = Buffer.from(await res.arrayBuffer());
  save("run.fit", file);
}

const Parser = FitParser.default ?? FitParser;
const fit = await new Parser({ force: true, speedUnit: "m/s", lengthUnit: "m", mode: "list" }).parseAsync(file);

const hidden = /position|_lat|_long|serial/i; // no locations in the output
const show = (entry) => Object.fromEntries(Object.entries(entry ?? {}).filter(([key, value]) => !hidden.test(key) && typeof value !== "object" || value instanceof Date));

console.log(`File: ${(file.length / 1024).toFixed(0)} kB`);
for (const [name, value] of Object.entries(fit))
  if (Array.isArray(value) && value.length) console.log(`  ${name}: ${value.length}`);
console.log("\nSummary (session):", show(fit.sessions?.[0]));
console.log("\nFirst lap:", show(fit.laps?.[0]));

const records = fit.records ?? [];
const counts = {};
for (const record of records) for (const key of Object.keys(record)) counts[key] = (counts[key] ?? 0) + 1;
console.log("\nValues per data point (number of points that have it):", counts);
console.log("\nExample data point:", show(records[Math.floor(records.length / 2)]));
