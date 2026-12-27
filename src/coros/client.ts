// Client for the COROS MCP server: JSON-RPC messages over HTTP.
import { expire, type Login } from "./login";
import { toText, type Http } from "./http";

const PROTOCOL = "2025-06-18";

/** The app only reads. All other tools are refused, e.g. those that change the training calendar. */
const READ_ONLY = ["querySportRecords", "queryActivityFitFileDownloadUrls"] as const;
export type CallTool = (name: (typeof READ_ONLY)[number], args: Record<string, unknown>) => Promise<string>;

type Message = { id?: number; result?: { content?: { text?: string }[]; isError?: boolean }; error?: { message?: string } };

export async function openCoros(http: Http, login: Login): Promise<CallTool> {
  let nextId = 0;
  let session: string | undefined;

  const send = async (method: string, params: object, isNotification = false) => {
    const id = isNotification ? undefined : ++nextId;
    const response = await http({
      method: "POST",
      url: login.mcpUrl,
      headers: {
        Authorization: `Bearer ${login.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(session && { "Mcp-Session-Id": session, "MCP-Protocol-Version": PROTOCOL }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    if (response.status === 401) return expire();
    if (response.status >= 400) throw new Error(`COROS answered with error ${response.status}`);
    session = response.headers["mcp-session-id"] ?? session;
    if (isNotification) return;

    const answer = parseMessages(response.headers["content-type"], toText(response)).find((message) => message.id === id);
    if (!answer?.result) throw new Error(answer?.error?.message ?? "COROS did not answer");
    return answer.result;
  };

  await send("initialize", {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: "local-fit-import", version: "1.0.0" },
  });
  await send("notifications/initialized", {}, true);

  return async (name, args) => {
    if (!READ_ONLY.includes(name)) throw new Error(`${name} is not allowed`);
    const result = await send("tools/call", { name, arguments: args });
    const text = unwrap(result?.content?.map((part) => part.text ?? "").join("\n") ?? "");
    if (result?.isError) throw new Error(`COROS: ${text}`);
    return text;
  };
}

/** The answer is either JSON or a stream of "data: {...}" events. */
const parseMessages = (contentType: string | undefined, body: string): Message[] =>
  contentType?.includes("event-stream")
    ? body
        .split(/\r?\n\r?\n/)
        .map((event) => event.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5)).join("\n"))
        .filter((data) => data.trim())
        .map((data) => JSON.parse(data))
    : [JSON.parse(body)];

/** COROS sends its text as a quoted JSON string ("line 1\nline 2"). */
const unwrap = (text: string) => {
  try {
    const value = JSON.parse(text);
    return typeof value === "string" ? value : text;
  } catch {
    return text;
  }
};
