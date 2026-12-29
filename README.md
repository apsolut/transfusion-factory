<p align="center">
  <img src="docs/img/hero-factory-line.png" alt="Transfusion Factory: a feature request goes in, verified, merged code comes out" width="100%">
</p>

<h1 align="center">Transfusion Factory</h1>

<p align="center"><b>A feature request goes in. Verified, merged code comes out.</b><br>
A gated software factory and SDLC harness written in <a href="https://blood-lang.org/">Anomaly's Blood</a>, shipped as one native binary (<code>blood_factory</code>) that AI agents drive over MCP or that runs the whole pipeline on its own.</p>

<p align="center">
  <img alt="Blood 0.0.26" src="https://img.shields.io/badge/Blood-0.0.26-c8102e">
  <img alt="tests 39/39" src="https://img.shields.io/badge/blood%20test-39%2F39-2ea44f">
  <img alt="MCP tools 12" src="https://img.shields.io/badge/MCP%20tools-12-1f6feb">
  <img alt="Docker ready" src="https://img.shields.io/badge/Docker-ready-2496ed?logo=docker&logoColor=white">
  <img alt="pre-alpha" src="https://img.shields.io/badge/status-pre--alpha-orange">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://transfusion.apsolut.dev/"><img alt="Website: transfusion.apsolut.dev" src="https://img.shields.io/badge/website-transfusion.apsolut.dev-f43f5e"></a>
</p>

<p align="center">
  <a href="https://transfusion.apsolut.dev/"><b>▶ Live demo</b></a> &nbsp;·&nbsp;
  <a href="https://transfusion.apsolut.dev/getting-started.html"><b>🚀 Get started</b></a> &nbsp;·&nbsp;
  <a href="HOW.md"><b>📖 How it works</b></a> &nbsp;·&nbsp;
  <a href="#docker"><b>🐳 Docker</b></a>
</p>

<p align="center"><sub>Source on GitHub: <a href="https://github.com/apsolut/transfusion-factory">apsolut/transfusion-factory</a> (MIT). Local copies of the guides: <a href="GETTING-STARTED.md">GETTING-STARTED.md</a> (beginner setup for Windows / Docker + Claude Code, Codex, Agy, Grok) and <a href="HOW.md">HOW.md</a> (visual guide). Ready-made client configs: <a href="examples/mcp-clients/">examples/mcp-clients/</a>.</sub></p>

---

## See it run

<p align="center">
  <a href="https://transfusion.apsolut.dev/"><img src="docs/img/sim-demo.gif" alt="The landing-page simulator playing a clear feature request from Discovery to Merged" width="960"></a>
</p>

<p align="center"><sub>The <a href="https://transfusion.apsolut.dev/">live simulator</a> autoplays a clear request ("Add a <code>--json</code> flag to the CLI, with unit tests") from G0 Discovery to Merged. Every verdict comes from the factory's real gate state machine (<code>src/sdlc.blood</code>), compiled to WebAssembly.</sub></p>

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/img/sim-refused.png" alt="REFUSED stamp at Discovery" width="100%"></td>
    <td align="center" width="33%"><img src="docs/img/sim-blocked.png" alt="BLOCKED after 3 strikes" width="100%"></td>
    <td align="center" width="33%"><img src="docs/img/sim-merged.png" alt="MERGED into main" width="100%"></td>
  </tr>
  <tr>
    <td align="center"><b>REFUSED</b><br><sub>Claude tries to skip straight to G2 Architecture. The enforcer refuses, says why, and names the next allowed step.</sub></td>
    <td align="center"><b>BLOCKED</b><br><sub>A vague "make it enterprise-ready" request fails G0 three times. The story locks in Blocked; only a human can unblock it.</sub></td>
    <td align="center"><b>MERGED</b><br><sub>Computed tests pass, agy approves the pinned tree, the branch merges into main, and the merged test gate passes.</sub></td>
  </tr>
</table>

## What it is

- **One Blood binary, six modes:** autonomous `run`, a stdio MCP server with 12 tools, and the operator commands `approve`, `unblock`, `resume` and `demo`.
- **Gated SDLC:** Discovery (G0) → Reuse Audit (G1) → Architecture (G2) → Plan Gate → Build in an isolated `git worktree` → computed test gate → adversarial cross-model review → merge → merged test gate → Done.
- **Deterministic enforcement:** every transition goes through `sdlc_step` (`src/sdlc.blood`) and `engine_step` (`src/state.blood`), both checked by Blood's finite-state model checker (`pkg/verify`). Refusals explain themselves, and 3 refusals at G0/G1/G2 block the story.
- **Swappable agents:** `factory.toml` maps each role to a CLI. Defaults are `claude` for discovery, reuse audit, architecture and coding, and `agy` (Gemini) for independent review. Codex and Grok CLIs can take roles too.
- **SQLite audit ledger:** every gate result, refusal, decision and test output is recorded, with evidence labelled `computed` (run by the factory) or `self_reported` (submitted by an agent).
- **Runs anywhere Docker runs:** the image bundles the binary, git, Node, `claude` and `agy`, and serves MCP over stdio or token-protected HTTP, which is the easy path on Windows.

<p align="center">
  <img src="docs/img/three-doors.png" alt="Three doors, one factory: MCP client, autonomous run, Docker" width="900">
</p>

## Quick start

