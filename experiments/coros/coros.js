// Minimal MCP client: JSON-RPC messages over HTTP POST.
import { load } from "./store.js";

// This test must never change anything in the account
const READ_ONLY = ["querySportRecords", "queryActivitySummary", "queryActivityFitFileDownloadUrls"];

const login = load("login.json");
if (!login) {
  console.error("Not logged in yet: npm run login");
  process.exit(1);
}

let id = 0;
let sessionId;
const send = async (method, params, isNotification = false) => {
  const res = await fetch(login.mcp_url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${login.access_token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(sessionId && { "Mcp-Session-Id": sessionId, "MCP-Protocol-Version": "2025-06-18" }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", method, params, ...(!isNotification && { id: ++id }) }),
    signal: AbortSignal.timeout(45000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${method}: ${res.status} ${body.slice(0, 300)}`);
  sessionId = res.headers.get("mcp-session-id") ?? sessionId;
  if (isNotification) return;
  // The answer is either plain JSON or a stream of "data: {...}" events
  const messages = res.headers.get("content-type")?.includes("event-stream")
    ? body.split(/\r?\n\r?\n/).map((event) => event.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).join("\n")).filter((d) => d.trim()).map((d) => JSON.parse(d))
    : [JSON.parse(body)];
  const answer = messages.find((message) => message.id === id);
  if (!answer || answer.error) throw new Error(`${method}: ${JSON.stringify(answer?.error ?? "no answer")}`);
  return answer.result;
};

export const connect = async () => {
  await send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "local-fit-test", version: "0.1.0" } });
  await send("notifications/initialized", {}, true);
};
export const listTools = async () => (await send("tools/list", {})).tools;
// COROS sends its text as a quoted JSON string ("line 1\\nline 2")
const unwrap = (text) => {
  try {
    const value = JSON.parse(text);
    return typeof value === "string" ? value : text;
  } catch {
    return text;
  }
};
export const callTool = async (name, args) => {
  if (!READ_ONLY.includes(name)) throw new Error(`${name} is not allowed in this test`);
  const result = await send("tools/call", { name, arguments: args });
  const text = (result.content ?? []).map((part) => unwrap(part.text ?? `[${part.type}]`)).join("\n");
  if (result.isError) throw new Error(`${name}: ${text}`);
  return { text, data: result.structuredContent, raw: result };
};
