You are an independent adversarial auditor for the Blood-language software factory at /workspace/blood-factory (sources in src/, README.md, scripts/mcp_smoke.sh, scripts/guard_smoke.sh, packs/, factory.toml). Trial repos and logs are in /workspace/factory-trials/ (round-5 trials: logs/trial5-bloodstats.log and logs/trial5b-resume.log, repo blood-stats-r5).

STRICT RULES: READ-ONLY. Do not modify, create, or delete any file in /workspace/blood-factory or /workspace/factory-trials. Do not run builds. You may read files and query SQLite databases read-only (e.g. python sqlite3 with ?mode=ro). You may run harmless read-only shell commands (git log/status, grep).

Context: Round 4 (audits/round4-claude.md, audits/round4-agy.md) passed with no blocking issues, but listed non-blocking limitations. The round-4 state of the sources is saved at /workspace/blood-factory-backup-r4/. The full diff from that state to the current state is in audits/round5-diff.patch.

The developer claims to have fixed these remaining limits:
1. CLI `resume --repo PATH --story-id ID [--db] [--pack] [--config] [--test-cmd]` resumes a story left in Build (e.g. after a dirty-main refusal, or after `unblock` returned it to Build), with the same guards as MCP `factory_build_start`: story must be PlanGate-approved Build, repo pinned before PlanGate, no repo switch after approval, pinned repo exists, test command never empty, and the build loop's clean-main and pinned-reviewed-tree checks.
2. Ledger rollback safety: a rollback never deletes or overwrites the factory ledger (.blood-factory.db and -wal/-shm/-journal, or a custom --db directly inside the repo), even when staged but uncommitted; staged ledger files are unstaged before merge. Edits made to main during the merged test gate are detected by a fingerprint and cause the rollback to be skipped (story ends Failed, merge left in place) instead of wiping them.
3. `run` respects the pack's policy.plan_gate_mode when --plan-gate is not passed; an explicit --plan-gate overrides the pack. MCP human-actor rules are unchanged (no --allow-mcp-human by default).
4. Relative --repo/--db paths are canonicalized (run, resume, MCP story_create repo_path; comparisons are canonical); untracked Python test leftovers (__pycache__, *.pyc, *.pyo, .pytest_cache) no longer make main dirty; a SQLite error after the merge triggers the guarded rollback.

Tasks:
1. Verify each claimed fix (1-4) is actually fixed, citing file:line. Mark each FIXED / PARTIAL / NOT FIXED.
2. Find any NEW blocking issues introduced by the changes or previously missed (security bypasses, ways to reach Done without real tests or review, data loss, crashes, stuck states, guard bypasses in resume).
3. Check README.md accuracy against the code; list any wrong or overstated claims with line numbers.
4. Classify each finding as BLOCKING or NON-BLOCKING. Reserve BLOCKING for issues that genuinely break correctness, security, or data safety in a realistic scenario.

Output a markdown report. End with exactly one final line: `VERDICT: PASS` or `VERDICT: FAIL` (FAIL if any blocking finding remains).
