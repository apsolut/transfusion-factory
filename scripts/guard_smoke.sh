#!/usr/bin/env bash
# Round-2 guard smoke: R2-1 (approve --run-build never runs an empty test command),
# R2-2 (repo pinned before PlanGate; no repo switch at build_start), R2-4 (dirty main refuses merge).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/blood_factory"
T="$(mktemp -d "${TMPDIR:-/tmp}/transfusion-guard-smoke.XXXXXX")"
DB="$T/guard.db"

mkrepo() { # dir kind
  mkdir -p "$1"; git -C "$1" init -q -b main
  git -C "$1" config user.email g@smoke; git -C "$1" config user.name guard
  echo base > "$1/base.txt"
  if [ "$2" = node ]; then printf '{"name":"g","scripts":{"test":"grep -q feature base.txt"}}' > "$1/package.json"; fi
  git -C "$1" add -A; git -C "$1" commit -q -m base
}
mkrepo "$T/node" node
mkrepo "$T/bare" bare
mkrepo "$T/other" node

# Agent stand-ins (operator-side config/flags only): coder appends 'feature', reviewer approves.
cat > "$T/agents.toml" <<TOML
[roles.coder]
cli = "sh"
args = ["-c", "echo feature >> base.txt; :"]
timeout_sec = 30
[roles.reviewer]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"approve\",\"summary\":\"stand-in reviewer\"}'; :"]
timeout_sec = 30
TOML

mcp() { "$BIN" mcp --db "$DB" --pack "$ROOT/packs/default.toml" --allow-mcp-human "$@"; }

gates() { # story
  cat <<J
{"jsonrpc":"2.0","id":100,"method":"tools/call","params":{"name":"factory_discovery_submit","arguments":{"story_id":"$1","acceptance_criteria":["base.txt contains feature"],"open_blocking_questions":[],"checklist":[{"id":"ac_testable","answer":"grep"},{"id":"scope_boundaries","answer":"base.txt"}]}}}
{"jsonrpc":"2.0","id":101,"method":"tools/call","params":{"name":"factory_reuse_audit_submit","arguments":{"story_id":"$1","verdict":"extend","evidence_paths":["base.txt"],"checklist":[{"id":"repo_searched","answer":"ok"},{"id":"verdict_backed","answer":"base.txt"}]}}}
{"jsonrpc":"2.0","id":102,"method":"tools/call","params":{"name":"factory_architecture_submit","arguments":{"story_id":"$1","chosen_option":"edit base.txt","alternatives":["new file"],"tasks":["edit"],"checklist":[{"id":"alternatives_compared","answer":"ok"},{"id":"tests_named","answer":"grep"},{"id":"rollback_considered","answer":"git"}]}}}
J
}

INIT='{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"guard","version":"1"}}}'

# ---- R2-2: story created WITHOUT repo_path cannot be approved at PlanGate
{ echo "$INIT"; echo '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"factory_story_create","arguments":{"id":"G-NOREPO","title":"no repo"}}}'; gates G-NOREPO;
  echo '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"G-NOREPO","actor":"human"}}}'; } | mcp > "$T/norepo.jsonl"
grep -q 'repo_path must be pinned before PlanGate' "$T/norepo.jsonl" && echo "OK R2-2: MCP PlanGate approval refused without pinned repo_path" || { echo "FAIL R2-2 norepo"; cat "$T/norepo.jsonl"; exit 1; }
"$BIN" approve --db "$DB" --story-id G-NOREPO --actor human 2> "$T/norepo.cli" || true
grep -q 'repo_path must be pinned before PlanGate' "$T/norepo.cli" && echo "OK R2-2: CLI approve refused without pinned repo_path" || { echo "FAIL R2-2 CLI"; cat "$T/norepo.cli"; exit 1; }

# ---- R2-2: pinned repo A, build_start with repo B refused; story stays in Build, other repo untouched
{ echo "$INIT"; echo "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"factory_story_create\",\"arguments\":{\"id\":\"G-SWITCH\",\"title\":\"switch\",\"repo_path\":\"$T/node\"}}}"; gates G-SWITCH;
  echo '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"G-SWITCH","actor":"human"}}}';
  echo "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"tools/call\",\"params\":{\"name\":\"factory_build_start\",\"arguments\":{\"story_id\":\"G-SWITCH\",\"repo_path\":\"$T/other\"}}}"; } | mcp > "$T/switch.jsonl"