Docker (Windows PowerShell; on macOS/Linux use `cp` instead of `copy`):

```powershell
git clone https://github.com/apsolut/transfusion-factory.git && cd transfusion-factory
copy .env.example .env
docker compose --profile http up -d --build
```

Then connect your AI tool using the [beginner guide](https://transfusion.apsolut.dev/getting-started.html) ([GETTING-STARTED.md](GETTING-STARTED.md)), which walks through Docker Desktop, the token, and Claude Code, Codex, Agy and Grok step by step. More Docker options are under [Docker details & env vars](#docker).

---

## Reference

<details>
<summary><b>⌨️ CLI modes</b></summary>

A formally verified software factory and SDLC harness written in **Anomaly's Blood** (`blood 0.0.26`), shipping as a single native binary with six modes:

- `blood_factory run` — autonomous end-to-end SDLC pipeline using real headless AI agents (`claude` + `agy`), isolated `git worktree` execution, **Computed** test gates, adversarial cross-model review, merge that refuses a dirty `main` and rolls back on a failed merged test gate, and SQLite audit ledger.
- `blood_factory mcp` — hardened stdio JSON-RPC 2.0 MCP server (12 tools) enforcing the `pkg/verify`-proved SDLC gates, refusal rules (including 3-refusal blocking on G0/G1/G2), per-story pinned methodology packs, and append-only decision log.
- `blood_factory approve` — operator CLI to approve a story paused at `PlanGate` (and optionally run its build loop).
- `blood_factory unblock` — operator CLI to unblock a `Blocked` story back to its `resume_stage`.
- `blood_factory resume` — operator CLI to (re)run the verified build loop for a story that is in the PlanGate-approved `Build` stage, for example after a dirty-main refusal or after `unblock` returned it to `Build`.
- `blood_factory demo` — fast local demonstration of the rolling `std.sync.Channel` worker pool + git worktree build kernel.

### 1. Autonomous Run

```bash
./blood_factory run \
  --repo /path/to/git/repo \
  --request "Add --json flag to CLI with unit tests" \
  --plan-gate auto \
  --pack ./packs/default.toml \
  --config ./factory.toml \
  --db /path/to/factory.db \
  --story-id STORY-1
```

Optional flags: `--test-cmd "..."` (auto-detects `BLOOD_NO_VERDICT_CACHE=1 blood test`, `npm test`, or `python3 -m unittest discover -s tests -v`; if none detected, fails rather than silently passing). Plan gate: when `--plan-gate` is omitted, the run uses the pack's `policy.plan_gate_mode` (the default pack sets `human`); an explicit `--plan-gate auto|human` overrides the pack. With human mode the run pauses at `PlanGate`. `--repo` and `--db` are stored/opened as canonical absolute paths (relative paths are resolved against the current directory).

### 2. Operator Approve / Unblock

```bash
./blood_factory approve --db /path/to/factory.db --story-id STORY-1 --actor human --run-build
./blood_factory unblock --db /path/to/factory.db --story-id STORY-1 --actor human
```

### 3. Resume a Story in Build

```bash
./blood_factory resume --repo /path/to/git/repo --story-id STORY-1 \
  --db /path/to/factory.db \
  --config ./factory.toml
```

Optional flags: `--db` (default `<repo>/.blood-factory.db`), `--pack` (validated if given; the story keeps the pack pinned at creation), `--config`, `--test-cmd` (operator override of the test command). `resume` applies the same guards as MCP `factory_build_start`:

- the story must exist and be in `Build` with G0, G1, G2 and PlanGate passed (a `Blocked` story must first be unblocked by a human with `blood_factory unblock`; `PlanGate`, `Done`, `Failed` and `Removed` stories are refused);
- the story must have a `repo_path` pinned before PlanGate, and `--repo` must be that repository (compared canonically, so relative paths, trailing slashes and symlinks to the same directory match); a different repo is refused;
- the pinned repo must exist;
- the test command comes from `--test-cmd`, else the command stored for the story, else repo auto-detection, and is never empty;
- the build loop then enforces the clean-main check and the pinned reviewed tree exactly as for `factory_build_start`.

Refusals are printed as `REFUSED: <reason> | next: <hint>`. Like `approve` and `unblock`, a refused `resume` exits with status 0, and refusals made before the build loop starts are not written to the ledger. `--test-cmd` is an operator override used for this build; the build loop stores the command it used for the story. Without `--pack`, the factory loads its own `packs/default.toml` (the `packs/default.toml` next to the `blood_factory` executable, when present) before a `packs/default.toml` in the current directory. A completed resume prints a `Blood Factory Resume Summary` JSON (`BuildLoopOutcome`).

### 4. Stdio MCP Server (12 tools)

```bash
./blood_factory mcp --db ./factory.db --pack ./packs/default.toml --config ./factory.toml
```

Optional operator-only flags: `--allow-mcp-human`, `--test-cmd`, `--worker-cmd`, `--review-cmd`. The tools are listed under [The 12 MCP tools](#the-12-mcp-tools).

### 5. Demo (Rolling Channel Worker Pool)

```bash
./blood_factory demo /tmp/blood-factory-demo 2
```

</details>

<details>
<summary><b>🔌 The 12 MCP tools</b></summary>

| # | Tool | What it does |
|---|---|---|
| 1 | `factory_story_create` | create story, pin server methodology pack, store optional `repo_path`, advance `Intake -> Discovery`. |
| 2 | `factory_discovery_submit` | submit G0 acceptance criteria, blocking questions check, and checklist (3 refusals -> `Blocked`). |
| 3 | `factory_reuse_audit_submit` | submit G1 verdict (`reuse`\|`extend`\|`build_new`), `evidence_paths` (verified on disk if `repo_path` is set) or `justification`, and checklist (3 refusals -> `Blocked`). |
| 4 | `factory_architecture_submit` | submit G2 ADR (`chosen_option`, `alternatives`, `tasks`) and checklist (3 refusals -> `Blocked`). |
| 5 | `factory_plan_approve` | approve `PlanGate` (`human` mode requires operator CLI unless server started with `--allow-mcp-human`). |
| 6 | `factory_decision_add` | append-only `D-n` decision log with safe fallback; superseding a decision flags affected stories. |
| 7 | `factory_story_status` | full story state, metadata, gate results, decisions, and refusals. |
| 8 | `factory_pack_get` | return server default pack or a story's pinned pack (`story_id`). |
| 9 | `factory_build_start` | run the verified worktree build + server-computed test gate + review loop for a PlanGate-approved story. |
| 10 | `factory_story_unblock` | unblock a `Blocked` story back to `resume_stage` (requires operator CLI unless `--allow-mcp-human`). |
| 11 | `factory_review_submit` | submit an external reviewer verdict (`approve`\|`reject`); `approve` requires a passing **Computed** `MERGED_TEST_GATE`. |
| 12 | `factory_run_status` | query SQLite ledger for stories, tasks, transitions, and captured outputs. |

### MCP Registration

#### Claude Code (`--mcp-config` or `.mcp.json`) & Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "blood_factory": {
      "command": "/path/to/transfusion-factory/blood_factory",
      "args": [
        "mcp",
        "--db",
        "/path/to/transfusion-factory/factory.db",
        "--pack",
        "/path/to/transfusion-factory/packs/default.toml"
      ]
    }
  }
}
```

For Docker-based configs (stdio and HTTP) for Claude Code, Codex, Agy and Grok, see [`examples/mcp-clients/`](examples/mcp-clients/) and [GETTING-STARTED.md](GETTING-STARTED.md).

</details>

<details>
<summary><b>🧭 Lifecycle & gates</b></summary>

```
Feature Request
   │
   ▼
