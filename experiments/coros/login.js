// Step 1: log in to COROS in the browser (OAuth 2.0 with PKCE, no server or secret needed).
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { save } from "./store.js";

const PORT = 8765;
const START_URL = `http://127.0.0.1:${PORT}/`;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = "openid mcp.tools offline_access"; // offline_access: allows to renew the login

const json = async (res) => {
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${res.url}: ${body.slice(0, 300)}`);
  return JSON.parse(body);
};

// Find the server responsible for this region (e.g. mcpeu.coros.com)
const resource = await json(await fetch("https://mcp.coros.com/.well-known/oauth-protected-resource/mcp"));
const issuer = resource.authorization_servers[0];
const server = await json(await fetch(`${issuer}/.well-known/oauth-authorization-server`));
for (const url of [resource.resource, issuer, server.token_endpoint, server.authorization_endpoint, server.registration_endpoint])
  if (!/^https:\/\/[a-z]+\.coros\.com(\/|$)/.test(url)) throw new Error(`Unexpected address: ${url}`);

// Register this script as an app. It gets an id but no secret.
const client = await json(
  await fetch(server.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Local FIT test",
      redirect_uris: [REDIRECT_URI],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    }),
  })
);

// PKCE: only the one who knows the verifier can exchange the code for tokens
const verifier = randomBytes(48).toString("base64url");
const state = randomBytes(16).toString("base64url");
const loginUrl = `${server.authorization_endpoint}?${new URLSearchParams({
  response_type: "code",
  client_id: client.client_id,
  redirect_uri: REDIRECT_URI,
  scope: SCOPE,
  state,
  code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  code_challenge_method: "S256",
  resource: resource.resource,
})}`;

const code = await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error("No login within 9 minutes")), 9 * 60 * 1000);
  const web = createServer((req, res) => {
    const url = new URL(req.url, START_URL);
    if (url.pathname === "/") return res.writeHead(302, { Location: loginUrl }).end();
    if (url.pathname !== "/callback") return res.writeHead(404).end();
    const answer = url.searchParams;
    const valid = answer.get("state") === state && answer.get("code");
    res.writeHead(valid ? 200 : 400, { "Content-Type": "text/plain", Connection: "close" });
    res.end(valid ? "Connected. You can close this tab." : "Login failed.");
    clearTimeout(timeout);
    web.close();
    valid ? resolve(answer.get("code")) : reject(new Error(`Login failed: ${answer.get("error") ?? "invalid answer"}`));
  });
  web.listen(PORT, "127.0.0.1", () => console.log(`Open this address in your browser: ${START_URL}`));
});

const tokens = await json(
  await fetch(server.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: client.client_id,
      code_verifier: verifier,
      resource: resource.resource,
    }),
  })
);
save("login.json", { ...tokens, client_id: client.client_id, mcp_url: resource.resource, token_endpoint: server.token_endpoint });
console.log("Login saved.", {
  validDays: Math.round(tokens.expires_in / 86400),
  renewable: Boolean(tokens.refresh_token),
  scope: tokens.scope,
});
process.exit(0);