grep -q 'repo_path mismatch' "$T/switch.jsonl" && echo "OK R2-2: build_start refused repo_path switch" || { echo "FAIL R2-2 switch"; cat "$T/switch.jsonl"; exit 1; }
[ -z "$(git -C "$T/other" status --porcelain)" ] && [ "$(git -C "$T/other" log --oneline | wc -l)" = 1 ] && echo "OK R2-2: other repo untouched"

# ---- R2-1: MCP-created story (stored test_cmd = ''), CLI approve --run-build
# (a) node repo -> auto-detected npm test, merged, Done
{ echo "$INIT"; echo "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"factory_story_create\",\"arguments\":{\"id\":\"G-R21-NODE\",\"title\":\"r21\",\"repo_path\":\"$T/node\"}}}"; gates G-R21-NODE; } | mcp > /dev/null
"$BIN" approve --db "$DB" --story-id G-R21-NODE --actor human --run-build --config "$T/agents.toml" > "$T/r21node.out" 2>&1 || true
cat "$T/r21node.out"
grep -q '"final_stage":"Done"' "$T/r21node.out" && echo "OK R2-1: approve --run-build auto-detected tests and merged" || { echo "FAIL R2-1 node"; exit 1; }
python3 - "$DB" <<'PY'
import sqlite3,sys
c=sqlite3.connect(sys.argv[1])
tc=c.execute("select test_cmd from story_meta where story_id='G-R21-NODE'").fetchone()[0]
assert tc=="npm test", tc
rows=c.execute("select gate,passed,evidence_kind,payload_json from gate_results where story_id='G-R21-NODE' and gate in ('TEST_GATE','MERGED_TEST_GATE')").fetchall()
assert rows and all('"cli":"npm test"' in r[3] for r in rows), rows
print("OK R2-1: TEST_GATE/MERGED_TEST_GATE executed 'npm test' (not empty sh -c)")
PY

# (b) repo without detectable tests -> detected failing command, never Done
{ echo "$INIT"; echo "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"factory_story_create\",\"arguments\":{\"id\":\"G-R21-BARE\",\"title\":\"r21b\",\"repo_path\":\"$T/bare\"}}}"; gates G-R21-BARE; } | mcp > /dev/null
"$BIN" approve --db "$DB" --story-id G-R21-BARE --actor human --run-build --config "$T/agents.toml" > "$T/r21bare.out" 2>&1 || true
grep -q '"final_stage":"Done"' "$T/r21bare.out" && { echo "FAIL R2-1 bare reached Done"; cat "$T/r21bare.out"; exit 1; }
python3 - "$DB" <<'PY'
import sqlite3,sys
c=sqlite3.connect(sys.argv[1])
st=c.execute("select stage from stories where id='G-R21-BARE'").fetchone()[0]
p=c.execute("select count(*) from gate_results where story_id='G-R21-BARE' and gate='TEST_GATE' and passed=1").fetchone()[0]
assert st!="Done" and p==0, (st,p)
print(f"OK R2-1: repo without tests fails closed (stage={st}, passing TEST_GATE rows={p})")
PY

# ---- R2-4: dirty main tree -> merge refused, uncommitted edit preserved
mkrepo "$T/dirty" node
echo user-wip > "$T/dirty/wip.txt"
HEAD_BEFORE=$(git -C "$T/dirty" rev-parse HEAD)
{ echo "$INIT"; echo "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"factory_story_create\",\"arguments\":{\"id\":\"G-DIRTY\",\"title\":\"dirty\",\"repo_path\":\"$T/dirty\"}}}"; gates G-DIRTY;
  echo '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"G-DIRTY","actor":"human"}}}';
  echo '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"factory_build_start","arguments":{"story_id":"G-DIRTY"}}}'; } | mcp --config "$T/agents.toml" > "$T/dirty.jsonl"
grep -q "refused build: main working tree is not clean" "$T/dirty.jsonl" && echo "OK R2-4: build refused early because main is dirty (story stays in Build)" || { echo "FAIL R2-4"; cat "$T/dirty.jsonl"; exit 1; }
[ "$(git -C "$T/dirty" rev-parse HEAD)" = "$HEAD_BEFORE" ] && [ "$(cat "$T/dirty/wip.txt")" = user-wip ] && echo "OK R2-4: main HEAD unchanged and uncommitted wip.txt preserved" || { echo "FAIL R2-4 preservation"; exit 1; }

