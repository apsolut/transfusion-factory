// Thin browser host for Transfusion Factory's Blood WASM gate simulator.
// All gate validation, refusal reasons, strike counters, blocking, and ledger state
// are executed inside transfusion_sim.wasm (compiled from the real src/sdlc.blood).

const PRESETS = {
  clear: {
    id: "STORY-CLEAR",
    request: "Add a --json flag to the CLI, with unit tests",
    planMode: 0, // human
    g0: {
      ac: "CLI accepts --json and prints valid JSON to stdout\nExit code 0 on valid input, non-zero on invalid flags",
      bq: "",
      cl_ac: "Unit tests parse stdout with JSON parser and assert exit code",
      cl_scope: "No YAML or XML formats; human-readable default output unchanged",
      cl_edge: "Empty input prints [] and exits 0",
    },
    g1: {
      verdict: 1, // extend
      paths: "src/cli.blood\nsrc/format.blood",
      just: "",
      cl_searched: "Searched src/ via git ls-files; found existing flag parser",
      cl_backed: "src/cli.blood already parses flags and dispatches formatters",
    },
    g2: {
      chosen: "Extend src/cli.blood flag parser with --json and add JSON formatter",
      alts: "Separate json-export subcommand (rejected: duplicates flag parsing)",
      tasks: "Parse --json flag in src/cli.blood\nAdd JSON formatter in src/format.blood\nAdd unit tests for valid and empty inputs",
      cl_alts: "Compared --json flag vs separate subcommand",
      cl_tests: "cli_json_flag_tests covering happy path and empty input",
      cl_rollback: "Flag is opt-in; removing flag restores prior behavior cleanly",
    },
  },
  vague: {
    id: "STORY-VAGUE",
    request: "Make it enterprise-ready",
    planMode: 0,
    g0: {
      ac: "System feels enterprise-ready",
      bq: "Which compliance standard (SOC2, ISO 27001, GDPR)?\nDo we need SSO, RBAC, or audit exports?",
      cl_ac: "",
      cl_scope: "",
      cl_edge: "",
    },
    g1: {
      verdict: 2,
      paths: "",
      just: "No existing audit log export module in repository",
      cl_searched: "Searched src/ via git ls-files",
      cl_backed: "Verified no audit export module exists",
    },
    g2: {
      chosen: "Add scoped CSV audit-log export command",
      alts: "Full SIEM streaming daemon (rejected: out of scope)",
      tasks: "Define CSV schema\nImplement export query\nAdd unit tests",
      cl_alts: "Compared CSV export vs streaming daemon",
      cl_tests: "audit_csv_export_tests",
      cl_rollback: "Isolated subcommand; safe to disable",
    },
  },
  duplicate: {
    id: "STORY-DUP",
    request: "Add a second URL slugify helper for markdown titles",
    planMode: 1, // auto
    g0: {
      ac: "Markdown titles convert to lowercase ASCII hyphenated slugs\nDuplicate hyphens collapse to one",
      bq: "",
      cl_ac: "Unit tests verify ASCII folding and hyphen collapse",
      cl_scope: "No URL routing changes",
      cl_edge: "Empty string returns empty string",
    },
    g1: {
      verdict: 0, // reuse
      paths: "src/slug.js\ntest/slug.test.js",
      just: "",
      cl_searched: "Searched src/ with git ls-files; found src/slug.js",
      cl_backed: "src/slug.js already implements lowercase ASCII slugification and collapsing",
    },
    g2: {
      chosen: "Reuse src/slug.js directly and export it for markdown title callers",
      alts: "Write a new markdown-specific slugify function (rejected: duplicates logic)",
      tasks: "Re-export slugify from src/slug.js\nAdd markdown title test cases in test/slug.test.js",
      cl_alts: "Compared reusing src/slug.js vs writing a duplicate helper",
      cl_tests: "test/slug.test.js with markdown heading fixtures",
      cl_rollback: "Single export line; zero behavior change for existing callers",
    },
  },
};

const enc = new TextEncoder();
const dec = new TextDecoder();

class BloodWasmSim {
  constructor(exports) {
    this.ex = exports;
    this.handle = 0n;
  }

