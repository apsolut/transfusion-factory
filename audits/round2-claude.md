# Round 2 verdict: FAIL (5 blocking findings)

Most Round 1 fixes are real. B1, B3, B4/B11, B5, B8 and B10 are closed. B2, B6, B7 and B9 are only partly fixed, and one hole sits in the documented operator flow.

I changed no files. I opened the DBs in read-only immutable mode, and did not run `blood test`, the smoke script or any exploit. The findings come from tracing the code, except where I cite DB or git evidence.

## Round 1 findings

| # | Status | Evidence |
|---|---|---|
| B1 | **Fixed** | Human actor is refused over MCP by default (`mcp.blood:473`, `630`), and so is weakening human to auto (`300`). `pack_path` is gone (`24-30`). The CLI rejects an invalid `--actor` (`main.blood:241-244`, `294-297`). |
| B2 | **Partial** | The command and config arguments are gone (`mcp.blood:85-88`). See R2-2. |
| B3 | **Fixed** | Approval needs a computed `MERGED_TEST_GATE` pass (`mcp.blood:678`, `ledger.blood:464-472`). |
| B4, B11 | **Fixed** | The combined limit matches in `sdlc.blood:299-300`, `311-312`, `635-636`, `667-682` and `autonomous.blood:225-226`. |
| B5 | **Fixed** | `record_gate_refusal` sends `GateFail` on G0, G1 and G2 (`mcp.blood:193-202`). Only G0 is tested. |
| B6 | **Partial** | Coder commits now show up (`autonomous.blood:137`, `265`). See R2-3. |
| B7 | **Partial** | The rollback exists (`autonomous.blood:541-549`). See R2-4 and R2-5. |
| B8 | **Fixed** | IDs are validated at `mcp.blood:276` and `autonomous.blood:190`, `592`. Commit and merge use `Command.args` (`459-466`, `490-497`). |
| B9 | **Partial** | Shell and agent timeouts are caught, but direct git calls are not. See R2-5. |
| B10 | **Fixed** | `run` refuses an existing ID (`autonomous.blood:595-597`), and so does MCP create (`mcp.blood:288`). |

## BLOCKING

**R2-1. `approve --run-build` runs an empty test command on MCP-created stories, and it always passes.**
- MCP create stores `test_cmd` as `""` (`mcp.blood:324`).
- The CLI passes that value straight to the build loop (`main.blood:264`), which has no empty check or auto-detection (`autonomous.blood:298`, `515`).
- `sh -c ""` exits 0 (I ran it). `TEST_GATE` and `MERGED_TEST_GATE` are therefore both recorded as passing `computed` evidence with no test run.
- This is the normal path: the MCP refusal sends the operator to `approve` (`mcp.blood:476`), and `README.md:87` documents `--run-build`.
- **Fix:** resolve the command inside `run_story_build_loop`, and fail if it is still empty.

**R2-2. An MCP caller can switch repositories after human approval.**
- `factory_build_start` prefers the caller's `repo_path` over the stored one, with no comparison (`mcp.blood:563-569`). It then overwrites the stored value (`autonomous.blood:210`).
- A plan approved for repo A can therefore be built in, and merged into, repo B.
- The test command is detected from that repo (`mcp.blood:580`). A `package.json` with `"test": "true"` brings back caller-controlled tests, although the reviewer still runs.
- **Fix:** refuse any `repo_path` that differs from the stored one, and require one before PlanGate.

**R2-3. Code can still be hidden from the reviewer without any marker.**
- Untracked files are cut by `head -n 200` with no truncation notice (`autonomous.blood:140`). Line 201 onward of a new file is merged unseen.
- `node_modules/*`, `.blood/*`, `*.db`, `*.so` and `*.o` are skipped silently. If not gitignored, `git add -A` still commits them (`:449`). At best they appear as a name in `git status`.
- The prompt says "all available context" is provided and calls this the "Actual git diff & new files" (`agents.blood:459`, `463`). README line 178 discloses the cap to users, but the reviewer is not told.
- The 24 KB cut does add a marker, so that part is fixed.
- **Fix:** run `git add -A`, then `git diff --cached <base_sha>`. Mark every omission, and reject or split oversized diffs.