# ---- migration: old DB without max_review_rejections opens and lists stories
# Build an old-schema ledger (stories table without max_review_rejections) as a migration fixture.
python3 - "$T/old.db" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.execute("""CREATE TABLE stories (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, pack_id TEXT NOT NULL,
    stage TEXT NOT NULL, resume_stage TEXT NOT NULL, plan_mode TEXT NOT NULL,
    g0_passed INTEGER NOT NULL, g1_passed INTEGER NOT NULL, g2_passed INTEGER NOT NULL,
    plan_approved INTEGER NOT NULL, approved_by_agent INTEGER NOT NULL, build_done INTEGER NOT NULL,
    verify_failures INTEGER NOT NULL, review_rejections INTEGER NOT NULL, max_failures INTEGER NOT NULL,
    decision_flagged INTEGER NOT NULL, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL)""")
c.commit()
PY
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"g","version":"1"}}}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"factory_run_status","arguments":{}}}' | "$BIN" mcp --db "$T/old.db" --pack "$ROOT/packs/default.toml" > "$T/old.jsonl"
python3 -c "import sqlite3;c=sqlite3.connect('$T/old.db');cols=[r[1] for r in c.execute('pragma table_info(stories)')];assert 'max_review_rejections' in cols, cols;print('OK migration: old trial DB gained max_review_rejections')"
grep -q '"isError":true' "$T/old.jsonl" && { echo "FAIL migration run_status"; cat "$T/old.jsonl"; exit 1; } || echo "OK migration: run_status works on migrated old DB"

# ---- R3-1: default --db lives inside the repo; must not block its own merge
mkrepo "$T/defaultdb" node
"$BIN" run --repo "$T/defaultdb" --request "Append the word feature to base.txt." --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents.toml" --story-id G-DEFAULTDB > "$T/defaultdb.out" 2>&1 || true
grep -q '"final_stage":"Done"' "$T/defaultdb.out" && git -C "$T/defaultdb" log --oneline | grep -q "Merge factory/G-DEFAULTDB" && echo "OK R3-1: run with default --db (inside repo) merged to Done" || { echo "FAIL R3-1 default db"; cat "$T/defaultdb.out"; exit 1; }

# ---- R3-2: coder switches branch and commits there; reviewed tree must still land on main
mkrepo "$T/branch" node
cat > "$T/agents-branch.toml" <<'TOML'
[roles.coder]
cli = "sh"
args = ["-c", "git checkout -q -b coder-side && echo feature >> base.txt && git commit -qam side; :"]
timeout_sec = 30
[roles.reviewer]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"approve\",\"summary\":\"stand-in reviewer\"}'; :"]
timeout_sec = 30
TOML
"$BIN" run --repo "$T/branch" --request "Append feature to base.txt" --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents-branch.toml" --db "$T/branch.db" --story-id G-BRANCH > "$T/branch.out" 2>&1 || true
grep -q feature "$T/branch/base.txt" && echo "OK R3-2: coder branch switch still merged reviewed change into main" || { echo "FAIL R3-2 branch"; cat "$T/branch.out"; exit 1; }

# ---- R3-2: empty change set never reaches Done
mkrepo "$T/emptydiff" node
cat > "$T/agents-noop.toml" <<'TOML'
[roles.coder]
cli = "sh"
args = ["-c", "true; :"]
timeout_sec = 30
[roles.reviewer]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"approve\",\"summary\":\"stand-in reviewer\"}'; :"]
timeout_sec = 30
TOML
"$BIN" run --repo "$T/emptydiff" --request "Append feature to base.txt" --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents-noop.toml" --db "$T/emptydiff.db" --story-id G-EMPTYDIFF > "$T/emptydiff.out" 2>&1 || true
! grep -q '"final_stage":"Done"' "$T/emptydiff.out" && [ "$(git -C "$T/emptydiff" log --oneline | wc -l)" = 1 ] && echo "OK R3-2: empty change set did not reach Done and main unchanged" || { echo "FAIL R3-2 empty"; cat "$T/emptydiff.out"; exit 1; }

# ======================= Round-5 checks =======================
stage_of() { python3 -c "import sqlite3,sys;r=sqlite3.connect(sys.argv[1]).execute('select stage from stories where id=?',(sys.argv[2],)).fetchone();print(r[0] if r else 'NONE')" "$1" "$2"; }