  allocStr(str) {
    const bytes = enc.encode(str || "");
    if (bytes.length === 0) return [0, 0];
    const ptr = this.ex.blood_alloc(bytes.length, 1) >>> 0;
    if (!ptr) throw new Error("WASM blood_alloc failed");
    new Uint8Array(this.ex.memory.buffer, ptr, bytes.length).set(bytes);
    return [ptr, bytes.length];
  }

  freeSlice(ptr, len) {
    if (ptr && len) this.ex.blood_free(ptr, len);
  }

  withStrings(strs, fn) {
    const pairs = strs.map((s) => this.allocStr(s));
    try {
      return fn(pairs.flat());
    } finally {
      for (const [p, l] of pairs) this.freeSlice(p, l);
    }
  }

  create(planMode, storyId, request) {
    if (this.handle) {
      this.ex.sim_destroy(this.handle);
      this.handle = 0n;
    }
    this.handle = this.withStrings([storyId, request], (args) =>
      this.ex.sim_create(planMode, ...args)
    );
    return this.snapshot();
  }

  setPlanMode(mode) {
    this.ex.sim_set_plan_mode(this.handle, mode);
    return this.snapshot();
  }

  submitDiscovery(ac, bq, clAc, clScope, clEdge) {
    this.withStrings([ac, bq, clAc, clScope, clEdge], (args) =>
      this.ex.sim_submit_discovery(this.handle, ...args)
    );
    return this.snapshot();
  }

  submitReuse(verdict, paths, just, clSearched, clBacked) {
    this.withStrings([paths, just, clSearched, clBacked], (args) =>
      this.ex.sim_submit_reuse(this.handle, verdict, ...args)
    );
    return this.snapshot();
  }

  submitArchitecture(chosen, alts, tasks, clAlts, clTests, clRollback) {
    this.withStrings([chosen, alts, tasks, clAlts, clTests, clRollback], (args) =>
      this.ex.sim_submit_architecture(this.handle, ...args)
    );
    return this.snapshot();
  }

  approvePlan(actor) {
    this.ex.sim_approve_plan(this.handle, actor);
    return this.snapshot();
  }

  trySkip(target) {
    this.ex.sim_try_skip(this.handle, target);
    return this.snapshot();
  }

  buildEvent(kind) {
    this.ex.sim_build_event(this.handle, kind);
    return this.snapshot();
  }

  unblock(actor) {
    this.ex.sim_unblock(this.handle, actor);
    return this.snapshot();
  }

