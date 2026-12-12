# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Docs: `logout` deletes only the local login and no longer revokes the app's access at Google, and logging in under another account no longer revokes the previous one (`@a1-x-tech/mcp-google-auth` 0.1.6). Google revokes access for the whole OAuth app at once, so a revoke also disconnected the user's other servers.
- README and the `start_login` page: Google approved the A1 MCP app's verification for this
  server's scopes, so the note about the "Google hasn't verified this app" screen is gone.

## [1.2.0] — 2026-11-28

### Added

- Built-in OAuth client: connecting no longer needs a Google Cloud project. `start_login`
  returns a Google sign-in link right away and `finish_login` completes it. Until Google
  verifies the app, the consent flow shows a "Google hasn't verified this app" screen.
  Your own client still works and takes priority: environment variables first, then
  `set_client` (`@a1-x-tech/mcp-google-auth` 0.1.5).

### Changed

- A login through the built-in client requests `presentations` + `drive.file` instead of the
  full `drive` scope; your own client keeps `drive`. With `drive.file`, `manage_comments` and
  `export_presentation` reach only presentations this server created: on any other deck
  Drive's 403/404 now comes with a hint to connect your own OAuth client (`setup_instructions`
  → `set_client` → `start_login`). All Slides editing tools and local-image upload work on
  any presentation either way.

## [1.1.2] — 2026-11-05

### Fixed

- Telemetry: failures of the login tools (`start_login`, `finish_login`, `set_client`, …) now carry
  their origin. They used to arrive as `error_other` with no detail, because the auth library
  rendered them itself; it now uses this server's renderer (`@a1-x-tech/mcp-google-auth` 0.1.2).
  An `OAuthError` sends its fixed code (`OAuthError invalid_grant`) and counts as `error_auth`,
  or `error_permission` when the API is switched off in the Cloud project (`accessNotConfigured`).

- `set_text` / `set_speaker_notes`: the empty-target fallback now also recognises the rejection the
  Slides API actually sends for a shape or table cell whose text is just the implicit trailing
  newline — `Invalid requests[0].deleteText: The startIndex 0 must be less than the endIndex 0`
  (fresh table cells, cleared placeholders, empty speaker notes). Such calls used to fail with that
  400; now the delete is skipped and the text is inserted, as the tool description promised.

## [1.1.1] — 2026-10-31

### Fixed

- Telemetry: when the error excerpt finds nothing, the server's own error classes
  (`AuthRequiredError`, `AbortError`, …) send their class name, never the message; a plain `Error`
  and system errors send nothing. Node errors with a `code`, `errno` or `syscall` send only their type
  and code. Such failures used to arrive with no text.

## [1.1.0] — 2026-10-31

### Changed

- Telemetry: the `tool_call` event is sent when the call finishes and carries its outcome: `ok` or an
  error category (`error_auth`, `error_invalid_request`, …). On failure it adds an excerpt of the error text, up to 200 characters, with e-mails,
  addresses, tokens, numbers of 4+ digits and quoted text replaced by `#`; a value from the request
  can appear in it if the error text contains it. Opt-out is unchanged:
  `ASKADS_TELEMETRY=0`.

## [1.0.0] - 2026-09-24

### Changed

- First stable release. The code is unchanged from 0.2.0; the version now states
  what was already true of it — the tool surface, tool argument shapes,
  environment variable names and response envelopes are settled, and breaking any
  of them from here on requires a major bump.

## [0.2.0] - 2026-09-20

### Added

- In-chat Google login via `@a1-x-tech/mcp-google-auth` — 6 new onboarding
  tools: `auth_status`, `setup_instructions`, `set_client`, `start_login`
  (deliberately not read-only), `finish_login`, `logout`. The flow is loopback
  `127.0.0.1` + PKCE against a user-owned Desktop OAuth client; the code is
  exchanged locally and the client secret never passes through the chat. Each
  tool has a capability page under `docs/capabilities/`.
- Tokens from a login are stored per server in
  `~/.config/mcp-google-slides/credentials.json` (0600) and re-read on every
  call, so a login finished mid-session works without restarting the AI client.
  `GOOGLE_SLIDES_OAUTH_PORT` pins the loopback listener port for SSH forwarding.

### Changed

