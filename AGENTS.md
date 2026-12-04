# AGENTS.md — 웹 단축어 매크로 (WebMacro)

This file is for coding agents (Codex, Claude Code, …). Read it before changing anything.

## What this is
A Chrome MV3 extension that replays "Apple-Shortcuts-like" step lists on business web apps
(ERP grids, MRP pages): open a site/tab → click menus by **name** → tick checkboxes →
right-click a grid cell → copy to clipboard → paste into another site, etc.
Plus a Windows installer (NSIS) and a GitHub-based auto-updater.

UI language is **Korean**. Keep all user-facing strings Korean; code/comments may be either.

## Core principles (do not break)
1. **Never locate by coordinates.** Elements are found by visible text, role, table column
   header, field label, or (last resort) a CSS selector recorded for nameless icons.
   Coordinates are only computed at click time from the found element.
2. Menus move/collapse: a locator must survive scrolling, collapsed sidebars, hover-expanded
   icon bars and virtual-scroll grids (see `reveal()`, `scrollSearch`, hover-settle in runner).
3. Two input modes: `trusted` (chrome.debugger CDP `Input.dispatch*`) and synthetic DOM events
   as fallback. Both paths must keep working (tests cover both).
4. Sample data / mocks must stay **generic** — no real company names, hostnames, warehouse
   names or personal data in this public repo.

## Layout
```
extension/            ← the unpacked extension (this exact folder is what users load / the updater mirrors)
  manifest.json       ← version here drives installer + auto-update. Bump it for every release.
  background.js       ← side-panel behavior, auto-reload when files on disk change, GitHub "NEW" badge
  lib/steps.js        ← STEP_TYPES: every step type, its fields, defaults, summary text (editor is generated from this)
  lib/runner.js       ← Runner: executes steps; tab reuse, frame search, CDP input, menuPath, table ops
  lib/store.js        ← chrome.storage persistence + sample workflows
  lib/clipboard.js    ← clipboard via offscreen document (offscreen/)
  content/engine.js   ← injected into every frame (isolated world, window.__wbm): locate/act ops
                        (find, click, range, extract, check, expanded, scrollSearch, describeTarget …)
  content/picker.js   ← "🎯 pick element" overlay (pass-through 펼치기 mode, multi menu-path mode)
  content/recorder.js ← record mode event capture in pages
  ui/editor.*         ← options page: workflow/site/step editor, record button, run panel
  ui/sidepanel.*      ← side panel: run workflows, pause/continue, log, update banner
  ui/recorder.js      ← turns recorded events into steps (menuPath merging, check merging, site auto-add)
  ui/runpanel.js      ← shared run UI; writes 'wbm.busy' heartbeat while running/recording
tools/update.ps1      ← Windows updater: downloads repo zip from GitHub, robocopy /MIR into <install>\extension
installer/*.nsi       ← NSIS: setup.nsi (installer), updater.nsi (silent wrapper), connect.nsi; build.sh
tests/                ← Playwright E2E tests against local mock sites
  erp/ mrp/           ← simple mock ERP (virtual grid, context menu) + MRP   (ports 8001/8002)
  ama/ mrp2/          ← Amaranth-style ERP mock (icon bar, nested LNB tree, check popup) + MRP (8003/8004)
  api/server.js       ← WEHAGO-style signed API mock (8005): sets login cookies, verifies wehago-sign, returns rows
  run-all.js          ← starts mock servers and runs every test with output assertions
```

## Running tests
Requirements: Node 18+, Python 3 (for `http.server`), Playwright with Chromium.
```bash
npm install
npx playwright install chromium   # skip if a Chromium for this Playwright is already present
npm test                          # = node tests/run-all.js  → "6/6 통과", exit 0
node tests/run-all.js ama         # only tests whose name/args contain "ama"
VERBOSE=1 npm test                # print full logs for passing tests too
```
- Tests launch Chromium **headless with the extension loaded** (`--load-extension=extension`).
  Extensions require Playwright's bundled Chromium (`channel: 'chromium'`), not Google Chrome stable.