[G0 Discovery]  (claude, read-only)  ──► acceptance criteria, 0 blocking questions, checklist
   │  (3 refusals -> Blocked)
   ▼
[G1 ReuseAudit] (claude, read-only + git ls-files + disk path check) ──► reuse | extend | build_new
   │  (3 refusals -> Blocked)
   ▼
[G2 Architecture] (claude, read-only) ──► ADR chosen_option, alternatives, tasks, checklist
   │  (3 refusals -> Blocked)
   ▼
[PlanGate]  (human mode pauses for operator CLI; auto mode approves as agent)
   │
   ▼
[Build Kernel] (isolated git worktree on branch factory/<story-id>)
   ├── Coder Agent (claude) edits worktree files
   ├── Computed TEST_GATE (real sh -c <test_cmd> -> EvidenceKind.Computed; BLOOD_NO_VERDICT_CACHE=1 for Blood)
   ├── Adversarial Reviewer (agy / Gemini, read-only on git diff <base_sha> + test output)
   │     └── reject, timeout, or test fail -> loop back with feedback (combined limit -> Blocked)
   └── Approve -> commit -> remove worktree -> merge into main -> re-run MERGED_TEST_GATE (Computed)
         ├── Pass -> Done
         └── Fail -> rollback (git reset --hard <main_before>, ledger files preserved,
                     skipped if main changed during the merged gate) -> Failed
