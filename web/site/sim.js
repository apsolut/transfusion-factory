// Cinematic Blood WASM Pipeline Theater for Transfusion Factory.
// Precomputes every scenario's real transitions, refusal reasons, strike counts,
// and ledger snapshots by calling transfusion_sim.wasm (compiled from src/sdlc.blood).

const enc = new TextEncoder();
const dec = new TextDecoder();

const STATION_X = {
  Intake: 110,
  Discovery: 110,
  ReuseAudit: 272,
  Architecture: 434,
  PlanGate: 596,
  Build: 758,
  Done: 925,
};

const STATION_Y = {
  default: 214,
  Blocked: 280,
  Worktree: 50,
};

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

  destroy() {
    if (this.handle) {
      this.ex.sim_destroy(this.handle);
      this.handle = 0n;
    }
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

function precomputeScenarios(sim) {
  const scenarios = {};

  // 1) CLEAR FEATURE -> MERGED (includes skip refusal + human plan gate refusal -> human approval -> worktree merge)
  {
    const frames = [];
    const push = (meta, snap) => frames.push({ ...meta, snap });

    push(
      {
        chapter: "Intake",
        actorKey: "factory",
        actorName: "Blood Enforcer",
        actorRole: "Pins pack · default-sdlc@1.0.0",
        actorText: "Story STORY-CLEAR enters the pipeline at G0 Discovery. PlanGate policy is set to human.",
        focusStage: "Discovery",
        durationMs: 2100,
      },
      sim.create(0, "STORY-CLEAR", "Add a --json flag to the CLI, with unit tests")
    );

    push(
      {
        chapter: "Skip!",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "Attempts shortcut",
        actorText: "Tries to jump straight to G2 Architecture before finishing G0 Discovery.",
        focusStage: "Discovery",
        bounce: true,
        durationMs: 2700,
      },
      sim.trySkip(1)
    );

    push(
      {
        chapter: "G0",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G0 Discovery · read-only",
        actorText: "Submits 2 testable acceptance criteria, 0 blocking questions, and required scope boundaries.",
        focusStage: "ReuseAudit",
        durationMs: 2200,
      },
      sim.submitDiscovery(
        "CLI accepts --json and prints valid JSON\nExit code 0 on valid input",
        "",
        "Unit tests parse stdout JSON",
        "No YAML/XML; default output unchanged",
        "Empty input returns []"
      )
    );

    push(
      {
        chapter: "G1",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G1 Reuse Audit · read-only",
        actorText: "Searches repo with git ls-files; proposes verdict 'extend' citing src/cli.blood & src/format.blood.",
        focusStage: "Architecture",
        durationMs: 2200,
      },
      sim.submitReuse(
        1,
        "src/cli.blood\nsrc/format.blood",
        "",
        "Searched src/ via git ls-files",
        "src/cli.blood already parses CLI flags"
      )
    );

    push(
      {
        chapter: "G2",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G2 Architecture · ADR",
        actorText: "Compares --json flag vs separate subcommand; submits task plan, named tests, and rollback plan.",
        focusStage: "PlanGate",
        durationMs: 2200,
      },
      sim.submitArchitecture(
        "Extend src/cli.blood flag parser with --json and JSON formatter",
        "Separate json-export subcommand (rejected: duplicates flag parsing)",
        "Parse --json flag\nImplement JSON formatter\nAdd unit tests",
        "Compared flag vs subcommand",
        "cli_json_flag_tests",
        "Opt-in flag; default behavior untouched"
      )
    );

    push(
      {
        chapter: "Gate!",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "Tries self-approval",
        actorText: "Calls factory_plan_approve as actor=agent while PlanGate is in human mode.",
        focusStage: "PlanGate",
        bounce: true,
        durationMs: 2700,
      },
      sim.approvePlan(0)
    );

    push(
      {
        chapter: "Plan",
        actorKey: "human",
        actorName: "Human Operator",
        actorRole: "CLI · blood_factory approve",
        actorText: "Reviews ADR and checklist in terminal; approves PlanGate to spawn isolated git worktree.",
        focusStage: "Build",
        worktree: "branching",
        durationMs: 2300,
      },
      sim.approvePlan(1)
    );

    push(
      {
        chapter: "Merged",
        actorKey: "agy",
        actorName: "claude + agy",
        actorRole: "Worktree · Computed Tests · Review",
        actorText: "claude edits worktree → factory runs real TEST_GATE (green) → agy approves diff → merged into main + MERGED_TEST_GATE green.",
        focusStage: "Done",
        worktree: "merged",
        commitHash: "9f4e2a1",
        durationMs: 3200,
      },
      sim.buildEvent(2)
    );

    scenarios.clear = { key: "clear", title: "Clear feature → Merged", frames };
  }

  // 2) VAGUE REQUEST -> 3 STRIKES -> BLOCKED -> AGENT UNBLOCK REFUSED -> HUMAN UNBLOCK
  {
    const frames = [];
    const push = (meta, snap) => frames.push({ ...meta, snap });

    push(
      {
        chapter: "Intake",
        actorKey: "factory",
        actorName: "Blood Enforcer",
        actorRole: "Pins pack · default-sdlc@1.0.0",
        actorText: "Vague request 'Make it enterprise-ready' enters G0 Discovery with 3-strike limit.",
        focusStage: "Discovery",
        durationMs: 2000,
      },
      sim.create(0, "STORY-VAGUE", "Make it enterprise-ready")
    );

    push(
      {
        chapter: "1/3",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G0 Attempt 1 · open questions",
        actorText: "Submits G0 with unresolved blocking questions: SOC2 vs GDPR? SSO or RBAC?",
        focusStage: "Discovery",
        bounce: true,
        durationMs: 2500,
      },
      sim.submitDiscovery("System feels enterprise-ready", "Which compliance standard (SOC2, GDPR)?", "", "", "")
    );

    push(
      {
        chapter: "2/3",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G0 Attempt 2 · still vague",
        actorText: "Retries G0 without clearing blocking questions or required scope boundaries.",
        focusStage: "Discovery",
        bounce: true,
        durationMs: 2500,
      },
      sim.submitDiscovery("Enterprise security", "Do we need SSO or audit exports?", "", "", "")
    );

    push(
      {
        chapter: "Blocked",
        actorKey: "factory",
        actorName: "Blood Enforcer",
        actorRole: "3/3 Strikes · Auto-Lock",
        actorText: "Third consecutive refusal at G0 Discovery trips the failure limit. Story locks in Blocked; repo untouched.",
        focusStage: "Blocked",
        bounce: true,
        durationMs: 2900,
      },
      sim.submitDiscovery("Enterprise ready", "Still undefined", "", "", "")
    );

    push(
      {
        chapter: "Deny!",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "Attempts MCP unblock",
        actorText: "Agent tries to call factory_story_unblock on the Blocked story.",
        focusStage: "Blocked",
        bounce: true,
        durationMs: 2600,
      },
      sim.unblock(0)
    );

    push(
      {
        chapter: "Unblock",
        actorKey: "human",
        actorName: "Human Operator",
        actorRole: "CLI · blood_factory unblock",
        actorText: "Human reviews the ledger, narrows scope to CSV audit-log export, and unblocks back to G0 with 0/3 strikes.",
        focusStage: "Discovery",
        durationMs: 2500,
      },
      sim.unblock(1)
    );

    push(
      {
        chapter: "G0 Pass",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G0 Discovery · scoped",
        actorText: "Submits concrete CSV audit-export criteria, 0 blocking questions, and full checklist.",
        focusStage: "ReuseAudit",
        durationMs: 2800,
      },
      sim.submitDiscovery(
        "Export audit log rows as RFC 4180 CSV\nExit 0 with valid header row",
        "",
        "Unit test parses CSV output",
        "No SSO or RBAC in this story",
        "Empty log emits header only"
      )
    );

    scenarios.vague = { key: "vague", title: "Vague → Blocked → Human Unblock", frames };
  }

  // 3) DUPLICATE FEATURE -> CAUGHT AT G1 REUSE AUDIT + AGY REVIEW LOOP -> MERGED
  {
    const frames = [];
    const push = (meta, snap) => frames.push({ ...meta, snap });

    push(
      {
        chapter: "Intake",
        actorKey: "factory",
        actorName: "Blood Enforcer",
        actorRole: "Pins pack · PlanGate: auto",
        actorText: "Request 'Add a second URL slugify helper' enters G0 Discovery (PlanGate: auto).",
        focusStage: "Discovery",
        durationMs: 2000,
      },
      sim.create(1, "STORY-DUP", "Add a second URL slugify helper for markdown titles")
    );

    push(
      {
        chapter: "G0",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G0 Discovery · read-only",
        actorText: "Defines lowercase ASCII hyphenated slug criteria with 0 blocking questions.",
        focusStage: "ReuseAudit",
        durationMs: 2100,
      },
      sim.submitDiscovery(
        "Markdown titles convert to lowercase ASCII slugs\nCollapse duplicate hyphens",
        "",
        "Unit tests check ASCII folding",
        "No URL router changes",
        "Empty string returns empty"
      )
    );

    push(
      {
        chapter: "G1 Fail",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G1 Attempt 1 · no file paths",
        actorText: "Claims verdict 'reuse' without citing concrete repository file paths.",
        focusStage: "ReuseAudit",
        bounce: true,
        durationMs: 2600,
      },
      sim.submitReuse(0, "", "", "Checked repo", "")
    );

    push(
      {
        chapter: "G1 Pass",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G1 Reuse Audit · verdict: reuse",
        actorText: "Cites existing src/slug.js and test/slug.test.js — duplicate helper prevented before any code is written.",
        focusStage: "Architecture",
        durationMs: 2500,
      },
      sim.submitReuse(
        0,
        "src/slug.js\ntest/slug.test.js",
        "",
        "Searched src/ via git ls-files; found src/slug.js",
        "src/slug.js already implements lowercase ASCII slugification"
      )
    );

    push(
      {
        chapter: "G2",
        actorKey: "claude",
        actorName: "claude",
        actorRole: "G2 Architecture · ADR",
        actorText: "Chooses re-exporting src/slug.js over writing a duplicate helper; names markdown heading test cases.",
        focusStage: "PlanGate",
        durationMs: 2100,
      },
      sim.submitArchitecture(
        "Re-export slugify from src/slug.js for markdown title callers",
        "Write a separate markdown slugify helper (rejected: duplicates logic)",
        "Re-export slugify\nAdd markdown heading tests in test/slug.test.js",
        "Compared reuse vs new helper",
        "test/slug.test.js markdown fixtures",
        "Single export line; zero regression risk"
      )
    );

    push(
      {
        chapter: "Auto",
        actorKey: "factory",
        actorName: "Blood Enforcer",
        actorRole: "PlanGate · auto mode",
        actorText: "Pack policy is auto — agent approval accepted; spawns isolated git worktree.",
        focusStage: "Build",
        worktree: "branching",
        durationMs: 2100,
      },
      sim.approvePlan(0)
    );

    push(
      {
        chapter: "Review!",
        actorKey: "agy",
        actorName: "agy",
        actorRole: "Adversarial Review · Reject",
        actorText: "Reads full git diff; catches missing Unicode punctuation edge-case test and sends feedback to claude.",
        focusStage: "Build",
        worktree: "review-reject",
        bounce: true,
        durationMs: 2600,
      },
      sim.buildEvent(1)
    );

    push(
      {
        chapter: "Merged",
        actorKey: "agy",
        actorName: "claude + agy",
        actorRole: "Computed Tests · Approved · Merged",
        actorText: "claude adds edge-case test → computed TEST_GATE passes → agy approves pinned tree → merged into main.",
        focusStage: "Done",
        worktree: "merged",
        commitHash: "28f4118",
        durationMs: 3200,
      },
      sim.buildEvent(2)
    );

    scenarios.duplicate = { key: "duplicate", title: "Duplicate → Caught at Reuse Audit", frames };
  }

  sim.destroy();
  return scenarios;
}

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function boot() {
  const statusBadge = document.getElementById("wasm-status");
  const theater = document.getElementById("sim-theater");
  const tabs = Array.from(document.querySelectorAll(".scenario-tab"));
  const storyIdEl = document.getElementById("sim-story-id");
  const reqTextEl = document.getElementById("sim-request-text");
  const planPillEl = document.getElementById("sim-plan-pill");
  const stepCounterEl = document.getElementById("sim-step-counter");
  const svgCamera = document.getElementById("svg-camera");
  const svgTrackInner = document.getElementById("svg-track-inner");
  const railProgress = document.getElementById("rail-progress");
  const tokenEl = document.getElementById("sim-token");
  const wtGroup = document.getElementById("wt-group");
  const wtTestFill = document.getElementById("wt-test-fill");
  const wtReviewPill = document.getElementById("wt-review-pill");
  const wtReviewText = document.getElementById("wt-review-text");
  const blockedBay = document.getElementById("blocked-bay");
  const stationEls = Array.from(document.querySelectorAll(".svg-station"));

  const actorCard = document.getElementById("sim-actor-card");
  const actorName = document.getElementById("sim-actor-name");
  const actorRole = document.getElementById("sim-actor-role");
  const actorBody = document.getElementById("sim-actor-body");

  const verdictCard = document.getElementById("sim-verdict-card");
  const verdictStamp = document.getElementById("sim-verdict-stamp");
  const verdictReason = document.getElementById("sim-verdict-reason");
  const verdictNext = document.getElementById("sim-verdict-next");

  const playBtn = document.getElementById("sim-play-btn");
  const playIcon = document.getElementById("play-icon");
  const playLabel = document.getElementById("play-label");
  const scrubber = document.getElementById("sim-scrubber");
  const chaptersEl = document.getElementById("sim-chapters");
  const speedBtns = Array.from(document.querySelectorAll("[data-speed]"));
  const prevBtn = document.getElementById("sim-prev");
  const nextBtn = document.getElementById("sim-next");
  const captionEl = document.getElementById("sim-caption");

  const strikeLabel = document.getElementById("sim-strike-label");
  const strikePipsEl = document.getElementById("sim-strike-pips");
  const flagsEl = document.getElementById("sim-flags");
  const finalCard = document.getElementById("sim-final-card");
  const finalTitle = document.getElementById("sim-final-title");
  const finalSub = document.getElementById("sim-final-sub");
  const commitSlot = document.getElementById("sim-commit-slot");
  const ledgerEl = document.getElementById("sim-ledger");
  const ledgerCountEl = document.getElementById("sim-ledger-count");
  const heroWatchCta = document.getElementById("hero-watch-cta");

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let scenarios = null;
  let activeKey = "clear";
  let frameIdx = 0;
  let playing = false;
  let speed = 1;
  let timerId = null;
  let typeTimerId = null;
  let autoplayedOnce = false;

  try {
    const resp = await fetch("./transfusion_sim.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    if (instance.exports.__wasm_call_ctors) instance.exports.__wasm_call_ctors();
    const sim = new BloodWasmSim(instance.exports);
    scenarios = precomputeScenarios(sim);
    statusBadge.classList.remove("loading");
    statusBadge.innerHTML = `<span class="wasm-dot"></span>Powered by real Blood state machine · 39 KB WASM`;
  } catch (err) {
    statusBadge.classList.remove("loading");
    statusBadge.innerHTML = `<span class="wasm-dot" style="background:var(--red)"></span>WASM load failed: ${esc(err.message)}`;
    console.error("WASM load failed:", err);
    return;
  }

  function currentFrames() {
    return scenarios[activeKey].frames;
  }

  function updatePlayButton() {
    const frames = currentFrames();
    const atEnd = frameIdx >= frames.length - 1;
    if (playing) {
      playIcon.innerHTML = '<rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/>';
      playLabel.textContent = "Pause";
      playBtn.setAttribute("aria-label", "Pause simulation");
    } else if (atEnd) {
      playIcon.innerHTML = '<path d="M8 2.5a5.5 5.5 0 1 0 5.3 7h-1.8A3.8 3.8 0 1 1 8 4.2V6.5l3.5-2.8L8 1v1.5z"/>';
      playLabel.textContent = "Replay";
      playBtn.setAttribute("aria-label", "Replay simulation");
    } else {
      playIcon.innerHTML = '<path d="M4 2.5l10 5.5-10 5.5z"/>';
      playLabel.textContent = "Play";
      playBtn.setAttribute("aria-label", "Play simulation");
    }
  }

  function typeReason(text, isRefusal) {
    if (typeTimerId) {
      clearInterval(typeTimerId);
      typeTimerId = null;
    }
    if (prefersReducedMotion || !isRefusal) {
      verdictReason.textContent = text;
      return;
    }
    verdictReason.textContent = "";
    let i = 0;
    const step = Math.max(2, Math.ceil(text.length / 26));
    typeTimerId = setInterval(() => {
      i += step;
      if (i >= text.length) {
        verdictReason.textContent = text;
        clearInterval(typeTimerId);
        typeTimerId = null;
      } else {
        verdictReason.textContent = text.slice(0, i) + "▍";
      }
    }, 18);
  }

  function panMobileCamera(tokenX) {
    const camWidth = svgCamera.clientWidth;
    const trackWidth = svgTrackInner.scrollWidth;
    if (trackWidth <= camWidth + 2) {
      svgTrackInner.style.transform = "translateX(0px)";
      return;
    }
    const scale = trackWidth / 1040;
    const targetPx = tokenX * scale - camWidth / 2;
    const maxScroll = trackWidth - camWidth;
    const clamped = Math.max(0, Math.min(maxScroll, targetPx));
    svgTrackInner.style.transform = `translateX(${-clamped}px)`;
  }

  function renderChapters() {
    const frames = currentFrames();
    scrubber.max = String(frames.length - 1);
    scrubber.value = String(frameIdx);
    chaptersEl.innerHTML = frames
      .map((f, idx) => {
        const cls = [
          "chapter-btn",
          idx === frameIdx ? "active" : "",
          !f.snap.last_ok ? "is-refusal" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return `<button type="button" class="${cls}" data-idx="${idx}">${esc(f.chapter)}</button>`;
      })
      .join("");
    for (const btn of chaptersEl.querySelectorAll(".chapter-btn")) {
      btn.addEventListener("click", () => {
        pause();
        frameIdx = Number(btn.dataset.idx);
        renderFrame();
      });
    }
  }

  function renderFrame() {
    const frames = currentFrames();
    const frame = frames[frameIdx];
    const snap = frame.snap;

    storyIdEl.textContent = snap.story_id;
    reqTextEl.textContent = snap.request;
    planPillEl.textContent = `PlanGate: ${snap.plan_mode}`;
    planPillEl.className = `meta-pill ${snap.plan_mode === "human" ? "plan-human" : "plan-auto"}`;
    stepCounterEl.textContent = `Step ${frameIdx + 1} / ${frames.length}`;
    scrubber.value = String(frameIdx);

    // Update chapters active state
    for (const btn of chaptersEl.querySelectorAll(".chapter-btn")) {
      btn.classList.toggle("active", Number(btn.dataset.idx) === frameIdx);
    }

    // Update SVG stations
    const passedMap = {
      Discovery: snap.g0_passed,
      ReuseAudit: snap.g1_passed,
      Architecture: snap.g2_passed,
      PlanGate: snap.plan_approved,
      Build: snap.build_done,
      Done: snap.stage === "Done",
    };

    for (const el of stationEls) {
      const st = el.dataset.st;
      el.classList.remove("active", "passed", "refused", "blocked");
      if (snap.stage === "Blocked" && snap.resume_stage === st) {
        el.classList.add("blocked");
      } else if (snap.stage === "Done" && st === "Done") {
        el.classList.add("passed");
      } else if (snap.stage === st) {
        el.classList.add(snap.last_ok ? "active" : "refused");
      } else if (passedMap[st]) {
        el.classList.add("passed");
      }
    }

    // Token position & rail progress
    const isBlocked = snap.stage === "Blocked";
    const tx = isBlocked ? 408 : (STATION_X[snap.stage] ?? 110);
    const ty = isBlocked ? STATION_Y.Blocked : STATION_Y.default;
    tokenEl.style.transform = `translate(${tx}px, ${ty}px)`;

    tokenEl.classList.remove("bounce");
    if (frame.bounce && !prefersReducedMotion) {
      void tokenEl.offsetWidth;
      tokenEl.classList.add("bounce");
    }

    const railX = isBlocked ? (STATION_X[snap.resume_stage] ?? 110) : tx;
    railProgress.setAttribute("x2", String(Math.max(80, railX)));

    // Worktree visuals
    wtGroup.classList.remove("active", "merged");
    wtTestFill.classList.remove("pass", "fail");
    wtReviewPill.classList.remove("pass", "reject");
    if (frame.worktree === "branching") {
      wtGroup.classList.add("active");
      wtReviewText.textContent = "agy review · awaiting diff";
    } else if (frame.worktree === "review-reject") {
      wtGroup.classList.add("active");
      wtTestFill.classList.add("pass");
      wtReviewPill.classList.add("reject");
      wtReviewText.textContent = "agy review · REJECTED (feedback → claude)";
    } else if (frame.worktree === "merged") {
      wtGroup.classList.add("active", "merged");
      wtTestFill.classList.add("pass");
      wtReviewPill.classList.add("pass");
      wtReviewText.textContent = "agy review · APPROVED · tree pinned";
    } else {
      wtReviewText.textContent = "agy review · awaiting diff";
    }

    // Blocked bay
    blockedBay.classList.toggle("active", isBlocked);

    // Pan camera on mobile
    panMobileCamera(tx);

    // Actor Card
    actorCard.className = `actor-card ${frame.actorKey}`;
    actorName.textContent = frame.actorName;
    actorRole.textContent = frame.actorRole;
    actorBody.textContent = frame.actorText;

    // Blood Enforcer Verdict Card & Stamp (100% from real WASM snapshot!)
    const stampKind = isBlocked
      ? "blocked"
      : snap.stage === "Done"
      ? "pass"
      : snap.last_ok
      ? "pass"
      : "refused";
    const stampText = isBlocked
      ? "BLOCKED"
      : snap.stage === "Done"
      ? "MERGED"
      : snap.last_ok
      ? "PASS"
      : "REFUSED";

    verdictCard.className = `verdict-card ${stampKind}`;
    verdictStamp.className = `verdict-stamp ${stampKind}`;
    verdictStamp.textContent = stampText;
    if (!prefersReducedMotion) {
      void verdictStamp.offsetWidth;
      verdictStamp.classList.add("stamp-anim");
    }

    typeReason(snap.last_reason, !snap.last_ok);
    verdictNext.innerHTML = `<strong>Next allowed:</strong> ${esc(snap.last_next_allowed)}`;

    // Accessible caption
    captionEl.textContent = `[${snap.story_id}] ${stampText} at ${snap.stage} — ${snap.last_reason}`;

    // Strike Meter
    const inBuild = snap.stage === "Build" || (isBlocked && snap.resume_stage === "Build");
    const strikes = inBuild ? snap.verify_failures + snap.review_rejections : snap.verify_failures;
    const maxStrikes = snap.max_verify_failures;
    strikeLabel.textContent = `Strike Meter · ${strikes} / ${maxStrikes}`;
    let pipsHtml = "";
    for (let i = 0; i < maxStrikes; i++) {
      pipsHtml += `<span class="strike-pip ${i < strikes ? "hit" : ""}"></span>`;
    }
    strikePipsEl.innerHTML = pipsHtml;

    // Gate flags
    flagsEl.innerHTML = [
      ["G0", snap.g0_passed],
      ["G1", snap.g1_passed],
      ["G2", snap.g2_passed],
      ["PlanGate", snap.plan_approved],
      ["Build", snap.build_done],
    ]
      .map(([lbl, on]) => `<span class="flag-pill ${on ? "on" : ""}">${lbl}</span>`)
      .join("");

    // Final State Card
    finalCard.className = "final-card";
    commitSlot.innerHTML = "";
    if (snap.stage === "Done") {
      finalCard.classList.add("merged");
      finalTitle.textContent = "Merged into main";
      finalSub.textContent = `Reviewed tree pinned, merged cleanly, and computed MERGED_TEST_GATE passed on main (${snap.ledger.length} ledger rows).`;
      commitSlot.innerHTML = `<span class="commit-pill">commit ${esc(frame.commitHash || "4b63516")} · main · computed PASS</span>`;
    } else if (isBlocked) {
      finalCard.classList.add("blocked");
      finalTitle.textContent = "Blocked: needs a human";
      finalSub.textContent = `Hit ${strikes}/${maxStrikes} strikes at ${snap.resume_stage}. No code written or merged; only operator CLI can unblock.`;
    } else {
      finalTitle.textContent = `Active stage: ${snap.stage}`;
      finalSub.textContent = snap.next_allowed;
    }

    // Streaming Ledger (newest on top with highlight)
    ledgerCountEl.textContent = `${snap.ledger.length} rows`;
    const latestSeq = snap.ledger.length;
    ledgerEl.innerHTML = snap.ledger
      .slice()
      .reverse()
      .map((row) => {
        const isNew = row.seq === latestSeq;
        return `
          <div class="ledger-row ${esc(row.outcome)} ${isNew ? "newest" : ""}">
            <div class="ledger-top">
              <span class="ledger-ev">#${row.seq} ${esc(row.event)} (${esc(row.from_stage)} → ${esc(row.to_stage)})</span>
              <span class="ledger-tags">
                <span class="tag">${esc(row.actor)}</span>
                <span class="tag ${row.evidence === "computed" ? "computed" : ""}">${esc(row.evidence)}</span>
              </span>
            </div>
            <div class="ledger-detail">${esc(row.detail)}</div>
          </div>`;
      })
      .join("");

    updatePlayButton();
  }

  function scheduleNext() {
    if (!playing) return;
    const frames = currentFrames();
    if (frameIdx >= frames.length - 1) {
      playing = false;
      updatePlayButton();
      return;
    }
    const delay = Math.round((frames[frameIdx].durationMs || 2200) / speed);
    timerId = setTimeout(() => {
      if (!playing) return;
      frameIdx += 1;
      renderFrame();
      scheduleNext();
    }, delay);
  }

  function play() {
    const frames = currentFrames();
    if (frameIdx >= frames.length - 1) {
      frameIdx = 0;
      renderFrame();
    }
    playing = true;
    updatePlayButton();
    clearTimeout(timerId);
    scheduleNext();
  }

  function pause() {
    playing = false;
    clearTimeout(timerId);
    timerId = null;
    updatePlayButton();
  }

  function selectScenario(key, autoPlayNow = true) {
    pause();
    activeKey = key;
    for (const t of tabs) {
      const active = t.dataset.scenario === key;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    }
    const frames = currentFrames();
    frameIdx = prefersReducedMotion ? frames.length - 1 : 0;
    renderChapters();
    renderFrame();
    if (autoPlayNow && !prefersReducedMotion) {
      play();
    }
  }

  // Event bindings
  playBtn.addEventListener("click", () => (playing ? pause() : play()));

  for (const t of tabs) {
    t.addEventListener("click", () => selectScenario(t.dataset.scenario, true));
  }

  for (const b of speedBtns) {
    b.addEventListener("click", () => {
      speed = Number(b.dataset.speed) || 1;
      for (const s of speedBtns) s.classList.toggle("active", s === b);
      if (playing) {
        clearTimeout(timerId);
        scheduleNext();
      }
    });
  }

  scrubber.addEventListener("input", () => {
    pause();
    frameIdx = Number(scrubber.value);
    renderFrame();
  });

  prevBtn.addEventListener("click", () => {
    pause();
    if (frameIdx > 0) {
      frameIdx -= 1;
      renderFrame();
    }
  });

  nextBtn.addEventListener("click", () => {
    pause();
    const frames = currentFrames();
    if (frameIdx < frames.length - 1) {
      frameIdx += 1;
      renderFrame();
    }
  });

  // Keyboard accessibility (Space = play/pause, Arrows = scrub)
  theater.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      playing ? pause() : play();
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      pause();
      if (frameIdx < currentFrames().length - 1) {
        frameIdx += 1;
        renderFrame();
      }
    } else if (e.code === "ArrowLeft") {
      e.preventDefault();
      pause();
      if (frameIdx > 0) {
        frameIdx -= 1;
        renderFrame();
      }
    }
  });

  if (heroWatchCta) {
    heroWatchCta.addEventListener("click", () => {
      if (!playing && !prefersReducedMotion) play();
    });
  }

  window.addEventListener("resize", () => {
    const snap = currentFrames()[frameIdx].snap;
    const tx = snap.stage === "Blocked" ? 408 : (STATION_X[snap.stage] ?? 110);
    panMobileCamera(tx);
  });

  // Initial render (static final frame if reduced motion, otherwise frame 0 ready to autoplay on scroll)
  selectScenario("clear", false);

  // Autoplay when scrolled into view
  if (!prefersReducedMotion && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !autoplayedOnce) {
            autoplayedOnce = true;
            play();
            observer.disconnect();
          }
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(theater);
  }
}

boot();