# ---- R5 resume: story left in Build by dirty main; resume refusals; resume completes it
mkrepo "$T/resume" node
RDB="$DB"
{ echo "$INIT"; echo "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"factory_story_create\",\"arguments\":{\"id\":\"G-RESUME\",\"title\":\"resume\",\"repo_path\":\"$T/resume\"}}}"; gates G-RESUME;
  echo '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"G-RESUME","actor":"human"}}}'; } | mcp > /dev/null
echo user-wip > "$T/resume/wip.txt"
"$BIN" resume --repo "$T/resume" --story-id G-RESUME --db "$RDB" --config "$T/agents.toml" > "$T/resume-dirty.out" 2>&1 || true
grep -q '"final_stage":"Build"' "$T/resume-dirty.out" && grep -q 'refused build' "$T/resume-dirty.out" && [ "$(stage_of "$RDB" G-RESUME)" = Build ] && echo "OK R5 resume: dirty main refused, story stays in Build" || { echo "FAIL R5 resume dirty"; cat "$T/resume-dirty.out"; exit 1; }
rm "$T/resume/wip.txt"
"$BIN" resume --repo "$T/other" --story-id G-RESUME --db "$RDB" --config "$T/agents.toml" > "$T/resume-switch.out" 2>&1 || true
grep -q 'REFUSED: repo_path mismatch' "$T/resume-switch.out" && [ "$(git -C "$T/other" log --oneline | wc -l)" = 1 ] && echo "OK R5 resume: repo switch after approval refused, other repo untouched" || { echo "FAIL R5 resume switch"; cat "$T/resume-switch.out"; exit 1; }
# relative spelling with trailing slash of the pinned repo is accepted (canonical comparison)
( cd "$T" && "$BIN" resume --repo "./resume/" --story-id G-RESUME --db "$RDB" --config "$T/agents.toml" > "$T/resume-ok.out" 2>&1 ) || true
grep -q '"final_stage":"Done"' "$T/resume-ok.out" && git -C "$T/resume" log --oneline --grep="Merge factory/G-RESUME" | grep -q Merge && echo "OK R5 resume: relative --repo ./resume/ matched pinned repo and resumed to Done (merged)" || { echo "FAIL R5 resume ok"; cat "$T/resume-ok.out"; exit 1; }
"$BIN" resume --repo "$T/resume" --story-id G-RESUME --db "$RDB" --config "$T/agents.toml" > "$T/resume-done.out" 2>&1 || true
grep -q 'REFUSED: cannot resume build: story is in stage Done' "$T/resume-done.out" && echo "OK R5 resume: Done story refused" || { echo "FAIL R5 resume done"; cat "$T/resume-done.out"; exit 1; }
"$BIN" resume --repo "$T/resume" --story-id G-NOPE --db "$RDB" > "$T/resume-nope.out" 2>&1 || true
grep -q "REFUSED: story 'G-NOPE' not found" "$T/resume-nope.out" && echo "OK R5 resume: unknown story refused" || { echo "FAIL R5 resume nope"; cat "$T/resume-nope.out"; exit 1; }

# ---- R5 resume after unblock: Blocked story -> unblock -> resume
mkrepo "$T/unblock" node
UDB="$T/unblock.db"
cat > "$T/agents-reject.toml" <<'TOML'
[roles.coder]
cli = "sh"
args = ["-c", "echo feature >> base.txt; :"]
timeout_sec = 30
[roles.reviewer]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"reject\",\"summary\":\"stand-in reject\"}'; :"]
timeout_sec = 30
TOML
"$BIN" run --repo "$T/unblock" --request "Append feature to base.txt" --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents-reject.toml" --db "$UDB" --story-id G-UNBLOCK > "$T/unblock-run.out" 2>&1 || true
[ "$(stage_of "$UDB" G-UNBLOCK)" = Blocked ] && echo "OK R5: repeated review rejections left story Blocked" || { echo "FAIL R5 blocked setup: $(stage_of "$UDB" G-UNBLOCK)"; cat "$T/unblock-run.out"; exit 1; }
"$BIN" resume --repo "$T/unblock" --story-id G-UNBLOCK --db "$UDB" --config "$T/agents.toml" > "$T/unblock-resume1.out" 2>&1 || true
grep -q 'REFUSED: cannot resume build: story is in stage Blocked' "$T/unblock-resume1.out" && echo "OK R5 resume: Blocked story refused (needs human unblock first)" || { echo "FAIL R5 resume blocked"; cat "$T/unblock-resume1.out"; exit 1; }
"$BIN" unblock --db "$UDB" --story-id G-UNBLOCK --actor human > /dev/null 2>&1 || true
[ "$(stage_of "$UDB" G-UNBLOCK)" = Build ] && echo "OK R5: human unblock returned story to Build" || { echo "FAIL R5 unblock"; exit 1; }
"$BIN" resume --repo "$T/unblock" --story-id G-UNBLOCK --db "$UDB" --config "$T/agents.toml" > "$T/unblock-resume2.out" 2>&1 || true
grep -q '"final_stage":"Done"' "$T/unblock-resume2.out" && echo "OK R5 resume: after unblock, resume built and merged to Done" || { echo "FAIL R5 resume after unblock"; cat "$T/unblock-resume2.out"; exit 1; }