```

Every transition passes through `sdlc_step` (`src/sdlc.blood`) and `engine_step` (`src/state.blood`) and is persisted to SQLite (`src/ledger.blood`).

</details>

<details>
<summary><b>🛡️ Safety guards</b></summary>

- **No self-attested human bypass over MCP:** By default (`serve_mcp`), `actor="human"` is **refused** on `factory_plan_approve` and `factory_story_unblock`; an operator must approve/unblock out-of-band via `blood_factory approve` / `blood_factory unblock` (or explicitly start the MCP server with `--allow-mcp-human` for trusted operator-in-the-loop sessions).
- **No policy weakening over MCP:** MCP callers cannot supply `pack_path` or weaken a `human` server pack to `auto`.
- **No caller-controlled test/review commands or repo switching over MCP:** a story's `repo_path` must be pinned (at `factory_story_create`, or by `run --repo`) **before** PlanGate approval; both MCP `factory_plan_approve` and CLI `approve` refuse a PlanGate approval when no repo is pinned. After that, `factory_build_start` always builds in the pinned repo: it refuses a story with no pinned repo and refuses any caller `repo_path` that differs from the pinned one. Test/worker/review commands come only from server-side operator flags (`mcp --test-cmd/--worker-cmd/--review-cmd`), the command stored for the story, or repo auto-detection (never from MCP caller arguments).
- **No unmerged Done via `factory_review_submit`:** External review approval requires that the **latest** **Computed** `MERGED_TEST_GATE` row in the SQLite ledger passed. If the `Done` write fails after a passing merged gate and `main` is rolled back, the factory records a failing (invalidating) `MERGED_TEST_GATE` row, so a later `factory_review_submit approve` is refused.
- **No forged evidence labels:** All MCP gate submissions are recorded as `self_reported`; only server-executed shell commands (`TEST_GATE`, `MERGED_TEST_GATE`, and operator-configured `--review-cmd`) write `computed`.
- **Sanitized story IDs & safe git args:** Story IDs must match `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`; git commit/merge pass arguments via `Command.args` (no shell interpolation); existing story IDs cannot be overwritten by `run`.
- **Dirty-tree protection & verified rollback:** the factory requires `git status --porcelain --untracked-files=all` on `main` to succeed and be empty, both before the build starts and again before merging. The factory's own artifacts (`.blood-factory.db`, its `-wal`/`-shm`/`-journal` files, and `.factory-worktrees/`) are ignored by this check, so the default `run` ledger inside the repo does not block its own merge. Untracked Python test leftovers (`__pycache__/`, `*.pyc`, `*.pyo`, `.pytest_cache/`) are ignored by this check even when not gitignored; other untracked files count as dirty. A dirty `main` refuses the build/merge and leaves the story in `Build`, so it can be retried with `factory_build_start` after `main` is cleaned. It also refuses to merge if the pre-merge `HEAD` cannot be recorded. A failed merge or failed `MERGED_TEST_GATE` aborts/rolls back with `git reset --hard <main_before>`; the reset result and `HEAD == main_before` are checked and a failed rollback is reported in the summary as a WARNING.
- **Ledger-safe rollback:** before a rollback, ledger files that live directly in the repo (the open ledger from `PRAGMA database_list`, whatever `--db` path, plus the default `.blood-factory.db`, each with `-wal`/`-shm`/`-journal`) are moved into the git dir by hard link, which keeps their inode so the open SQLite connection keeps writing to the same file; after `git reset --hard` whatever the reset put at those paths is removed and the saved files are linked back (for example a ledger that was staged but not committed, or committed in an earlier commit) is restored byte-for-byte, and the summary notes `(ledger preserved across rollback: ...)`. Before merging, staged factory ledger files that are **not** tracked in `HEAD` are unstaged (`git rm --cached -f`, index only) so a staged ledger neither breaks the merge nor gets committed into main; a ledger committed in an earlier commit is left in the index. The clean-main check ignores the default ledger files (including modified tracked ones such as ` M .blood-factory.db-wal`) and the open ledger's files when a custom `--db` lives directly in the repo root.
- **Concurrent edits during the merged test gate:** main's HEAD and tracked working-tree changes (with content hashes, excluding factory artifacts) are fingerprinted right after the merge. Untracked files are not fingerprinted because `git reset --hard` never deletes them. If the merged gate fails, or a ledger error happens after the merge, and the fingerprint changed, the rollback is **not** performed: the merged commit and the edits stay in place, the summary says `rollback NOT performed`, and the story ends `Failed` for the operator to inspect. A ledger (SQLite) error while recording the merged-gate output or the `MERGED_TEST_GATE` result triggers this guarded rollback, the story is marked `Failed`, and the error is returned. A ledger error while recording `Done` triggers the guarded rollback and returns the error, but the story stays in `Build`; if the rollback ran, a failing `MERGED_TEST_GATE` row is recorded to invalidate the earlier pass.
- **Timeout-safe git/shell calls:** shell commands, agent CLIs, and the build loop's git calls (`worktree add`, `add`, `commit`, `merge`, `reset`) go through helpers that catch timeouts/IO errors. A failed `git worktree add` records `BuildFail` on the story; a `defer` removes the story worktree on every exit path, including `?` error returns. (The `demo`-only runner in `src/runner.blood` is separate.)
- **Reviewer sees the committed change set:** the review diff is built with `git add -A && git diff --cached --no-renames <base_sha>`, so coder commits, tracked edits, deletions, and every non-ignored new file (including binary files and files hidden by `-diff`/`textconv` gitattributes, which are shown as text via `--text --no-ext-diff --no-textconv`, and dependency directories) are included; nothing is skipped silently. If the diff exceeds 24 KB, or git fails, the attempt is rejected as "review diff incomplete" instead of being reviewed truncated. An empty base SHA fails the build. Python `__pycache__` directories are deleted before the diff is collected so the reviewed diff equals the committed diff.
- **Reviewed tree == committed tree == merged tree:** the factory records `git write-tree` when the review diff is collected. After approval it re-stages and refuses to commit if the tree changed during review. If the coder switched branches or detached HEAD, it moves the reviewed tree onto `factory/<id>` before committing, then checks `factory/<id>^{tree}` equals the reviewed tree. An empty change set is rejected as incomplete. After the merge, `Done` requires that `main` HEAD actually advanced.
- **No empty test command:** `run_story_build_loop` resolves an empty `test_cmd` (for example MCP-created stories approved with `approve --run-build`) from the stored command or repo auto-detection, and fails closed if it is still empty. If no test command can be detected, auto-detection yields a command that exits 1.
- **Ledger migration:** `ledger_init` adds `stories.max_review_rejections` with `ALTER TABLE` when opening older databases that lack it.

</details>

<details>
<summary><b>📦 Methodology packs & factory.toml roles (incl. Codex / Grok)</b></summary>

- **Methodology Packs (`packs/default.toml`):** Defines `[pack]` (`id`, `version`, `name`), `[policy]` (`plan_gate_mode`, `max_verify_failures`, `max_review_rejections`), and `[gates.discovery]`, `[gates.reuse_audit]`, `[gates.architecture]` checklists. Every story pins its pack in `story_packs`.
- **Agent Roles (`factory.toml`):** Maps `discovery`, `reuse_audit`, `architect`, `coder`, and `reviewer` to `cli`, `args`, and `timeout_sec`. Defaults to `claude` for coding and `agy` (Gemini) for independent adversarial review.

The default `factory.toml`:

```toml
# Blood Factory agent role configuration.
# Each role spawns an external CLI headlessly via std.sys.Process (no Blood TLS/crypto).
# Reviewer defaults to agy (Gemini) while coder defaults to claude (Anthropic) for true adversarial diversity.
# Failure limits and plan-gate policy live in the methodology pack (packs/default.toml).