  snapshot() {
    const len = this.ex.sim_snapshot_len(this.handle) >>> 0;
    const ptr = this.ex.blood_alloc(Math.max(len, 1), 1) >>> 0;
    try {
      const written = this.ex.sim_read_snapshot(this.handle, ptr, len) >>> 0;
      const text = dec.decode(new Uint8Array(this.ex.memory.buffer, ptr, written));
      return JSON.parse(text);
    } finally {
      this.ex.blood_free(ptr, Math.max(len, 1));
    }
  }
}

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function boot() {
  const statusPill = document.getElementById("wasm-status");
  const requestInput = document.getElementById("sim-request");
  const stagePanel = document.getElementById("sim-stage-panel");
  const outcomeBox = document.getElementById("sim-outcome");
  const ledgerList = document.getElementById("sim-ledger");
  const ledgerCount = document.getElementById("sim-ledger-count");
  const strikeMeter = document.getElementById("sim-strikes");
  const statusBadge = document.getElementById("sim-stage-badge");
  const modeHumanBtn = document.getElementById("mode-human");
  const modeAutoBtn = document.getElementById("mode-auto");
  const resetBtn = document.getElementById("sim-reset");
  const presetBtns = Array.from(document.querySelectorAll("[data-preset]"));

  let sim = null;
  let currentPresetKey = "clear";
  let snap = null;

  try {
    const resp = await fetch("./transfusion_sim.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading transfusion_sim.wasm`);
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    if (instance.exports.__wasm_call_ctors) instance.exports.__wasm_call_ctors();
    sim = new BloodWasmSim(instance.exports);
    statusPill.classList.remove("loading");
    statusPill.innerHTML = `<span class="wasm-dot"></span>WASM ready · src/sdlc.blood (${(bytes.byteLength / 1024).toFixed(1)} KB raw)`;
  } catch (err) {
    statusPill.classList.remove("loading");
    statusPill.innerHTML = `<span class="wasm-dot" style="background:var(--red)"></span>WASM load failed: ${esc(err.message)}`;
    console.error("Failed to load Blood WASM simulator:", err);
    return;
  }

  function loadPreset(key, customRequest) {
    currentPresetKey = key;
    const p = PRESETS[key] || PRESETS.clear;
    const reqText = customRequest !== undefined ? customRequest : p.request;
    requestInput.value = reqText;
    for (const b of presetBtns) {
      b.classList.toggle("active", b.dataset.preset === key);
    }
    snap = sim.create(p.planMode, p.id, reqText);
    render();
  }

  function renderPipeline() {
    const nodes = document.querySelectorAll(".stage-node");
    const order = ["Discovery", "ReuseAudit", "Architecture", "PlanGate", "Build", "Done"];
    const passed = {
      Discovery: snap.g0_passed,
      ReuseAudit: snap.g1_passed,
      Architecture: snap.g2_passed,
      PlanGate: snap.plan_approved,
      Build: snap.build_done,
      Done: snap.stage === "Done",
    };
    for (const el of nodes) {
      const st = el.dataset.stage;
      el.classList.toggle("active", snap.stage === st);
      el.classList.toggle("passed", Boolean(passed[st]) && snap.stage !== st);
      if (snap.stage === "Blocked" && snap.resume_stage === st) {
        el.setAttribute("title", "Blocked here — human unblock resumes this stage");
      } else {
        el.removeAttribute("title");
      }
    }

    // Strike meter
    const isBuild = snap.stage === "Build" || (snap.stage === "Blocked" && snap.resume_stage === "Build");
    const used = isBuild ? snap.verify_failures + snap.review_rejections : snap.verify_failures;
    const limit = snap.max_verify_failures;
    let pips = "";
    for (let i = 0; i < limit; i++) {
      pips += `<span class="strike-pip ${i < used ? "hit" : ""}"></span>`;
    }
    strikeMeter.innerHTML = `<span>Strikes (${used}/${limit})</span>${pips}`;

    statusBadge.className = "status-pill";
    if (snap.stage === "Blocked") statusBadge.classList.add("blocked");
    else if (snap.stage === "Done") statusBadge.classList.add("done");
    else if (snap.stage === "Failed") statusBadge.classList.add("failed");
    statusBadge.textContent = snap.stage === "Blocked"
      ? `Blocked (resume → ${snap.resume_stage})`
      : `Stage: ${snap.stage}`;

    modeHumanBtn.classList.toggle("active", snap.plan_mode === "human");
    modeAutoBtn.classList.toggle("active", snap.plan_mode === "auto");
    const modeLocked = snap.plan_approved || snap.stage === "Done" || snap.stage === "Failed";
    modeHumanBtn.disabled = modeLocked;
    modeAutoBtn.disabled = modeLocked;
  }

  function renderStageControls() {
    const p = PRESETS[currentPresetKey] || PRESETS.clear;
    const st = snap.stage;

    if (st === "Discovery") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>G0 · Discovery <span class="tag">claude · read-only</span></h3>
          <button type="button" class="btn btn-sm" id="btn-skip-arch">Try skipping to G2 →</button>
        </div>
        <div class="field">
          <label for="g0-ac">Acceptance criteria (one per line, ≥ 1 required)</label>
          <textarea id="g0-ac">${esc(p.g0.ac)}</textarea>
        </div>
        <div class="field">
          <label for="g0-bq">Open blocking questions (must be empty to pass G0)</label>
          <textarea id="g0-bq" placeholder="Leave empty when resolved">${esc(p.g0.bq)}</textarea>
        </div>
        <div class="checklist-box">
          <div class="checklist-box-title">Pack checklist · default-sdlc@1.0.0</div>
          <div class="field">
            <label for="g0-cl-ac">ac_testable (required)</label>
            <input type="text" id="g0-cl-ac" value="${esc(p.g0.cl_ac)}" />
          </div>
          <div class="field" style="margin-bottom:0">
            <label for="g0-cl-scope">scope_boundaries (required)</label>
            <input type="text" id="g0-cl-scope" value="${esc(p.g0.cl_scope)}" />
          </div>
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary" id="btn-g0-submit">Submit G0 Discovery</button>
          <button type="button" class="btn btn-warn" id="btn-g0-bad">Submit incomplete (trigger strike)</button>
        </div>
      `;
      document.getElementById("btn-g0-submit").addEventListener("click", () => {
        snap = sim.submitDiscovery(
          document.getElementById("g0-ac").value,
          document.getElementById("g0-bq").value,
          document.getElementById("g0-cl-ac").value,
          document.getElementById("g0-cl-scope").value,
          p.g0.cl_edge
        );
        render();
      });
      document.getElementById("btn-g0-bad").addEventListener("click", () => {
        snap = sim.submitDiscovery("", "Scope still undefined?", "", "", "");
        render();
      });
      document.getElementById("btn-skip-arch").addEventListener("click", () => {
        snap = sim.trySkip(1);
        render();
      });
    } else if (st === "ReuseAudit") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>G1 · Reuse Audit <span class="tag">claude · read-only</span></h3>
          <button type="button" class="btn btn-sm" id="btn-skip-build">Try skipping to Done →</button>
        </div>
        <div class="field">
          <label for="g1-verdict">Verdict</label>
          <select id="g1-verdict">
            <option value="0" ${p.g1.verdict === 0 ? "selected" : ""}>reuse (requires evidence file paths)</option>
            <option value="1" ${p.g1.verdict === 1 ? "selected" : ""}>extend (requires evidence file paths)</option>
            <option value="2" ${p.g1.verdict === 2 ? "selected" : ""}>build_new (requires justification)</option>
          </select>
        </div>
        <div class="field">
          <label for="g1-paths">Evidence file paths (required for reuse / extend)</label>
          <textarea id="g1-paths">${esc(p.g1.paths)}</textarea>
        </div>
        <div class="field">
          <label for="g1-just">Justification (required for build_new)</label>
          <input type="text" id="g1-just" value="${esc(p.g1.just)}" placeholder="Why no existing module fits" />
        </div>
        <div class="checklist-box">
          <div class="checklist-box-title">Pack checklist · reuse_audit</div>
          <div class="field">
            <label for="g1-cl-searched">repo_searched (required)</label>
            <input type="text" id="g1-cl-searched" value="${esc(p.g1.cl_searched)}" />
          </div>
          <div class="field" style="margin-bottom:0">
            <label for="g1-cl-backed">verdict_backed (required)</label>
            <input type="text" id="g1-cl-backed" value="${esc(p.g1.cl_backed)}" />
          </div>
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary" id="btn-g1-submit">Submit G1 Reuse Audit</button>
          <button type="button" class="btn btn-warn" id="btn-g1-bad">Submit without paths (strike)</button>
        </div>
      `;
      document.getElementById("btn-g1-submit").addEventListener("click", () => {
        snap = sim.submitReuse(
          Number(document.getElementById("g1-verdict").value),
          document.getElementById("g1-paths").value,
          document.getElementById("g1-just").value,
          document.getElementById("g1-cl-searched").value,
          document.getElementById("g1-cl-backed").value
        );
        render();
      });
      document.getElementById("btn-g1-bad").addEventListener("click", () => {
        snap = sim.submitReuse(0, "", "", "", "");
        render();
      });
      document.getElementById("btn-skip-build").addEventListener("click", () => {
        snap = sim.trySkip(3);
        render();
      });
    } else if (st === "Architecture") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>G2 · Architecture <span class="tag">claude · ADR</span></h3>
          <button type="button" class="btn btn-sm" id="btn-skip-plan">Try skipping to PlanGate →</button>
        </div>
        <div class="field">
          <label for="g2-chosen">Chosen option</label>
          <input type="text" id="g2-chosen" value="${esc(p.g2.chosen)}" />
        </div>
        <div class="field">
          <label for="g2-alts">Considered alternatives (≥ 1 required)</label>
          <textarea id="g2-alts">${esc(p.g2.alts)}</textarea>
        </div>
        <div class="field">
          <label for="g2-tasks">Concrete tasks (≥ 1 required)</label>
          <textarea id="g2-tasks">${esc(p.g2.tasks)}</textarea>
        </div>
        <div class="checklist-box">
          <div class="checklist-box-title">Pack checklist · architecture</div>
          <div class="field">
            <label for="g2-cl-alts">alternatives_compared (required)</label>
            <input type="text" id="g2-cl-alts" value="${esc(p.g2.cl_alts)}" />
          </div>
          <div class="field">
            <label for="g2-cl-tests">tests_named (required)</label>
            <input type="text" id="g2-cl-tests" value="${esc(p.g2.cl_tests)}" />
          </div>
          <div class="field" style="margin-bottom:0">
            <label for="g2-cl-rb">rollback_considered (required)</label>
            <input type="text" id="g2-cl-rb" value="${esc(p.g2.cl_rollback)}" />
          </div>
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary" id="btn-g2-submit">Submit G2 Architecture</button>
          <button type="button" class="btn btn-warn" id="btn-g2-bad">Submit without alternatives (strike)</button>
        </div>
      `;
      document.getElementById("btn-g2-submit").addEventListener("click", () => {
        snap = sim.submitArchitecture(
          document.getElementById("g2-chosen").value,
          document.getElementById("g2-alts").value,
          document.getElementById("g2-tasks").value,
          document.getElementById("g2-cl-alts").value,
          document.getElementById("g2-cl-tests").value,
          document.getElementById("g2-cl-rb").value
        );
        render();
      });
      document.getElementById("btn-g2-bad").addEventListener("click", () => {
        snap = sim.submitArchitecture("Ship it", "", "", "", "", "");
        render();
      });
      document.getElementById("btn-skip-plan").addEventListener("click", () => {
        snap = sim.trySkip(2);
        render();
      });
    } else if (st === "PlanGate") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>Plan Gate <span class="tag">mode: ${esc(snap.plan_mode)}</span></h3>
        </div>
        <div class="sim-note-box">
          All planning gates (G0, G1, G2) passed. In <strong>human</strong> mode, an agent trying to approve is refused — only an operator CLI approval enters Build. Toggle the Plan Gate mode above to compare <code>human</code> vs <code>auto</code>.
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-amber" id="btn-approve-agent">Approve as Agent</button>
          <button type="button" class="btn btn-green" id="btn-approve-human">Approve as Human</button>
        </div>
      `;
      document.getElementById("btn-approve-agent").addEventListener("click", () => {
        snap = sim.approvePlan(0);
        render();
      });
      document.getElementById("btn-approve-human").addEventListener("click", () => {
        snap = sim.approvePlan(1);
        render();
      });
    } else if (st === "Build") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>Build Kernel <span class="tag">SIMULATED IN BROWSER</span></h3>
        </div>
        <div class="sim-note-box">
          <strong>Simulated Build Loop:</strong> In the real binary, Build creates an isolated <code>git worktree</code>, runs <code>claude</code> to edit code, executes the real test command (<code>computed</code> evidence), sends the diff to <code>agy</code> for adversarial review, pins the reviewed tree, merges into <code>main</code>, and re-runs tests on <code>main</code>. Trigger any outcome below — the Blood WASM state machine enforces the real failure limits and transitions.
        </div>
        <p style="font-size:0.84rem;color:var(--text-muted);margin:0 0 12px">
          Build counters: verify_failures = <code>${snap.verify_failures}</code> · review_rejections = <code>${snap.review_rejections}</code> · combined limit = <code>${snap.max_verify_failures}</code>
        </p>
        <div class="action-row">
          <button type="button" class="btn btn-green" id="btn-build-done">Simulate Tests Pass + agy Approve + Merge → Done</button>
          <button type="button" class="btn btn-warn" id="btn-build-vfail">Simulate Computed Test Fail (strike)</button>
          <button type="button" class="btn btn-violet" id="btn-build-rreject">Simulate agy Review Reject (strike)</button>
          <button type="button" class="btn btn-sm" id="btn-build-rollback">Simulate Merged Gate Fail + Rollback → Failed</button>
        </div>
      `;
      document.getElementById("btn-build-done").addEventListener("click", () => {
        snap = sim.buildEvent(2);
        render();
      });
      document.getElementById("btn-build-vfail").addEventListener("click", () => {
        snap = sim.buildEvent(0);
        render();
      });
      document.getElementById("btn-build-rreject").addEventListener("click", () => {
        snap = sim.buildEvent(1);
        render();
      });
      document.getElementById("btn-build-rollback").addEventListener("click", () => {
        snap = sim.buildEvent(3);
        render();
      });
    } else if (st === "Blocked") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>Blocked <span class="tag">resume → ${esc(snap.resume_stage)}</span></h3>
        </div>
        <div class="sim-note-box" style="border-color:var(--red-border);background:var(--red-soft);color:#ffe4e6">
          This story hit its failure limit at <strong>${esc(snap.resume_stage)}</strong> and stopped. No code is merged. An agent cannot unblock it — only a human operator can review the ledger and unblock it back to <code>${esc(snap.resume_stage)}</code> with failure counters reset to 0.
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-amber" id="btn-unblock-agent">Try Unblock as Agent (refused)</button>
          <button type="button" class="btn btn-green" id="btn-unblock-human">Unblock as Human</button>
        </div>
      `;
      document.getElementById("btn-unblock-agent").addEventListener("click", () => {
        snap = sim.unblock(0);
        render();
      });
      document.getElementById("btn-unblock-human").addEventListener("click", () => {
        snap = sim.unblock(1);
        render();
      });
    } else if (st === "Done") {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>Done · Merged into main <span class="tag computed">TERMINAL</span></h3>
        </div>
        <div class="sim-note-box" style="border-color:rgba(52,211,153,0.45);background:var(--green-soft);color:#d1fae5">
          Story <code>${esc(snap.story_id)}</code> passed G0 Discovery, G1 Reuse Audit, G2 Architecture, Plan Gate (${snap.approved_by_agent ? "auto / agent" : "human"}), and the simulated Build + Merged Test Gate. Every transition is recorded in the ledger on the right.
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary" id="btn-done-reset">Run another story</button>
        </div>
      `;
      document.getElementById("btn-done-reset").addEventListener("click", () => loadPreset(currentPresetKey));
    } else {
      stagePanel.innerHTML = `
        <div class="panel-title">
          <h3>${esc(st)} <span class="tag">TERMINAL</span></h3>
        </div>
        <div class="sim-note-box" style="border-color:var(--red-border);background:var(--red-soft);color:#ffe4e6">
          Story reached terminal state <strong>${esc(st)}</strong>. In a merged-gate failure, the factory rolls <code>main</code> back to its pre-merge commit while preserving the SQLite ledger.
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary" id="btn-term-reset">Reset simulator</button>
        </div>
      `;
      document.getElementById("btn-term-reset").addEventListener("click", () => loadPreset(currentPresetKey));
    }
  }

  function renderOutcome() {
    outcomeBox.className = `outcome-banner ${snap.last_ok ? "ok" : "refused"}`;
    outcomeBox.innerHTML = `
      <div class="outcome-head">${snap.last_ok ? "Accepted" : "Refused"} · ${esc(snap.last_event)}</div>
      <div>${esc(snap.last_reason)}</div>
      <div class="outcome-next"><strong>Next allowed:</strong> ${esc(snap.last_next_allowed)}</div>
    `;
  }

  function renderLedger() {
    ledgerCount.textContent = `${snap.ledger.length} entries`;
    ledgerList.innerHTML = snap.ledger
      .slice()
      .reverse()
      .map(
        (row) => `
        <div class="ledger-row ${esc(row.outcome)}">
          <div class="ledger-top">
            <span class="ledger-ev">#${row.seq} ${esc(row.event)} (${esc(row.from_stage)} → ${esc(row.to_stage)})</span>
            <span class="ledger-tags">
              <span class="tag">${esc(row.actor)}</span>
              <span class="tag ${row.evidence === "computed" ? "computed" : ""}">${esc(row.evidence)}</span>
            </span>
          </div>
          <div class="ledger-detail">${esc(row.detail)}</div>
        </div>`
      )
      .join("");
  }

  function render() {
    renderPipeline();
    renderStageControls();
    renderOutcome();
    renderLedger();
  }

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => loadPreset(btn.dataset.preset));
  }
  modeHumanBtn.addEventListener("click", () => {
    snap = sim.setPlanMode(0);
    render();
  });
  modeAutoBtn.addEventListener("click", () => {
    snap = sim.setPlanMode(1);
    render();
  });
  resetBtn.addEventListener("click", () => loadPreset(currentPresetKey, requestInput.value));
  requestInput.addEventListener("change", () => loadPreset(currentPresetKey, requestInput.value));

  loadPreset("clear");
}

boot();