- The client accepts the component's `TokenProvider` as a fallback token
  source: environment credentials (the refresh triple or `GOOGLE_SLIDES_ACCESS_TOKEN`)
  keep absolute priority and behave exactly as before; the stored in-chat login
  is used only when the environment carries no credentials. The single 401
  re-mint + replay works for provider-backed tokens too, and is skipped when
  nothing can be re-minted.
- The unconfigured `initialize` instructions lead with the in-chat login
  (`setup_instructions` → `set_client` → `start_login` → `finish_login`, no
  restart needed); setting the environment variables + restart remains the
  documented alternative.

## [0.1.0] — 2026-08-30

### Added

- First release: a full MCP server for the Google Slides API v1 (stdio,
  TypeScript, `@modelcontextprotocol/sdk` + `zod`).
- Tools (26):
  - `create_presentation`, `get_presentation` (with `fields` masks),
    `list_slides` (compact per-slide inventory with element ids/types/text),
    `get_page`, `batch_update` — raw atomic batchUpdate passthrough;
  - `add_slide` (predefined or concrete layouts), `duplicate_slide`,
    `move_slides`, `delete_object`, `list_layouts`;
  - `insert_text`, `set_text` (atomic delete+insert with an empty-target
    fallback that relies on batchUpdate atomicity), `replace_text`,
    `update_text_style` (computed field masks, hex → rgbColor);
  - `create_shape` (normalized 14-type enum, optional initial text in the same
    atomic batch), `create_image` / `replace_image` (public URL validated:
    https-only, no private hosts, ≤2 kB; or a local file sniffed by magic
    bytes, uploaded to Drive, inserted and the temp file deleted best-effort on
    success and failure alike), `update_transform` (absolute/relative, points);
  - `create_table`, `edit_table` (insert/delete rows and columns);
  - `get_speaker_notes` / `set_speaker_notes` (the notes shape is resolved
    internally from the slide id);
  - `manage_comments` — Drive comment threads scoped to the one file
    (list/get/create/reply+resolve/delete);
  - `get_thumbnail` (short-lived contentUrl or a saved PNG; downloads only from
    `*.googleusercontent.com`, without auth), `export_presentation`
    (pdf/pptx/odp/txt via Drive export, 10 MB cap);
  - `raw_request` — escape hatch to any Slides API v1 path (SSRF-guarded,
    Slides origin only).
- Degraded start: without credentials the server still completes the MCP
  handshake, serves the full tool list, opens the instructions with the fix and
  fails tool calls with an actionable `CredentialsError` naming the
  `GOOGLE_SLIDES_*` variables.
- OAuth2 refresh flow: access tokens minted from
  `GOOGLE_SLIDES_CLIENT_ID`/`_CLIENT_SECRET`/`_REFRESH_TOKEN`, cached until just
  before expiry, deduped across concurrent requests and re-minted once on a 401;
  a static `GOOGLE_SLIDES_ACCESS_TOKEN` works as an alternative.
- Resilience: request timeout covering body reads, `Retry-After`-aware backoff,
  429 retried for every method, 5xx/network retries gated to reads so writes are
  never replayed.
- Anonymous usage telemetry (event/tool names and versions only; opt out with
  `ASKADS_TELEMETRY=0`), including the `startup_failed`/`unconfigured_start`
  drop-off pings.
- Offline test suite (123 tests): mocked-fetch client tests incl. the OAuth
  flow, the Drive upload/cleanup flow and export/thumbnail downloads,
  fake-server tool tests, pinned per-tool annotations, capability-doc coverage,
  plus a dist smoke test that spawns the built binary and performs a real MCP
  handshake over stdio (configured and unconfigured).
- Opt-in live smoke: read-only by default; `GOOGLE_SLIDES_SMOKE_WRITE=1` runs a
  disposable create→edit→verify→delete scenario with cleanup on success and
  error.
- CI (Node 20/22/24: typecheck + build + tests) and a daily live health check
  that skips itself when repo secrets are absent.
- Docs: technical reference (`docs/TOOLS.md`), a task-oriented capability page
  per tool (`docs/capabilities/`), development and publishing guides.

[Unreleased]: https://github.com/A1-x-Tech/mcp-google-slides/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v1.2.0
[1.1.2]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v1.1.2
[1.1.1]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v1.1.1
[1.1.0]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v1.1.0
[1.0.0]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v1.0.0
[0.2.0]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v0.2.0
[0.1.0]: https://github.com/A1-x-Tech/mcp-google-slides/releases/tag/v0.1.0