# ---- R5 ledger: staged default ledger inside repo survives a rollback after a failed merged gate
mkrepo "$T/ledger" node
LDB="$T/ledger/.blood-factory.db"
cat > "$T/agents-stage.toml" <<TOML
[roles.coder]
cli = "sh"
args = ["-c", "echo feature >> base.txt; git -C '$T/ledger' add -f .blood-factory.db .blood-factory.db-wal .blood-factory.db-shm 2>/dev/null; :"]
timeout_sec = 30
[roles.reviewer]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"approve\",\"summary\":\"stand-in reviewer\"}'; :"]
timeout_sec = 30
TOML
LH_BEFORE=$(git -C "$T/ledger" rev-parse HEAD)
"$BIN" run --repo "$T/ledger" --request "Append feature to base.txt" --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents-stage.toml" --story-id G-LEDGER --test-cmd "if git log -1 --pretty=%s | grep -q '^Merge '; then exit 1; fi; grep -q feature base.txt" > "$T/ledger.out" 2>&1 || true
cat "$T/ledger.out" | grep -E 'summary|ledger' || true
[ -f "$LDB" ] && [ "$(stage_of "$LDB" G-LEDGER)" != NONE ] && echo "OK R5 ledger: staged ledger still present and readable after rollback" || { echo "FAIL R5 ledger lost"; cat "$T/ledger.out"; ls -la "$T/ledger"; exit 1; }
grep -q 'merged test gate failed' "$T/ledger.out" && grep -q 'HEAD verified' "$T/ledger.out" && [ "$(git -C "$T/ledger" rev-parse HEAD)" = "$LH_BEFORE" ] && ! git -C "$T/ledger" ls-files --cached | grep -q blood-factory && [ "$(stage_of "$LDB" G-LEDGER)" = Failed ] && echo "OK R5 ledger: main rolled back to pre-merge HEAD" || { echo "FAIL R5 ledger rollback"; cat "$T/ledger.out"; exit 1; }

# ---- R5 concurrent edit during merged test gate: preserved, rollback skipped
mkrepo "$T/conc" node
CH_BEFORE=$(git -C "$T/conc" rev-parse HEAD)
"$BIN" run --repo "$T/conc" --request "Append feature to base.txt" --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents.toml" --db "$T/conc.db" --story-id G-CONC --test-cmd "if git log -1 --pretty=%s | grep -q '^Merge '; then echo user-edit >> base.txt; exit 1; fi; grep -q feature base.txt" > "$T/conc.out" 2>&1 || true
grep -q 'rollback NOT performed' "$T/conc.out" && grep -q user-edit "$T/conc/base.txt" && [ "$(git -C "$T/conc" rev-parse HEAD)" != "$CH_BEFORE" ] && ! grep -q '"final_stage":"Done"' "$T/conc.out" && echo "OK R5 concurrent edit: edit made during merged gate preserved; rollback skipped; not Done" || { echo "FAIL R5 concurrent"; cat "$T/conc.out"; exit 1; }

