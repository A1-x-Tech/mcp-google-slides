import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  A1_DEFAULT_CLIENT,
  registerGoogleAuth,
  TokenProvider,
  unconfiguredPrefix,
  type GoogleAuthOptions,
} from "@a1-x-tech/mcp-google-auth";
import { fail } from "./util.js";

/**
 * The scopes a login through the user's OWN client (env or set_client)
 * requests (the per-task table lives in docs/TOOLS.md). The component always
 * adds the identity scopes on top. The full `drive` scope rides along because
 * export and comments reach presentations this server did not create;
 * `drive.file` would fail on decks the user opened elsewhere.
 */
export const LOGIN_SCOPES = [
  "https://www.googleapis.com/auth/presentations",
  "https://www.googleapis.com/auth/drive",
];

/**
 * The scopes a login through the built-in A1 client requests. Google verifies
 * that client only for `presentations` (sensitive) and `drive.file`
 * (non-sensitive); the full `drive` scope is restricted (it needs a security
 * audit) and must never be asked for through it. With drive.file, export and
 * comments reach only presentations this server created — the client turns a
 * Drive 403/404 there into the own-client hint (DRIVE_FILE_ONLY_HINT).
 */
export const DEFAULT_CLIENT_SCOPES = [
  "https://www.googleapis.com/auth/presentations",
  "https://www.googleapis.com/auth/drive.file",
];

/**
 * The single source of the auth wiring: serverName "slides" puts the stored
 * login in ~/.config/mcp-google-slides/credentials.json (the component
 * prefixes "mcp-google-"), envPrefix keeps the provider reading the exact
 * GOOGLE_SLIDES_* variables config.ts documents — which is what preserves the
 * env-beats-stored priority for existing installs.
 */
export const AUTH_OPTIONS: GoogleAuthOptions = {
  serverName: "slides",
  envPrefix: "GOOGLE_SLIDES",
  scopes: LOGIN_SCOPES,
  // Built-in A1 OAuth client: login without a Google Cloud project. Env and set_client still win
  // and keep LOGIN_SCOPES; the built-in client asks only for its verified scopes.
  defaultClient: A1_DEFAULT_CLIENT,
  defaultClientScopes: DEFAULT_CLIENT_SCOPES,
  // Login-tool failures go through the server's own renderer, so telemetry gets their origin.
  fail,
};

/**
 * Registers the six onboarding tools (auth_status, setup_instructions,
 * set_client, start_login, finish_login, logout) and returns the TokenProvider
 * the client plugs in as its fallback token source — the same instance, so a
 * login finished mid-session is visible to the very next API call without a
 * restart.
 */
export function registerAuthTools(server: McpServer): TokenProvider {
  return registerGoogleAuth(server, AUTH_OPTIONS);
}

/** True when any token exists — env variables or a stored in-chat login. */
export function hasAuthToken(): boolean {
  return new TokenProvider(AUTH_OPTIONS).hasToken();
}

/** The "NOT CONNECTED" prefix for the initialize instructions (names both fixes). */
export function authUnconfiguredPrefix(): string {
  return unconfiguredPrefix(AUTH_OPTIONS);
}
