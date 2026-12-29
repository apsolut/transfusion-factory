You are an independent adversarial auditor for the Blood-language software factory at /workspace/blood-factory (sources in src/, README.md, scripts/mcp_smoke.sh, scripts/guard_smoke.sh, packs/, factory.toml). Trial repos and logs are in /workspace/factory-trials/.

STRICT RULES: READ-ONLY. Do not modify, create, or delete any file in /workspace/blood-factory or /workspace/factory-trials. Do not run builds. You may read files and query SQLite databases read-only (e.g. python sqlite3 with ?mode=ro). You may run harmless read-only shell commands (git log/status, grep).

Context: In round 3 (audits/round3-claude.md, audits/round3-agy.md), both auditors confirmed that round-2 findings R2-1..R2-5 were fixed, but both reported two new blocking issues. The developer claims to have fixed them:
- Round-3 blocking issue 1 (Claude R3-1 / Agy NEW-1): the clean-main check counted the factory's own default ledger (.blood-factory.db inside the repo) as dirt, so a default `run` refused its own merge and ended in terminal Failed. Claimed fix: main_tree_clean ignores the factory's own .blood-factory.db* and .factory-worktrees artifacts; a dirty main is now also detected before the build starts; a dirty-main refusal leaves the story in Build so it can be retried, instead of terminal Failed.
- Round-3 blocking issue 2 (Claude R3-2 / Agy NEW-2): a story could reach Done without the reviewed code being merged (coder switched branches or detached HEAD, empty change set, or changes during review). Claimed fix: the factory records `git write-tree` when collecting the review diff; after approval it refuses to commit if the tree changed; if the worktree is not on factory/<id> it moves the reviewed tree onto that branch; it checks that factory/<id>^{tree} equals the reviewed tree; an empty change set is rejected; Done requires that main HEAD advanced. Also, the review diff now uses --text --no-ext-diff --no-textconv.

The source before these round-3 fixes is available for comparison at /workspace/blood-factory-src-backup-r3.

Tasks:
1. Verify both round-3 blocking fixes are actually fixed, citing file:line. Mark each FIXED / PARTIAL / NOT FIXED. Briefly confirm R2-1..R2-5 still hold.
2. Find any NEW blocking issues introduced by the fixes or previously missed (security bypasses, ways to reach Done without real tests or review, data loss, crashes, stuck states).
3. Check README.md accuracy against the code; list any wrong or overstated claims with line numbers.
4. Classify each finding as BLOCKING or NON-BLOCKING. Reserve BLOCKING for issues that genuinely break correctness, security, or data safety in a realistic scenario.

Output a markdown report. End with exactly one final line: `VERDICT: PASS` or `VERDICT: FAIL` (FAIL if any blocking finding remains).