# ---- R5 plan gate: pack policy used when --plan-gate omitted; explicit flag overrides
sed 's/plan_gate_mode = "human"/plan_gate_mode = "auto"/' "$ROOT/packs/default.toml" > "$T/auto-pack.toml"
cat > "$T/agents-full.toml" <<'TOML'
[roles.discovery]
cli = "sh"
args = ["-c", "echo '{\"acceptance_criteria\":[\"base.txt contains feature\"],\"open_blocking_questions\":[],\"checklist\":[{\"id\":\"ac_testable\",\"answer\":\"grep\"},{\"id\":\"scope_boundaries\",\"answer\":\"base.txt\"}]}'"]
timeout_sec = 30
[roles.reuse_audit]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"extend\",\"evidence_paths\":[\"base.txt\"],\"checklist\":[{\"id\":\"repo_searched\",\"answer\":\"ok\"},{\"id\":\"verdict_backed\",\"answer\":\"base.txt\"}]}'"]
timeout_sec = 30
[roles.architect]
cli = "sh"
args = ["-c", "echo '{\"chosen_option\":\"edit base.txt\",\"alternatives\":[\"new file\"],\"tasks\":[\"edit\"],\"checklist\":[{\"id\":\"alternatives_compared\",\"answer\":\"ok\"},{\"id\":\"tests_named\",\"answer\":\"grep\"},{\"id\":\"rollback_considered\",\"answer\":\"git\"}]}'"]
timeout_sec = 30
[roles.coder]
cli = "sh"
args = ["-c", "echo feature >> base.txt; :"]
timeout_sec = 30
[roles.reviewer]
cli = "sh"
args = ["-c", "echo '{\"verdict\":\"approve\",\"summary\":\"stand-in reviewer\"}'; :"]
timeout_sec = 30
TOML
mkrepo "$T/pg1" node
"$BIN" run --repo "$T/pg1" --request "Append feature" --pack "$T/auto-pack.toml" --config "$T/agents-full.toml" --db "$T/pg1.db" --story-id G-PG1 > "$T/pg1.out" 2>&1 || true
grep -q '"final_stage":"Done"' "$T/pg1.out" && echo "OK R5 plan gate: pack plan_gate_mode=auto used when --plan-gate omitted" || { echo "FAIL R5 pg1"; cat "$T/pg1.out"; exit 1; }
mkrepo "$T/pg2" node
"$BIN" run --repo "$T/pg2" --request "Append feature" --pack "$T/auto-pack.toml" --plan-gate human --config "$T/agents-full.toml" --db "$T/pg2.db" --story-id G-PG2 > "$T/pg2.out" 2>&1 || true
grep -q '"final_stage":"PlanGate"' "$T/pg2.out" && echo "OK R5 plan gate: explicit --plan-gate human overrides auto pack" || { echo "FAIL R5 pg2"; cat "$T/pg2.out"; exit 1; }
mkrepo "$T/pg3" node
"$BIN" run --repo "$T/pg3" --request "Append feature" --pack "$ROOT/packs/default.toml" --config "$T/agents-full.toml" --db "$T/pg3.db" --story-id G-PG3 > "$T/pg3.out" 2>&1 || true
grep -q '"final_stage":"PlanGate"' "$T/pg3.out" && echo "OK R5 plan gate: default human pack pauses at PlanGate without flag" || { echo "FAIL R5 pg3"; cat "$T/pg3.out"; exit 1; }
mkrepo "$T/pg4" node
"$BIN" run --repo "$T/pg4" --request "Append feature" --pack "$ROOT/packs/default.toml" --plan-gate auto --config "$T/agents-full.toml" --db "$T/pg4.db" --story-id G-PG4 > "$T/pg4.out" 2>&1 || true
grep -q '"final_stage":"Done"' "$T/pg4.out" && echo "OK R5 plan gate: explicit --plan-gate auto overrides human pack" || { echo "FAIL R5 pg4"; cat "$T/pg4.out"; exit 1; }

# ---- R5 junk: untracked __pycache__ on main does not block the build
mkrepo "$T/junk" node
mkdir -p "$T/junk/__pycache__"; echo x > "$T/junk/__pycache__/m.cpython-312.pyc"
"$BIN" run --repo "$T/junk" --request "Append feature to base.txt" --plan-gate auto --pack "$ROOT/packs/default.toml" --config "$T/agents.toml" --db "$T/junk.db" --story-id G-JUNK > "$T/junk.out" 2>&1 || true
grep -q '"final_stage":"Done"' "$T/junk.out" && echo "OK R5 junk: untracked __pycache__ did not block build/merge" || { echo "FAIL R5 junk"; cat "$T/junk.out"; exit 1; }

echo "ALL ROUND-2/ROUND-3/ROUND-5 GUARD SMOKE CHECKS PASSED"
