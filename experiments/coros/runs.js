// Step 2: list the runs of the last weeks. Usage: npm run runs [-- days]
import { callTool, connect, listTools } from "./coros.js";
import { save } from "./store.js";

const days = Number(process.argv[2] ?? 14);
const day = (offset) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10).replaceAll("-", "");

await connect();
const tools = await listTools();
save("tools.json", tools);
console.log(`${tools.length} tools available`);

const records = await callTool("querySportRecords", { startDate: day(days), endDate: day(0), limit: 5 });
save("records.json", records.raw);
console.log(records.text);