- `run-all.js` checks exit code + expected strings in each test's stdout (see `TESTS` in it).
  When adding a feature, extend a mock page in `tests/*/index.html` and add a scenario + expectations.
- A single test can be run directly while the mock servers are up:
  `cd tests && node run-test3.js` (start servers with `node tests/run-all.js` once, or `python3 -m http.server 8003` in `tests/ama`).
- Tests write screenshots (`tests/*.png`) — ignored by git, useful for debugging.

## apiCall step (direct data API)
- `Runner` case `apiCall` runs `tabApiCall()` inside the site tab (frame 0, isolated world) via
  `chrome.scripting.executeScript({ func })`: same-origin fetch with the page's login cookies.
- `auth: 'wehago'` (Amaranth10/WEHAGO): token = cookie `oAuthToken` **URL-decoded**, key = cookie `signKey`;
  headers `authorization: Bearer <token>`, `transaction-id` (32 hex), `timestamp` (unix s),
  `wehago-sign = base64(HMAC-SHA256(token + tid + timestamp + url.pathname, key))`.
  Forgetting to URL-decode the cookie gives HTTP 500 (not 401) on the real server.
- Rows = `rowsKey` path or the largest array of objects; saved as TSV in `{{saveAs}}`, plus `_행수`, `_json`.
- Date variables come from `dateVars()` in runner.js (local date, YYYYMMDD).
- Never commit real company endpoints/bodies; users keep their own workflow JSON (export/import).

## Debugging tips
- Runner log lines (`[panel] …` in test output) show each step and *why* a locate failed
  (not found / hidden / covered by another element / ambiguous).
- Engine version guard: `window.__wbm.version` in `content/engine.js`. **Bump it when you change
  engine.js**, otherwise already-injected pages keep the old engine until reload.
- `describeTarget()` decides what the picker/recorder stores (text vs selector vs table cell vs field).
- Menu expansion logic: `Runner.menuPath()` + engine `expanded` op (checks parent/grandparent visibility
  of the next item, or `aria-expanded`). Over-broad ancestor checks caused false "already expanded" before.
- Known gap: `chrome.runtime.reload()` after the updater replaces files can't be verified in headless
  Playwright (extension pages become ERR_BLOCKED_BY_CLIENT there). In real Chrome it is the standard
  hot-reload pattern; the side panel also tells the user to press ↻ in chrome://extensions as fallback.

## Releasing (auto-update)
1. Make changes, `npm test` must pass.
2. Bump `extension/manifest.json` `version` (semver x.y.z).
3. Commit + push to `main`. Installed PCs pick it up: scheduled task `WebMacroUpdate` (every 2h) or
   the side panel's [지금 업데이트] → `webmacro-update://now` → `updater.exe /interactive` → `tools/update.ps1`.
   The running extension notices the new manifest version within ~1 min and reloads itself
   (not while a run/recording is active — `wbm.busy`).
4. Installer only needs rebuilding when `installer/` or `tools/` change: `sh installer/build.sh`
   (needs `makensis`, e.g. `apt install nsis`). Output: `installer/build/WebMacro_Setup_<ver>.exe`.

The repo must stay **public** (or the updater needs a token): `update.ps1` downloads
`raw.githubusercontent.com/<repo>/main/extension/manifest.json` and `codeload.github.com/<repo>/zip/refs/heads/main`.
Repo name is hard-coded in `extension/background.js` and `tools/update.ps1` (`REPO`).

## Conventions
- Plain JS, no build step, no dependencies inside `extension/` (ES modules in UI/background; content
  scripts are classic scripts injected via `chrome.scripting.executeScript`).
- New step type: add to `STEP_TYPES` in `lib/steps.js` (fields/defaults/summary) and a `case` in
  `Runner.runStep`; engine ops go in `content/engine.js`; recorder mapping in `ui/recorder.js` if recordable.
- Keep `tools/update.ps1` ASCII-only (Windows PowerShell 5 encoding).
