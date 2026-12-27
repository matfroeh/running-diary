import { invoke } from "@tauri-apps/api/core";

export type HttpRequest = { method: "GET" | "POST"; url: string; headers?: Record<string, string>; body?: string };
export type HttpResponse = { status: number; headers: Record<string, string>; body: ArrayBuffer };
export type Http = (request: HttpRequest) => Promise<HttpResponse>;

export const fromBase64 = (text: string): ArrayBuffer =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0)).buffer;

/** Rust makes the request, as the web view may only talk to the app itself. */
export const tauriHttp: Http = async ({ method, url, headers = {}, body }) => {
  const response = await invoke<{ status: number; headers: Record<string, string>; body: string }>("coros_http", {
    method,
    url,
    headers,
    body: body ?? null,
  });
  return { ...response, body: fromBase64(response.body) };
};

export const toText = (response: HttpResponse) => new TextDecoder().decode(response.body);

export function toJson<T>(response: HttpResponse): T {
  if (response.status >= 400) throw new Error(`COROS answered with error ${response.status}`);
  return JSON.parse(toText(response));
}