[defaults]
timeout_sec = 300

[roles.discovery]
cli = "claude"
args = ["--permission-mode", "plan", "-p"]
timeout_sec = 180

[roles.reuse_audit]
cli = "claude"
args = ["--permission-mode", "plan", "-p"]
timeout_sec = 180

[roles.architect]
cli = "claude"
args = ["--permission-mode", "plan", "-p"]
timeout_sec = 180

[roles.coder]
cli = "claude"
args = ["--dangerously-skip-permissions", "-p"]
timeout_sec = 300

[roles.reviewer]
cli = "agy"
args = ["--mode", "plan", "-p"]
timeout_sec = 240
```

**Other agent CLIs as roles.** Codex and Grok can be factory roles by editing `factory.toml`; no Blood code changes are needed, because `src/agents.blood` runs `<cli> <...args> "<prompt>"` and extracts the fenced json code block from stdout.

- **Codex:** [`examples/mcp-clients/factory-roles/factory-codex.toml`](examples/mcp-clients/factory-roles/factory-codex.toml) is a ready-to-use config with Codex as coder (`codex exec ...`) and Agy (or Claude) as adversarial reviewer. Keep a different model family for review.
- **Grok:** the xAI Grok CLI can be used the same way (`grok --no-auto-update --output-format plain -p`, per xAI docs).
- Neither CLI is pre-installed in the default Docker image; install it in the image or run natively/WSL. Codex needs `OPENAI_API_KEY`, Grok needs `XAI_API_KEY`. See [GETTING-STARTED.md](GETTING-STARTED.md).

</details>

<details>
<summary><b>🐳 Docker details & env vars</b></summary>

<a id="docker"></a>

The image runs the factory with everything it needs (Blood-built `blood_factory`, git, python3, coreutils, Node 24, the `claude` CLI, the `agy` CLI and the supergateway bridge), so it works the same on Windows (Docker Desktop), macOS and Linux. It runs as the non-root user `node` (uid 1000).

| Path in container | Purpose |
|---|---|
| `/app` | `blood_factory`, `packs/default.toml`, `factory.toml` (working directory) |
| `/repos` | Your git repos, bind-mounted from the host. Use `/repos/<name>` as `repo_path` / `--repo`. |
| `/data` | SQLite ledger, `/data/factory.db` (named volume `factory-data`) |

The image sets `git config --system safe.directory '*'`, because bind-mounted repos (especially from Windows through Docker Desktop) are owned by a different user and git would otherwise refuse them with "dubious ownership". It also sets a default commit identity (`transfusion-factory <factory@localhost>`) for the factory's worktree commits.

### Windows / Docker Desktop quick start

```powershell
git clone https://github.com/apsolut/transfusion-factory.git
cd transfusion-factory
copy .env.example .env        # then edit .env (token, REPOS_DIR, agent keys)
docker build -t transfusion-factory .
```

### Mode A: stdio MCP (client starts the container)

```bash
docker run -i --rm -v <repos>:/repos -v factory-data:/data transfusion-factory mcp --db /data/factory.db --pack /app/packs/default.toml
```

Windows (Claude Code `.mcp.json` / Cursor `.cursor/mcp.json`), repos in `C:\code`:

```json
{
  "mcpServers": {
    "transfusion-factory": {
      "command": "docker",
      "args": [
        "run", "-i", "--rm",
        "-v", "C:\\code:/repos",
        "-v", "factory-data:/data",
        "--env-file", "C:\\code\\transfusion-factory\\.env",
        "transfusion-factory",
        "mcp", "--db", "/data/factory.db", "--pack", "/app/packs/default.toml"
      ]
    }
  }
}
```

Linux / macOS:

```json
{
  "mcpServers": {
    "transfusion-factory": {
      "command": "docker",
      "args": [
        "run", "-i", "--rm",
        "-v", "/home/you/code:/repos",
        "-v", "factory-data:/data",
        "--env-file", "/home/you/code/transfusion-factory/.env",
        "transfusion-factory",
        "mcp", "--db", "/data/factory.db", "--pack", "/app/packs/default.toml"
      ]
    }
  }
}
```

`--env-file` is only needed when the factory itself should call the agent CLIs (autonomous builds). Leave it out if the MCP client drives the gates itself. Each `docker run -i` is one stdio server process; do not run two stdio containers against the same ledger volume at the same time, use Mode B instead when several clients need access.

### Mode B: MCP over Streamable HTTP (bearer token, localhost only)

```powershell
copy .env.example .env
# set MCP_AUTH_TOKEN in .env, e.g. from:  openssl rand -hex 32   (or any random 32+ char string)
docker compose --profile http up -d --build
docker compose logs http
```

- Endpoint: `http://127.0.0.1:8765/transfusion-factory/mcp` (port from `MCP_HTTP_PORT`).
- Every request must send `Authorization: Bearer <MCP_AUTH_TOKEN>` (or `X-API-Key: <MCP_AUTH_TOKEN>`). Without it the server answers `401`.
- The container refuses to start if `MCP_AUTH_TOKEN` is unset or shorter than 16 characters.
- Health check (no token needed): `GET /healthz`.