**R2-4. The new rollback can destroy the user's uncommitted work.**
- Nothing checks that the main checkout is clean before merging (`autonomous.blood:486-497`).
- Git allows a merge when the dirty tracked files don't overlap with it. If the merged tests then fail, `git reset --hard` (`:544`) wipes those edits.
- The reset result is also discarded (`:542`), so a failed rollback goes unreported.
- **Fix:** refuse to merge into a dirty tree, and check that HEAD equals `main_before` after the reset.

**R2-5. Git timeouts still skip cleanup, failure counting and rollback.**
- `git worktree add`, `add`, `commit` and `merge` use a bare `?` with a 30-second limit (`autonomous.blood:240-247`, `447-454`, `459-466`, `490-497`).
- A pre-commit hook that runs longer than 30 seconds exits the function. The worktree leaks until the next build, no failure is counted, and the story stays in `Build` while its task says `Done`.
- A slow post-merge hook is worse: the merge commit can already be on main, with no merged test and no rollback.
- This contradicts `README.md:55` and the comment at `autonomous.blood:562`.
- I inferred that `run_status` raises on timeout from the project's own handler (`agents.blood:162-165`).
- **Fix:** route these calls through a catching helper. On a merge error, abort and reset.

## NON-BLOCKING

- **No DB migration:** the DBs for trials 1–4 lack `max_review_rejections`, and `CREATE TABLE IF NOT EXISTS` won't add it (`ledger.blood:149-170`). The current binary should fail on them, so the Blocked trial 4 story can't be unblocked with it.
- **Verification uses equal limits only:** every SDLC model sets both limits to 3 (`sdlc_tests.blood:6`, `88`). Unequal limits look correct by reading, but are not model-checked.
- **Missing tests:** the build loop, rollback, timeout, repo switch and `approve --run-build` paths have no unit test. The smoke script covers only the successful build path.
- **Stale guidance:** two messages still suggest MCP `actor='human'` (`sdlc.blood:182`, `autonomous.blood:861`).
- **Custom test command lost:** if `run --test-cmd X` pauses at PlanGate, a later MCP build ignores X (`mcp.blood:577-581`).
- **Empty base SHA:** if `git rev-parse` fails, the review falls back to a plain `git diff` (`autonomous.blood:265-266`). It should stop instead.
- **Stale task row:** if the story blocks before the engine's own limit, the task stays in `Coding` with its lock held.

## README accuracy

**Correct:**
- All five trial rows match the DBs and logs, and the three repos' git histories show the four merges.
- **TRIAL-3B is genuine:** both gates ran `BLOOD_NO_VERDICT_CACHE=1 blood test` with `executed=7 passed=7` and no cached results. The run took 66,435 ms and merged as `2457a49`.
- There are 19 tests and 12 MCP tools, as claimed. I counted the tests but did not run them.

**Wrong or overstated:**
- **Line 55:** the timeout and "never leak worktrees" claim is false (R2-5), and "rollback-safe" is unsafe on a dirty tree (R2-4).
- **Line 51:** the "never caller-supplied" claim is undermined by the repo switch (R2-2).
- **Line 53:** says only test execution writes `computed`, but `--review-cmd` reviews do too (`autonomous.blood:363`). The smoke DB has such a row.
- **Line 82:** auto-detection does not apply to `approve --run-build` (R2-1).
- **Line 178:** says binaries are listed as skipped, but `*.so`, `*.o` and `*.db` are dropped silently.

## Final verdict: **FAIL**

Blocking: **R2-1, R2-2, R2-3, R2-4 and R2-5**. Fix R2-1 first, because the documented operator flow can reach `Done` with no tests run. R2-4 comes next, because it can permanently lose a user's work.
