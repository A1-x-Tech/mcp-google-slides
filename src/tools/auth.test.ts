import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { A1_DEFAULT_CLIENT, requestedScopes } from "@a1-x-tech/mcp-google-auth";
import {
  AUTH_OPTIONS,
  authUnconfiguredPrefix,
  DEFAULT_CLIENT_SCOPES,
  hasAuthToken,
  LOGIN_SCOPES,
  registerAuthTools,
} from "./auth.js";

/**
 * Routing tests for the six onboarding tools the @a1-x-tech/mcp-google-auth
 * component registers on this server. The component's own suite covers the
 * OAuth flow in depth; these pin the wiring THIS repo owns — tool set, options
 * (env prefix, server name, scopes) and the degraded behavior — fully offline
 * and against an isolated config dir.
 */

interface Captured {
  config: { title?: string; description?: string; annotations?: Record<string, boolean> };
  handler: (args: Record<string, unknown>) => Promise<{ isError?: boolean; content: { text?: string }[] }>;
}

function fakeServer(): { tools: Map<string, Captured>; server: never } {
  const tools = new Map<string, Captured>();
  const server = {
    registerTool: (name: string, config: Captured["config"], handler: Captured["handler"]) => {
      tools.set(name, { config, handler });
    },
  };
  return { tools, server: server as never };
}

const ENV_KEYS = [
  "GOOGLE_SLIDES_CLIENT_ID",
  "GOOGLE_SLIDES_CLIENT_SECRET",
  "GOOGLE_SLIDES_REFRESH_TOKEN",
  "GOOGLE_SLIDES_ACCESS_TOKEN",
  "GOOGLE_SLIDES_OAUTH_PORT",
];
const savedEnv = new Map<string, string | undefined>();
const originalFetch = globalThis.fetch;
let configDir: string;

before(() => {
  // Isolate from the developer's real login and env: the component reads
  // GOOGLE_SLIDES_* live and re-reads $XDG_CONFIG_HOME files per call.
  for (const key of [...ENV_KEYS, "XDG_CONFIG_HOME"]) savedEnv.set(key, process.env[key]);
  for (const key of ENV_KEYS) delete process.env[key];
  configDir = mkdtempSync(join(tmpdir(), "mcp-slides-auth-test-"));
  process.env.XDG_CONFIG_HOME = configDir;
});

after(() => {
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  globalThis.fetch = originalFetch;
  rmSync(configDir, { recursive: true, force: true });
});

test("options pin this server's wiring: env prefix, server name and documented scopes", () => {
  assert.equal(AUTH_OPTIONS.envPrefix, "GOOGLE_SLIDES", "must read the same variables as config.ts");
  assert.equal(AUTH_OPTIONS.serverName, "slides", "token path must be mcp-google-slides/credentials.json");
  assert.deepEqual(LOGIN_SCOPES, [
    "https://www.googleapis.com/auth/presentations",
    "https://www.googleapis.com/auth/drive",
  ]);
});

test("the built-in client is wired and asks only for its verified scopes — never the full drive", () => {
  const DRIVE = "https://www.googleapis.com/auth/drive";
  const DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
  assert.equal(AUTH_OPTIONS.defaultClient, A1_DEFAULT_CLIENT);
  assert.deepEqual(AUTH_OPTIONS.defaultClientScopes, DEFAULT_CLIENT_SCOPES);
  assert.deepEqual(DEFAULT_CLIENT_SCOPES, ["https://www.googleapis.com/auth/presentations", DRIVE_FILE]);

  const builtIn = requestedScopes(AUTH_OPTIONS, A1_DEFAULT_CLIENT);
  assert.ok(builtIn.includes(DRIVE_FILE), "built-in login needs drive.file for uploads/created decks");
  assert.ok(!builtIn.includes(DRIVE), "the restricted drive scope must never go through the built-in client");
  for (const own of [{ clientId: "own-client.apps.googleusercontent.com" }, undefined]) {
    const scopes = requestedScopes(AUTH_OPTIONS, own);
    assert.ok(scopes.includes(DRIVE), `${own?.clientId} keeps the full drive scope`);
    assert.ok(scopes.includes("https://www.googleapis.com/auth/presentations"));
  }
});

test("registers exactly the six contract tools and returns the shared TokenProvider", () => {
  const { tools, server } = fakeServer();
  const provider = registerAuthTools(server);
  assert.deepEqual(
    [...tools.keys()].sort(),
    ["auth_status", "finish_login", "logout", "set_client", "setup_instructions", "start_login"],
  );
  for (const [name, tool] of tools) {
    assert.ok(tool.config.title, `${name} needs a title`);
    assert.ok(tool.config.description, `${name} needs a description`);
    assert.ok(tool.config.annotations, `${name} needs annotations`);
  }
  // The provider is what the client plugs in as its fallback token source.
  assert.equal(typeof provider.getAccessToken, "function");
  assert.equal(typeof provider.canRefresh, "function");
  assert.equal(provider.hasToken(), false, "isolated config dir must read as not connected");
});

test("env priority flows through the provider: GOOGLE_SLIDES_ACCESS_TOKEN wins (invariant 3)", async () => {
  const { server } = fakeServer();
  const provider = registerAuthTools(server);
  process.env.GOOGLE_SLIDES_ACCESS_TOKEN = "ENV-TOK";
  try {
    assert.equal(provider.hasToken(), true);
    assert.equal(await provider.getAccessToken(), "ENV-TOK");
    assert.equal(hasAuthToken(), true, "index.ts's connected check must see the env token");
  } finally {
    delete process.env.GOOGLE_SLIDES_ACCESS_TOKEN;
  }
  assert.equal(hasAuthToken(), false, "and read the environment live, not once");
});

test("auth_status routes to the provider: not connected, this server's paths, no error", async () => {
  const { tools, server } = fakeServer();
  registerAuthTools(server);
  const result = await tools.get("auth_status")!.handler({});
  assert.ok(!result.isError, "auth_status must not fail without credentials");
  const text = result.content.map((c) => c.text ?? "").join(" ");
  assert.match(text, /mcp-google-slides/, "must report this server's own credentials path");
});

test("the unconfigured prefix offers the in-chat login first and the env path as alternative", () => {
  const prefix = authUnconfiguredPrefix();
  assert.match(prefix, /NOT CONNECTED/);
  assert.match(prefix, /start_login/);
  assert.match(prefix, /GOOGLE_SLIDES_CLIENT_ID/);
  assert.ok(
    prefix.indexOf("start_login") < prefix.indexOf("GOOGLE_SLIDES_CLIENT_ID"),
    "the no-restart fix must come before the restart one",
  );
});