Client config for HTTP (Claude Code):

```json
{
  "mcpServers": {
    "transfusion-factory": {
      "type": "http",
      "url": "http://127.0.0.1:8765/transfusion-factory/mcp",
      "headers": { "Authorization": "Bearer ${MCP_AUTH_TOKEN}" }
    }
  }
}
```

**How it works and concurrency.** HTTP is served by [supergateway](https://github.com/supercorp-ai/supergateway) 4.5.0 (MIT, actively maintained), a stdio-to-Streamable-HTTP bridge with built-in bearer/API-key auth. By default a bridge starts one stdio server per session. `docker/supergateway.json` sets stateful Streamable HTTP with `"processSharing": "all"` and `"maxProcesses": 1`, so **one long-lived `blood_factory mcp` process serves every HTTP session** and is the only writer of `/data/factory.db`. It handles requests one at a time, so concurrent clients are serialized safely. If that process exits, the gateway restarts it.

Stop it with `docker compose --profile http down`.

### Other commands in the container

```bash
docker run --rm -v C:\code:/repos -v factory-data:/data --env-file .env transfusion-factory run --repo /repos/my-app --story-id S-1 --request "..."
docker run --rm -v factory-data:/data transfusion-factory approve --db /data/factory.db --story-id S-1 --actor human
docker run --rm -v C:\code:/repos -v factory-data:/data transfusion-factory resume --repo /repos/my-app --story-id S-1 --db /data/factory.db
docker run --rm transfusion-factory demo /tmp/demo 2
docker run --rm transfusion-factory claude --version
```

The entrypoint passes `mcp`, `http`, `run`, `approve`, `unblock`, `resume` and `demo` to the factory; anything else runs as a shell command.

### Environment variables

| Variable | Used for |
|---|---|
| `MCP_AUTH_TOKEN` | Required for HTTP mode. Bearer token clients must send. Min 16 characters. |
| `MCP_HTTP_PORT` | Host port for HTTP mode (default `8765`), bound to `127.0.0.1`. |
| `REPOS_DIR` | Host folder mounted at `/repos` by compose (default `./repos`). |
| `ANTHROPIC_API_KEY` | Claude Code auth for discovery, reuse audit, architect and coder roles. |
| `CLAUDE_CODE_OAUTH_TOKEN` | Alternative Claude auth from `claude setup-token`. |
| `GEMINI_API_KEY` | Antigravity CLI (`agy`) auth for the reviewer role. |

`.env.example` also lists optional `OPENAI_API_KEY` and `XAI_API_KEY`, only needed if `factory.toml` uses OpenAI Codex or xAI Grok CLI as factory roles.

No secrets are baked into the image. Agent auth comes only from env vars (`.env`, which is gitignored) or from mounted config dirs (`~/.claude`, `~/.gemini`; commented out in `docker-compose.yml`).

**Reviewer CLI is configurable.** `agy` is installed with Google's official installer. To use another reviewer, edit `factory.toml` (`[roles.reviewer] cli = ...`) and mount it: `-v ./factory.toml:/app/factory.toml:ro`, or build without agy with `--build-arg INSTALL_AGY=0`.

### Security

- The coder role runs `claude --dangerously-skip-permissions` with full permissions inside the mounted repos. Only mount folders you are willing to let an agent modify.
- Keep HTTP mode on localhost (compose binds `127.0.0.1` only) or behind Cloudflare Access, always with the token. **Never expose it publicly.** The bridge speaks plain HTTP; any remote access must go through a TLS tunnel or proxy such as Cloudflare.
- Anyone holding `MCP_AUTH_TOKEN` can drive the factory, so treat it like a password.

</details>

<details>
<summary><b>🔨 Building from source</b></summary>

Requires Blood `0.0.26` (`~/.blood/bin/blood`), plus `git` and the agent CLIs for autonomous runs.

```bash
blood check
BLOOD_NO_VERDICT_CACHE=1 blood test
blood build
```

`blood build` produces the native `blood_factory` binary. The landing-page simulator is built separately with `web/build.sh`.

</details>

<details>
<summary><b>✅ Tests & verification</b></summary>

### Formal Verification (`pkg/verify`)

`BLOOD_NO_VERDICT_CACHE=1 blood test` runs **39 tests** (0 cached) including exhaustive finite-state model checking, liveness proofs, engine conformance, and fail-first mutation gates:

- **Build kernel (`src/state.blood`, `src/state_tests.blood`):** Exhaustive safety & liveness across `max_retries` 0–3, conformance replay of `engine_step`, and 3 planted mutation bugs (`skip_gate_check`, `unbounded_retry`, `terminal_lock_leak`) all caught.
- **SDLC lifecycle (`src/sdlc.blood`, `src/sdlc_tests.blood`):** Exhaustive safety, gate ordering, individual & combined failure bounds (`max_verify_failures` + `max_review_rejections`, `GateFail` in G0/G1/G2 -> `Blocked` -> `Unblock(Human)` -> `resume_stage`), liveness (`Eventually(Stopped)`), conformance replay of `sdlc_step`, and 4 planted mutation bugs (`SkipReuseAudit`, `AutoApproveInHumanMode`, `UnboundedReviewRounds`, `RefusalMutatesState`) all caught.

### End-to-End Trial Results

Tested against real git repositories in a separate local trials folder with real `claude` + `agy` agents:

| Trial | Repo / Stack | Outcome | Reuse Verdict | Attempts | Verify Fails | Review Rejects | Final Main Tests | Wall Time |
|---|---|---|---|---|---|---|---|---|
| `TRIAL-1-SLUGKIT` | `slugkit` (Node ESM) | `Done` (merged) | `extend` | 1 | 0 | 0 | 15/15 `node --test` | 189.7s |
| `TRIAL-2-MDTODO` | `mdtodo` (Python CLI) | `Done` (merged) | `extend` | 1 | 0 | 0 | 9/9 `unittest` | 104.0s |
| `TRIAL-3-BLOODSTATS` | `blood-stats` (Blood 0.0.26) | `Done` (merged) | `extend` | 1 | 0 | 0 | 5/5 `blood test` | 71.2s |
| `TRIAL-3B-BLOODSTATS` | `blood-stats` (Blood 0.0.26, hardened binary) | `Done` (merged) | `extend` | 1 | 0 | 0 | 7/7 uncached `blood test` | 66.4s |
| `TRIAL-4-AMBIGUOUS` | `slugkit` (ambiguous req) | `Blocked` at G0 | — | 0 | 3 | 0 | untouched | 40.0s |
| `TRIAL-3C-BLOODSTATS` | `blood-stats-r3` (fresh clone of `blood-stats`, round-2 fixes) | `Done` (merged `28f4118`) | `extend` | 1 | 0 | 0 | 11/11 uncached `blood test` | 68.4s |
| `TRIAL-5-BLOODSTATS` | `blood-stats-r5` (clone of `blood-stats-r3`, round-5 fixes), `run --plan-gate auto`, adds `count_negative` | `Done` (merged `a5474cb`) | `extend` | 1 | 0 | 0 | uncached `blood test` | 57.9s |
| `TRIAL-5B-RESUME` | `blood-stats-r5`, `run --plan-gate human` paused at PlanGate, `approve`, then CLI `resume`; adds `count_zero` | `resume` refused while `main` had `NOTES-wip.txt` and refused a repo switch; after cleanup `resume` with a relative `--repo` reached `Done` (merged `8a8a6be`) | `extend` | 1 | 0 | 0 | 20/20 uncached `blood test` | - |

Round-2 guard checks (`scripts/guard_smoke.sh`, plus `src/guard_tests.blood`): `approve --run-build` on an MCP-created story auto-detected `npm test` and merged; the same flow on a repo without tests ended `Blocked` with no passing `TEST_GATE`; PlanGate approval without a pinned `repo_path` was refused over MCP and CLI; `factory_build_start` refused a different `repo_path`; a merge into a `main` with an untracked `wip.txt` was refused and the file was preserved; an old trial DB was migrated.

Smoke scripts: `scripts/mcp_smoke.sh` (MCP tools) and `scripts/guard_smoke.sh` (guards).

</details>

<details>
<summary><b>🔍 Audit history (rounds 1–5)</b></summary>

Independent adversarial audits by the `claude` and `agy` CLIs, read-only. Reports are in [`audits/`](audits/).

| Round | claude | agy | Outcome |
|---|---|---|---|
| 1 | FAIL, 11 blocking findings | no verdict recorded (`round1-agy.md` is incomplete) | MCP callers could pose as the human, choose test/review commands; shell injection via story IDs; all fixed |
| 2 | FAIL, 5 blocking findings (R2-1 … R2-5) | PASS | empty test command passes, repo switch after approval, code hidden from the reviewer, rollback wiping uncommitted work, git timeouts skipping cleanup; all fixed |
| 3 | FAIL, 2 blocking findings | FAIL, 2 blocking findings | clean-main check counted the factory's own `.blood-factory.db` as dirt; a story could reach Done without its reviewed code merged; both fixed (reviewed tree pinned, empty diff rejected, main must advance before Done) |
| 4 | PASS | PASS | no blocking findings |
| 5 | PASS | PASS | no blocking findings; claude noted non-blocking ledger edge cases, fixed afterwards with tests |

The audit transcripts contain absolute paths from the original development machine; they are kept unchanged as the historical record.

</details>

<details>
<summary><b>⚠️ Known limitations / pre-alpha notes</b></summary>

> **Pre-alpha safety boundary:** Blood `0.0.26` is pre-alpha and its TLS/crypto are unaudited. `blood_factory` uses **zero Blood TLS or crypto** — all external model calls are delegated via `std.sys.Process` to authenticated local CLI tools (`claude`, `agy`) and local `git` / test runners.

- **Single-story sequential build loop in `run` mode:** `run_jobs` uses a rolling `std.sync.Channel` worker pool (concurrency = 2), while `blood_factory run` executes one story's single worktree end-to-end rather than decomposing G2 `tasks` into a parallel multi-worktree DAG.
- **Coder agent is not OS-sandboxed:** The coder role runs `claude --dangerously-skip-permissions -p` inside the git worktree; the worktree separates files, not OS/network privileges, and a coder can edit test files inside the worktree (mitigated by independent cross-model diff review).
- **Large diffs are rejected, not reviewed:** a review diff larger than 24 KB is rejected as incomplete (counted as a review rejection), so very large stories can exhaust the review limit and end `Blocked`. Binary and `-diff` files are shown to the reviewer as text (`--text`), so very large binary content can push a diff over the 24 KB limit and get it rejected. `--review-cmd` stand-in reviewers receive no diff at all (operator testing only).
- **Dirty-main refusal is retryable:** if `main` has uncommitted or untracked files (other than the factory's own ledger/worktree artifacts and untracked Python test leftovers), the build is refused and the story stays in `Build`. Retry with CLI `blood_factory resume` or MCP `factory_build_start`.
- **Concurrent edits during the merged gate:** if `main` changed while the merged test gate ran and a rollback is needed, the rollback is skipped and the story ends `Failed` with the merge still on `main`; the operator must inspect and clean up manually. Changes the test command itself makes to tracked files are indistinguishable from user edits and also skip the rollback. A user commit made during the gate that leaves the tree otherwise identical is detected through the HEAD check.
- **Reviewer working directory:** the reviewer CLI runs inside the worktree, so repo instruction files there (such as `AGENTS.md`) can influence it. Changes made after review are caught by the tree check.
- **Canonical paths:** `run` and `resume` canonicalize `--repo`/`--db`, and MCP `factory_story_create` stores a canonical `repo_path`; repo comparisons resolve symlinks, `.`/`..` and trailing slashes. Stories pinned before this change with a relative path are compared canonically too, but a relative path pinned from a different working directory still resolves against the current one. `approve`/`unblock` `--db` paths are not canonicalized (they are only opened).
- **Ledger move-aside window:** during a rollback the ledger files are briefly absent from the repo (held in `<git-dir>/blood-factory-ledger-backup`); if the factory process is killed in that window, the files must be moved back by hand. A rollback does not protect ledger files stored in a subdirectory of the repo. If the git dir is on another filesystem, the ledger is copied instead of hard-linked, and the inode is not preserved.
- **No per-story build lock:** starting `resume` (or `factory_build_start`) for a story whose build is still running removes that build's worktree.
- **Failed-merge rollback is not fingerprint-guarded:** a merge that fails is always aborted/reset, because a conflicted merge itself changes the working tree.
- **Monotonic clock timestamps:** Ledger `at_ms` timestamps come from Blood's monotonic `std.sys.Clock.now()` (system uptime, not wall-clock Unix epoch).
- **No automatic crash-resume:** A leftover worktree from an interrupted build is removed when the same story's build is started again (`factory_build_start` or CLI `resume`), but mid-attempt resume from SQLite is not implemented; `resume` restarts the build loop from a fresh worktree.
- **`blood lint` advisories:** `blood lint` reports advisory `unmarked_copy`, `needless_clone`, and `unwired_export` (for verify-only helpers) notices; zero compiler errors.

</details>

<details>
<summary><b>🗂️ Repo layout</b></summary>

```
README.md              this page
HOW.md                 visual guide: what it is, how a request flows, who decides
GETTING-STARTED.md     beginner setup: Windows, Docker, Claude Code, Codex, Agy, Grok
Dockerfile             image with blood_factory, git, Node, claude, agy, supergateway
docker-compose.yml     HTTP mode (profile "http")
.env.example           settings template (copy to .env; never commit .env)
docker/                entrypoint.sh, supergateway.json
factory.toml           agent roles (cli, args, timeout)
packs/default.toml     default methodology pack (policy + gate checklists)
src/                   Blood sources and *_tests.blood
scripts/               mcp_smoke.sh, guard_smoke.sh
audits/                independent claude / agy audit rounds 1–5
examples/mcp-clients/  ready-made MCP configs and role configs
docs/img/              images used by HOW.md and this README
web/                   landing page + Blood WASM gate simulator (web/build.sh); web/wrangler.jsonc deploys web/site to transfusion.apsolut.dev
```

</details>

---

<p align="center"><sub><b>Pre-alpha.</b> Blood 0.0.26 is pre-alpha; its ownership checker has known gaps and its cryptography/TLS are unaudited. Transfusion Factory uses no Blood TLS or crypto, but it is an experiment and a lab tool, not for mission-critical production backends.</sub></p>

<p align="center">
  <a href="https://transfusion.apsolut.dev/">Live demo</a> ·
  <a href="https://transfusion.apsolut.dev/getting-started.html">Beginner guide</a> ·
  <a href="HOW.md">HOW.md</a> ·
  <a href="GETTING-STARTED.md">GETTING-STARTED.md</a> ·
  <a href="examples/mcp-clients/">MCP client configs</a> ·
  <a href="https://blood-lang.org/">Blood</a> ·
  <a href="LICENSE">MIT License</a>
</p>
