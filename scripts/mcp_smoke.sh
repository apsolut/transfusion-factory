#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/blood_factory"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/transfusion-mcp-smoke.XXXXXX")"
mkdir -p "$TMP_DIR/repo"
DB="$TMP_DIR/smoke.db"

git -C "$TMP_DIR/repo" init -q -b main
git -C "$TMP_DIR/repo" config user.email "smoke@blood-factory.local"
git -C "$TMP_DIR/repo" config user.name "Smoke Test"
printf 'export function add(a, b) { return a + b; }
' > "$TMP_DIR/repo/math.mjs"
printf 'import assert from "node:assert/strict"; import { add } from "./math.mjs"; assert.equal(add(2, 3), 5); console.log("math ok");
' > "$TMP_DIR/repo/math.test.mjs"
git -C "$TMP_DIR/repo" add -A
git -C "$TMP_DIR/repo" commit -q -m "initial"

OUT="$TMP_DIR/out.jsonl"
cat > "$TMP_DIR/worker.mjs" <<'WEOF'
import fs from "node:fs";
fs.appendFileSync("math.mjs", "export function mul(a, b) { return a * b; }\n");
fs.appendFileSync("math.test.mjs", "import { mul } from './math.mjs'; assert.equal(mul(3, 4), 12);\n");
WEOF
WORKER_CMD="node $TMP_DIR/worker.mjs"
REVIEW_CMD='grep -q "mul(a, b)" math.mjs && echo "approved"'

"$BIN" mcp --db "$DB" --pack "$ROOT/packs/default.toml" --allow-mcp-human --test-cmd "node math.test.mjs" --worker-cmd "$WORKER_CMD" --review-cmd "$REVIEW_CMD" > "$OUT" <<EOF
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"factory_pack_get","arguments":{}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"factory_story_create","arguments":{"id":"SMOKE-1","title":"Add mul()","description":"Add mul(a,b) to math.mjs","repo_path":"$TMP_DIR/repo"}}}
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"factory_build_start","arguments":{"story_id":"SMOKE-1"}}}
{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"SMOKE-1","actor":"human"}}}
{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"factory_discovery_submit","arguments":{"story_id":"SMOKE-1","acceptance_criteria":["mul(a,b) returns a*b"],"open_blocking_questions":[],"checklist":[{"id":"ac_testable","answer":"node math.test.mjs"},{"id":"scope_boundaries","answer":"math.mjs only"}]}}}
{"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"factory_reuse_audit_submit","arguments":{"story_id":"SMOKE-1","verdict":"extend","evidence_paths":["math.mjs"],"checklist":[{"id":"repo_searched","answer":"checked math.mjs"},{"id":"verdict_backed","answer":"math.mjs"}]}}}
{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"factory_architecture_submit","arguments":{"story_id":"SMOKE-1","chosen_option":"extend math.mjs","alternatives":["new file"],"tasks":["add mul","add test"],"checklist":[{"id":"alternatives_compared","answer":"2 options"},{"id":"tests_named","answer":"node math.test.mjs"},{"id":"rollback_considered","answer":"additive export"}]}}}
{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"SMOKE-1","actor":"agent"}}}
{"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"factory_plan_approve","arguments":{"story_id":"SMOKE-1","actor":"human"}}}
{"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"factory_review_submit","arguments":{"story_id":"SMOKE-1","verdict":"approve","summary":"premature"}}}
{"jsonrpc":"2.0","id":13,"method":"tools/call","params":{"name":"factory_review_submit","arguments":{"story_id":"SMOKE-1","verdict":"reject","summary":"r1"}}}
{"jsonrpc":"2.0","id":14,"method":"tools/call","params":{"name":"factory_review_submit","arguments":{"story_id":"SMOKE-1","verdict":"reject","summary":"r2"}}}
{"jsonrpc":"2.0","id":15,"method":"tools/call","params":{"name":"factory_review_submit","arguments":{"story_id":"SMOKE-1","verdict":"reject","summary":"r3"}}}
{"jsonrpc":"2.0","id":16,"method":"tools/call","params":{"name":"factory_story_unblock","arguments":{"story_id":"SMOKE-1","actor":"agent"}}}
{"jsonrpc":"2.0","id":17,"method":"tools/call","params":{"name":"factory_story_unblock","arguments":{"story_id":"SMOKE-1","actor":"human","note":"ready"}}}
{"jsonrpc":"2.0","id":18,"method":"tools/call","params":{"name":"factory_decision_add","arguments":{"title":"Export style","choice":"ESM","fallback":"CJS wrapper","affected_story_ids":["SMOKE-1"]}}}
{"jsonrpc":"2.0","id":19,"method":"tools/call","params":{"name":"factory_decision_add","arguments":{"title":"Export style v2","choice":"ESM named","fallback":"default export","supersedes":"D-1"}}}
{"jsonrpc":"2.0","id":20,"method":"tools/call","params":{"name":"factory_build_start","arguments":{"story_id":"SMOKE-1"}}}
{"jsonrpc":"2.0","id":21,"method":"tools/call","params":{"name":"factory_story_status","arguments":{"story_id":"SMOKE-1"}}}
{"jsonrpc":"2.0","id":22,"method":"tools/call","params":{"name":"factory_run_status","arguments":{"story_id":"SMOKE-1"}}}
{"jsonrpc":"2.0","id":23,"method":"tools/call","params":{"name":"factory_pack_get","arguments":{"story_id":"SMOKE-1"}}}
EOF

node -e '
const fs = require("node:fs");
const lines = fs.readFileSync(process.argv[1], "utf8").trim().split("\n").map(l => JSON.parse(l));
const byId = Object.fromEntries(lines.map(r => [r.id, r]));
const tools = byId[2].result.tools.map(t => t.name);
console.log("Tools (" + tools.length + "):", tools.join(", "));
if (tools.length !== 12) throw new Error("Expected 12 tools, got " + tools.length);
const checkErr = (id, substr) => {
  const txt = byId[id].result.content[0].text;
  if (!byId[id].result.isError || !txt.includes(substr)) throw new Error("id=" + id + " expected error containing " + substr + ", got: " + txt);
  console.log("  OK refusal id=" + id + ":", substr);
};
const checkOk = (id, substr) => {
  const txt = byId[id].result.content[0].text;
  if (byId[id].result.isError || !txt.includes(substr)) throw new Error("id=" + id + " expected ok containing " + substr + ", got: " + txt);
  console.log("  OK success id=" + id + ":", substr);
};
checkErr(5, "requires PlanGate-approved Build stage");
checkErr(6, "requires stage PlanGate");
checkOk(7, "\"stage\":\"ReuseAudit\"");
checkOk(8, "\"stage\":\"Architecture\"");
checkOk(9, "\"stage\":\"PlanGate\"");
checkErr(10, "agent cannot auto-approve");
checkOk(11, "\"stage\":\"Build\"");
checkErr(12, "no passing computed MERGED_TEST_GATE");
checkOk(15, "\"stage\":\"Blocked\"");
checkErr(16, "only a human can unblock");
checkOk(17, "\"stage\":\"Build\"");
checkOk(19, "\"flagged_stories\":[\"SMOKE-1\"]");
checkOk(20, "\"final_stage\":\"Done\"");
checkOk(21, "\"stage\":\"Done\"");
checkOk(22, "\"phase\":\"Done\"");
checkOk(23, "\"id\":\"default-sdlc\"");
console.log("ALL 12 HARDENED MCP TOOLS & REFUSALS VERIFIED!");
' "$OUT"

node "$TMP_DIR/repo/math.test.mjs"
