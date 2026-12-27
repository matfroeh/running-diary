// Login with OAuth 2.0 and PKCE: COROS shows its own login page in the browser and sends back a code.
// The app never sees the password.
import { invoke } from "@tauri-apps/api/core";
import { toJson, type Http } from "./http";

const DISCOVERY_URL = "https://mcp.coros.com/.well-known/oauth-protected-resource/mcp";
const SCOPE = "openid mcp.tools offline_access"; // offline_access: allows to renew the login
const RENEW_BEFORE = 24 * 60 * 60 * 1000;

export type Login = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  clientId: string;
  mcpUrl: string;
  tokenUrl: string;
};

// Not in the database, so that it does not end up in backup files
const KEY = "coros";
export const getLogin = (): Login | null => JSON.parse(localStorage.getItem(KEY) ?? "null");
const saveLogin = (login: Login) => localStorage.setItem(KEY, JSON.stringify(login));
export const disconnect = () => localStorage.removeItem(KEY);

export const cancelConnect = () => invoke("coros_login_cancel");

const form = (values: Record<string, string>) => ({
  method: "POST" as const,
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(values).toString(),
});

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const randomText = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

type Tokens = { access_token: string; refresh_token?: string; expires_in: number };

/** Opens the login page and waits until the user has finished there. */
export async function connect(http: Http) {
  const get = async <T>(url: string) => toJson<T>(await http({ method: "GET", url }));
  // Leads to the server of the region, e.g. mcpeu.coros.com
  const { resource, authorization_servers } = await get<{ resource: string; authorization_servers: string[] }>(DISCOVERY_URL);
  const server = await get<Record<"authorization_endpoint" | "token_endpoint" | "registration_endpoint", string>>(
    `${authorization_servers[0]}/.well-known/oauth-authorization-server`,
  );

  const redirectUri = `http://127.0.0.1:${await invoke<number>("coros_login_listen")}/callback`;
  const { client_id: clientId } = toJson<{ client_id: string }>(
    await http({
      method: "POST",
      url: server.registration_endpoint,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Local FIT import",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: SCOPE,
      }),
    }),
  );

  // Only the one who knows the verifier can exchange the code
  const verifier = randomText();
  const state = randomText();
  const challenge = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: SCOPE,
    state,
    code_challenge: toBase64Url(new Uint8Array(challenge)),
    code_challenge_method: "S256",
    resource,
  });
  await invoke("coros_login_open", { url: `${server.authorization_endpoint}?${query}` });

  const answer = new URLSearchParams(await invoke<string>("coros_login_wait"));
  const code = answer.get("code");
  if (answer.get("state") !== state || !code) throw new Error("COROS did not confirm the login");

  const tokens = toJson<Tokens>(
    await http({
      url: server.token_endpoint,
      ...form({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        code_verifier: verifier,
        resource,
      }),
    }),
  );
  saveLogin({ ...toLogin(tokens), clientId, mcpUrl: resource, tokenUrl: server.token_endpoint });
}

const toLogin = (tokens: Tokens) => ({
  accessToken: tokens.access_token,
  refreshToken: tokens.refresh_token,
  expiresAt: Date.now() + tokens.expires_in * 1000,
});

/** Returns a valid login and renews it if necessary. */
export async function getValidLogin(http: Http): Promise<Login> {
  const login = getLogin();
  if (!login) throw new Error("Please connect to COROS first");
  if (Date.now() < login.expiresAt - RENEW_BEFORE || !login.refreshToken) return login;

  const response = await http({
    url: login.tokenUrl,
    ...form({ grant_type: "refresh_token", refresh_token: login.refreshToken, client_id: login.clientId }),
  });
  if (response.status === 400 || response.status === 401) return expire();
  const tokens = toJson<Tokens>(response);
  const renewed = { ...login, ...toLogin(tokens), refreshToken: tokens.refresh_token ?? login.refreshToken };
  saveLogin(renewed);
  return renewed;
}

export function expire(): never {
  disconnect();
  throw new Error("The COROS login has expired. Please connect again.");
}
