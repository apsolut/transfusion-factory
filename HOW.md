# How Transfusion Factory works

![Transfusion Factory: a request flows through gated stations to verified, merged code](docs/img/hero-factory-line.png)

**Transfusion Factory is a small assembly line for software changes.** You hand it a feature request. AI agents work out what the request means, check whether the code already exists, design the change, write it and review it. A single program written in [Blood](https://blood-lang.org/) stands at every station and decides whether the work may move on. At the end, tested and reviewed code is merged into `main`, or the story stops with a clear reason why.

It is one binary of about 6,800 lines of Blood. It keeps its records in a SQLite file (the *ledger*). It talks to AI models only by calling the `claude` and `agy` command-line tools that are already installed on your machine.

> ⚠️ **Experiment, not production.** Blood is pre-alpha. Transfusion Factory is a lab project for trying out gated, agent-driven development. Don't rely on it for critical systems.
>
> 🚀 **Ready to install and connect your AI tool?** Follow the step-by-step beginner guide in **[GETTING-STARTED.md](GETTING-STARTED.md)** (Windows, Docker, Claude Code, Codex, Agy, and Grok).

---

## 1. The big picture

A request goes in on the left. Code comes out on the right only if every gate says yes.

```mermaid
flowchart LR
    R(["📝 Feature request"]) --> G0["G0<br/>Discovery<br/><i>what exactly?</i>"]
    G0 --> G1["G1<br/>Reuse Audit<br/><i>already exists?</i>"]
    G1 --> G2["G2<br/>Architecture<br/><i>how to build it?</i>"]
    G2 --> PG{"Plan Gate<br/>auto or human"}
    PG --> B["Build<br/>code · test · review"]
    B --> M(["✅ Verified code<br/>merged into main"])

    classDef gate fill:#1e293b,stroke:#38bdf8,color:#f1f5f9
    classDef good fill:#0f2e24,stroke:#34d399,color:#d1fae5
    classDef plan fill:#2a1f33,stroke:#e879f9,color:#f5d0fe
    class G0,G1,G2,B gate
    class PG plan
    class M good
```

A story can leave this line early. Three refused answers at G0, G1 or G2, or too many failed tests and review rejections in Build, send it to **Blocked**, where it waits for a human. A failed merge or failed tests on `main` send it to **Failed**. Section 4 shows how that works.

Two ideas make it different from "just ask an AI to code":

- **Agents propose, the factory disposes.** An agent can write anything. The factory checks the answer against fixed rules before the story moves on.
- **Tests are run, not claimed.** The factory runs the real test command itself and records the exit code. An agent saying "tests pass" counts for nothing.

---

## 2. The journey of one request

### The story lifecycle

Each story moves through named stages. The factory refuses any move that skips a stage or goes backwards.

```mermaid
stateDiagram-v2
    [*] --> Intake
    Intake --> Discovery: story created
    Discovery --> ReuseAudit: G0 passes
    ReuseAudit --> Architecture: G1 passes
    Architecture --> PlanGate: G2 passes
    PlanGate --> Build: plan approved
    Build --> Done: merged and merged tests pass

    Discovery --> Blocked: 3 refusals
    ReuseAudit --> Blocked: 3 refusals
    Architecture --> Blocked: 3 refusals
    Build --> Blocked: failure limit reached
    Blocked --> Discovery: human unblocks (back to where it stopped)
    Blocked --> Build: human unblocks (if it stopped in Build)

    Build --> Failed: merge or merged test gate fails
    Done --> [*]
    Failed --> [*]

    note right of PlanGate
        human mode: waits for you
        auto mode: the factory approves
    end note
```

The state machine also has a **Removed** stage for stories taken out of the pipeline. `Done`, `Failed` and `Removed` are final.

Both state machines (this lifecycle and the build loop below) are checked with Blood's built-in model checker, `verify.spec`. The tests explore every reachable state and confirm rules such as "gates can't be skipped", "an agent can't approve a human plan gate" and "failures can't loop forever". They also plant deliberate bugs and check that the checker catches them.

### Inside Build

Once the plan is approved, the build happens in its own copy of the repo, a **git worktree** on a branch called `factory/<story-id>`. Your `main` checkout is not touched until the very end.

```mermaid
flowchart TD
    Q["Queued"] --> W["Worktree<br/>git worktree on factory/story-id"]
    W --> C["Coding<br/>claude edits files in the worktree"]
    C --> T{"Test gate<br/>factory runs the real test command"}
    T -- "fails" --> FB["Send the failure output<br/>back to the coder"]
    T -- "passes" --> RV{"Adversarial review<br/>agy reads the full diff + test output"}
    RV -- "rejects" --> FB
    FB --> LIM{"Failure limit<br/>reached?"}
    LIM -- "no" --> C
    LIM -- "yes" --> BL["⛔ Blocked"]
    RV -- "approves" --> PIN{"Committed tree =<br/>reviewed tree?"}
    PIN -- "no" --> FL["❌ Failed"]
    PIN -- "yes" --> CL{"main clean?"}
    CL -- "no" --> STAY["Stays in Build<br/>clean main, then resume"]
    CL -- "yes" --> MG["Merge into main"]
    MG --> MT{"Merged test gate<br/>tests run again on main"}
    MT -- "passes and main advanced" --> D(["✅ Done"])
    MT -- "fails" --> RB["Roll main back<br/>ledger preserved"]
    RB --> FL

    classDef good fill:#0f2e24,stroke:#34d399,color:#d1fae5
    classDef bad fill:#3b1220,stroke:#fb7185,color:#ffe4e6
    classDef check fill:#1e293b,stroke:#38bdf8,color:#f1f5f9
    class D good
    class BL,FL bad
    class T,RV,PIN,CL,MT,LIM check
```

Why the extra checks at the end?

- **Reviewed tree = committed tree.** The factory fingerprints the files when the reviewer sees them. If anything changes after that, it won't commit.
- **Clean `main`.** If you have uncommitted work on `main`, the merge is refused instead of risking your edits. Leftovers like `__pycache__` don't count.
- **Merged test gate.** Tests run once more on `main` after the merge, because code that passed in isolation can still break once combined.
- **`main` must move.** A merge that adds nothing can't end as `Done`.

---

## 3. Who decides what

Think of a kitchen. The cooks (AI agents) prepare each dish. The health inspector (the Blood binary) checks it before it leaves the pass. The cooks can be swapped for other cooks. The inspector's rules stay the same.

| Who | Job | Can it decide to move on? |
|---|---|---|
| **Discovery agent** (`claude`) | Turns the request into testable acceptance criteria and lists open questions | No, it proposes |
| **Reuse audit agent** (`claude`) | Looks for existing code: reuse it, extend it, or build new | No, it proposes |
| **Architect agent** (`claude`) | Picks a design, compares at least one alternative, lists tasks | No, it proposes |
| **Coder agent** (`claude`) | Writes the code and tests in the worktree | No |
| **Reviewer agent** (`agy`, a different model) | Tries to find problems in the diff | It can reject; its approval is still checked |
| **You (human)** | Approve the plan in human mode, unblock a Blocked story | Yes |
| **The factory (Blood)** | Checks every answer, runs tests, pins repos and trees, merges or rolls back | Yes, it is the enforcer |

The agents are set in `factory.toml`. Each role names a CLI, its arguments and a timeout, so you can point a role at another model or tool.

Here is one story told as a conversation:

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant F as Factory (Blood)
    participant C as claude (planner + coder)
    participant A as agy (reviewer)
    participant G as git repo

    You->>F: run --repo ... --request "Add --json flag"
    F->>C: Discovery: what exactly is wanted?
    C-->>F: acceptance criteria, questions, checklist
    F->>F: G0 check: criteria present, no blocking questions
    F->>C: Reuse audit: does this exist already?
    C-->>F: verdict extend + file paths
    F->>F: G1 check: paths really exist on disk
    F->>C: Architecture: how should it be built?
    C-->>F: chosen design, alternatives, tasks
    F->>F: G2 check, then Plan Gate
    F->>G: create worktree on factory/story-id
    F->>C: code it (with the approved plan)
    C-->>G: edits in the worktree
    F->>G: run the real test command
    F->>A: review this diff and test output
    A-->>F: approve or reject
    F->>G: commit, merge into main, test again
    F-->>You: summary: Done, Blocked or Failed
```

---

## 4. What happens when things go wrong

The factory is built to stop rather than guess.

```mermaid
flowchart TD
    S["An agent submits an answer<br/>for G0, G1 or G2"] --> OK{"Passes the<br/>gate rules?"}
    OK -- "yes" --> N(["Next stage"])
    OK -- "no" --> RF["Refusal<br/>reason + next allowed step"]
    RF --> CNT{"3rd refusal<br/>at this gate?"}
    CNT -- "no" --> AG["Agent tries again<br/>with the refusal as feedback"]
    AG --> S
    CNT -- "yes" --> BL["⛔ Blocked"]
    BL --> HU{"Human reviews<br/>and unblocks?"}
    HU -- "yes: unblock" --> RS(["Back to the stage<br/>where it stopped"])
    HU -- "not yet" --> BL

    classDef good fill:#0f2e24,stroke:#34d399,color:#d1fae5
    classDef bad fill:#3b1220,stroke:#fb7185,color:#ffe4e6
    class N,RS good
    class BL bad
```

**A real example.** One trial asked: *"Make the library enterprise-ready with the right auth, caching, billing tiers, and compliance features our stakeholders want."* Discovery kept listing open questions, the factory refused three times, and the story ended **Blocked** at G0 after 40 seconds. Nothing was built.

Other safety nets:

| Situation | What the factory does |
|---|---|
| Tests fail or the reviewer rejects | The coder gets the failure output or review notes and tries again, until the limit, then **Blocked** |
| An MCP client claims to be "human" | Refused, unless the server was started with `--allow-mcp-human` |
| A build is pointed at a different repo after approval | Refused: the repo is pinned before the Plan Gate |
| No test command can be found | Refused: an empty test command never counts as a pass |
| `main` has uncommitted work | Build or merge refused; the story stays in **Build** and can be retried with `resume` |
| The merged tests fail | `main` is rolled back to where it was, the ledger is kept, story is **Failed** |
| Someone edits `main` while the merged tests run | No rollback, so their edits survive; the story ends **Failed** for you to inspect |

---

## 5. The ledger: a paper trail for every story

Every step is written to a SQLite file. By default `run` uses `<repo>/.blood-factory.db`.

```mermaid
flowchart LR
    ST[("stories<br/>stage, gate flags,<br/>failure counters")]
    GR[("gate_results<br/>each gate verdict<br/>self_reported or computed")]
    RF[("refusals<br/>reason + next allowed step")]
    TR[("transitions<br/>build loop phase changes")]
    OU[("outputs<br/>test and agent output")]
    DE[("decisions<br/>D-n log with fallback")]
    PK[("story_packs<br/>the pack pinned to the story")]
    ME[("story_meta<br/>pinned repo, test command, branch")]

    ST --- GR
    ST --- RF
    ST --- TR
    ST --- OU
    ST --- PK
    ST --- ME
    DE -. "superseding a decision<br/>flags affected stories" .-> ST
```

- **Append-only decisions.** `factory_decision_add` records a choice and a safe fallback as `D-1`, `D-2` and so on. A newer decision can supersede an older one, and the stories tied to the old one get flagged.
- **Honest labels.** Answers submitted by agents or MCP clients are stored as `self_reported`. Only test runs the factory executed itself are stored as `computed`.
- **Pinned packs.** Each story remembers the methodology pack it started with (`packs/default.toml` by default), which holds the checklists, the failure limits and the plan-gate mode.

You can read a story's trail with the MCP tools `factory_story_status` and `factory_run_status`.

---

## 6. How you use it

![Three doors into the factory: MCP client, autonomous run, and Docker](docs/img/three-doors.png)

First build the binary (needs Blood 0.0.26, plus `git`, `claude` and `agy` for real agent runs):

```bash
git clone https://github.com/apsolut/transfusion-factory.git
cd transfusion-factory
blood build        # produces ./blood_factory
```

### Door 1: an MCP client drives it step by step

Add this to your MCP config (Claude Code or Cursor), with your own paths:

```json
{
  "mcpServers": {
    "transfusion-factory": {
      "command": "/path/to/transfusion-factory/blood_factory",
      "args": ["mcp", "--db", "/path/to/factory.db", "--pack", "/path/to/transfusion-factory/packs/default.toml"]
    }
  }
}
```

The client then gets **12 tools**:

| Step | Tools |
|---|---|
| Start | `factory_story_create`, `factory_pack_get` |
| Gates | `factory_discovery_submit`, `factory_reuse_audit_submit`, `factory_architecture_submit`, `factory_plan_approve` |
| Build | `factory_build_start`, `factory_review_submit` |
| Records | `factory_story_status`, `factory_run_status`, `factory_decision_add` |
| Recovery | `factory_story_unblock` |

The client acts as an agent, so it can't approve a human plan gate or unblock a story by calling itself "human". You do that from the terminal:

```bash
./blood_factory approve --db /path/to/factory.db --story-id STORY-1 --actor human --run-build
./blood_factory unblock --db /path/to/factory.db --story-id STORY-1 --actor human
```

### Door 2: one autonomous command

```bash
./blood_factory run \
  --repo /path/to/git/repo \
  --request "Add a --json flag to the CLI, with unit tests" \
  --story-id STORY-1 \
  --plan-gate auto
```

- Leave out `--plan-gate` and the pack decides. The default pack uses `human`, so the run pauses at the Plan Gate until you `approve`.
- Leave out `--test-cmd` and the factory detects `blood test`, `npm test` or Python `unittest`.
- Leave out `--db` and the ledger goes to `<repo>/.blood-factory.db`.

If a story is left in **Build**, for example because `main` was dirty, clean up and continue it:

```bash
./blood_factory resume --repo /path/to/git/repo --story-id STORY-1
```

There is also `./blood_factory demo`, a quick local demo of the parallel worker pool and worktree build kernel.

### Door 3: Docker

One image carries the factory and its tools, so it runs the same way on Windows (Docker Desktop), macOS and Linux. See the [Docker section in README.md](README.md#docker) for the exact commands:

```mermaid
flowchart LR
    W["🪟 Windows<br/>Docker Desktop"] --> I["Transfusion Factory image"]
    M["🍎 macOS"] --> I
    L["🐧 Linux"] --> I
    I --> S["stdio MCP<br/>client starts the container"]
    I --> H["HTTP MCP<br/>with a bearer token,<br/>localhost only"]
    S --> K["Same gates, same ledger"]
    H --> K

```

Commands are in the [README Docker section](README.md#docker). Because the coder agent works with full permissions inside the repo, any network endpoint must stay token-protected and off the public internet.

---

## 7. Proof it works

Real git repos, real `claude` and `agy` agents:

| Trial | Project | Result | Tests on `main` |
|---|---|---|---|
| TRIAL-1 | slugkit (Node) | ✅ Done, merged | 15/15 |
| TRIAL-2 | mdtodo (Python) | ✅ Done, merged | 9/9 |
| TRIAL-3 | blood-stats (Blood) | ✅ Done, merged | 5/5 |
| TRIAL-3B | blood-stats, hardened build | ✅ Done, merged | 7/7 |
| TRIAL-3C | blood-stats, fresh clone | ✅ Done, merged | 11/11 |
| TRIAL-4 | "enterprise-ready" vague request | ⛔ Blocked at G0 after 3 refusals, nothing built | untouched |
| TRIAL-5 | blood-stats, after the limit fixes | ✅ Done, merged | passed |
| TRIAL-5B | blood-stats, paused at human Plan Gate, then `resume` | ✅ `resume` refused a dirty `main` and a repo switch, then Done | 20/20 |

**Independent audits.** The `claude` and `agy` CLIs each reviewed the code and trial records, read-only, over five rounds:

```mermaid
flowchart LR
    R1["Round 1<br/>claude: 11 blocking issues"] --> R2["Round 2<br/>agy pass<br/>claude: 5 issues"]
    R2 --> R3["Round 3<br/>both: 2 new issues"]
    R3 --> R4["Round 4<br/>✅ claude pass<br/>✅ agy pass"]
    R4 --> R5["Round 5<br/>✅ claude pass<br/>✅ agy pass"]

    classDef bad fill:#3b1220,stroke:#fb7185,color:#ffe4e6
    classDef good fill:#0f2e24,stroke:#34d399,color:#d1fae5
    class R1,R2,R3 bad
    class R4,R5 good
```

Every blocking issue was fixed before the next round. Three small rollback edge cases from round 5's non-blocking notes were fixed after that round and have not had their own audit yet. The audit reports are in [`audits/`](audits/).

**Checks:** `blood check` ok · `blood test` 39/39 · MCP smoke test covers all 12 tools · guard smoke test passes.

---

## 8. Glossary of the gates

| Gate | In one line |
|---|---|
| **Intake** | The story exists but nothing has happened yet. |
| **G0 Discovery** | What exactly is wanted? Needs acceptance criteria, no open blocking questions, and the required checklist answers. |
| **G1 Reuse Audit** | Does it already exist? A verdict of `reuse`, `extend` or `build_new`, backed by real file paths or a justification. |
| **G2 Architecture** | How will it be built? A chosen design, at least one alternative, and a task list. |
| **Plan Gate** | Go or no-go before code is written. In `human` mode only you can approve; in `auto` mode the factory does. |
| **Build** | Code in a worktree, real tests, review by a different model, merge, tests again on `main`. |
| **Done** | The reviewed code is merged into `main` and the merged tests passed. |
| **Blocked** | Too many refusals or failures. Only a human can unblock it. |
| **Failed** | The build, merge or merged tests broke in a way that retrying won't fix by itself. |
| **Removed** | The story was taken out of the pipeline. |

---

Ready to set it up on your PC? Start with **[GETTING-STARTED.md](GETTING-STARTED.md)** and the ready-made configs in [`examples/mcp-clients/`](examples/mcp-clients/). For flags, guards and known limitations in full, see the [README](README.md).
