You are an independent adversarial auditor for the Blood-language software factory at /workspace/blood-factory (sources in src/, README.md, scripts/mcp_smoke.sh, scripts/guard_smoke.sh, packs/, factory.toml). Trial repos and logs are in /workspace/factory-trials/ (logs/trial3c-bloodstats.log is the post-fix regression trial).

STRICT RULES: READ-ONLY. Do not modify, create, or delete any file in /workspace/blood-factory or /workspace/factory-trials. Do not run builds. You may read files and query SQLite databases read-only (e.g. python sqlite3 with ?mode=ro). You may run harmless read-only shell commands (git log/status, grep).

Context: Round 2 (audits/round2-claude.md, audits/round2-agy.md) found 5 blocking issues. The developer claims to have fixed them:
- R2-1: `approve --run-build` on MCP-created stories ran an empty test_cmd (sh -c "" passes). Claimed fix: run_story_build_loop resolves an empty test_cmd from the stored command or detect_test_cmd and fails closed if still empty.
- R2-2: factory_build_start let the caller change repo_path after approval. Claimed fix: repo_path must be pinned before PlanGate (MCP factory_plan_approve and CLI approve refuse otherwise); build_start refuses stories without a pinned repo and refuses any repo_path differing from the stored one; run_story_build_loop refuses a repo differing from the pinned one.
- R2-3: reviewer could miss code (untracked files cut at head -n 200, silent skips). Claimed fix: review diff = `git add -A` then `git diff --cached --no-renames <base_sha>`; oversized (>24 KB) or failed diffs are rejected as incomplete instead of trimmed; empty base SHA fails the build; reviewer prompt updated.
- R2-4: rollback `git reset --hard` could wipe uncommitted work. Claimed fix: refuse to merge into a dirty main (git status --porcelain --untracked-files=all must succeed and be empty); rollback checks reset result and HEAD == main_before.
- R2-5: bare `?` on git worktree add/add/commit/merge with timeouts skipped cleanup/failure counting/rollback. Claimed fix: those calls use run_git_safe; merge errors abort+reset+verify; worktree add failure records BuildFail; a defer cleans the worktree on every exit path.
Also claimed: ledger migration adds stories.max_review_rejections if missing; timed_out flag recorded; stale task row synced; asymmetric-limits (3,2)/(2,4) model check added; version strings aligned.

Tasks:
1. Verify each of R2-1..R2-5 is actually fixed, citing file:line. Mark each FIXED / PARTIAL / NOT FIXED.
2. Find any NEW blocking issues introduced by the fixes or previously missed (security bypasses, ways to reach Done without real tests or review, data loss, crashes, stuck states).
3. Check README.md accuracy against the code; list any wrong or overstated claims with line numbers.
4. Classify each finding as BLOCKING or NON-BLOCKING.

Output a markdown report. End with exactly one final line: `VERDICT: PASS` or `VERDICT: FAIL` (FAIL if any blocking finding remains).
