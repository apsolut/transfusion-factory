# Audit verdict: FAIL (11 blocking findings)

I read all the source, configs, logs, git histories and trial DBs without changing anything. I did not run `blood check`, `blood test`, the smoke script or any exploit. The bypasses below come from tracing the code, except where I cite DB or git evidence.

## Your four questions

| Question | Answer |
|---|---|
| 1. Are the gates enforced without bypass? | **No.** Stage order is enforced within a story. In MCP mode, though, the caller can pose as the human and choose the test and review commands. Autonomous mode has holes in failure limits, review and story re-runs. |
| 2. Are the tests really computed? | **Mostly.** The factory runs `sh -c <test_cmd>` itself and uses the exit code. But an MCP caller can set that command to `true`, and in trial 3 the pre-review gate executed zero tests. |
| 3. Are there real bugs? | **Yes**, including shell injection, broken merges left on main, and stuck stories. |
| 4. Is the README accurate? | **Not fully.** The trial table matches the DBs, but several enforcement claims are false. |

## BLOCKING

**B1. The MCP caller can approve as the human.**
- `actor` is a plain caller-supplied string (`src/mcp.blood:440-448`, and `608-615` for unblock).
- The refusal message even tells the agent to retry with `actor='human'` (`src/sdlc.blood:276`).
- A caller can also create the story with `plan_mode:"auto"`, overriding a pack set to `human` (`src/mcp.blood:301-310`), or supply its own `pack_path` (`278-299`).
- The CLI fails open: a mistyped `--actor` becomes Human (`src/main.blood:207`). The ledger always records `"actor":"human"`, even for `--actor agent` (`main.blood:223`).
- This contradicts README lines 86 and 91.

**B2. The MCP caller can choose the test and the reviewer.**
- `factory_build_start` accepts `test_cmd`, `worker_cmd`, `review_cmd` and `config_path` (`src/mcp.blood:546-569`).
- Passing `test_cmd:"true", review_cmd:"true"` reaches `Done`, with `TEST_GATE`, `REVIEW` and `MERGED_TEST_GATE` all recorded as `computed` (`src/autonomous.blood:297, 347-350, 469`).
- The shipped smoke test already uses a `grep` as its reviewer (`scripts/mcp_smoke.sh:44`).

**B3. `factory_review_submit` can mark a story `Done` with nothing merged.**
- Approval only needs any past passing `TEST_GATE` (`src/ledger.blood:449-457`). It then fires `BuildComplete` directly (`src/mcp.blood:656-670`).
- It checks neither the latest attempt nor a merge or `MERGED_TEST_GATE`.
- Sequence: tests pass, the reviewer rejects, the loop ends and deletes the worktree. After B4 or an unblock, `approve` gives `Done` with no code on main.

**B4. Three mixed failures do not block the story.**
- The build engine uses one shared retry budget (`src/autonomous.blood:215`), while the story counts test failures and review rejections separately (`src/sdlc.blood:296-312`).
- Two test failures plus one rejection end the engine as `Failed`, but the story stays in `Build`.
- It can then be rebuilt with a fresh budget, or closed through B3, with no human unblock.
- This contradicts README line 36. The two models are verified separately, so the proofs miss it.

**B5. MCP does not apply the "3 refusals -> Blocked" rule.**
- `src/mcp.blood` never sends `GateFail`, so G0, G1 and G2 can be retried without limit.
- README line 6 claims the "exact same" gates and refusal rules. The limitations section discloses only the G1 path check.

**B6. The reviewer may not see everything that gets merged.**
- The diff is plain `git diff` against the worktree's HEAD (`src/autonomous.blood:128-138`). If the coder commits despite the prompt, those changes disappear from the review but are still merged. Nothing checks for this.
- The diff is cut at 24,000 bytes and new files at 200 lines. Binaries, `*.db`, `*.so` and names containing spaces are skipped.
- `git add -A` then commits them anyway (`:433`). The prompt still calls it the "complete git diff" (`src/agents.blood:467`).

**B7. A failed merged test leaves broken code on main.**
- The merge happens first (`src/autonomous.blood:451`) and the tests run after (`:467`).
- On failure the story becomes `Failed`, but the merge is not reverted (`:491-500`). The report says `merged: false` although the merge commit is there.

**B8. Story IDs are not sanitised.**
- MCP only checks that the ID is non-empty (`src/mcp.blood:264`). The ID then goes into `sh -c` strings (`src/autonomous.blood:433, 451`).
- `x';touch${IFS}/tmp/p;'` is a valid git branch name; I confirmed that with `git check-ref-format`.
- An ID such as `../src` also builds a path that is passed to `remove_tree` before git validates anything (`:199, 203, 157`). I could not confirm whether `remove_tree` rejects `..`, so treat the deletion risk as likely, not proven.

**B9. Command timeouts skip cleanup and failure counting.**
- `run_shell_in` passes I/O errors straight up (`src/autonomous.blood:114-126`), and the test gate call does not catch them (`:285`).
- `run_agent` handles `TimedOut` as an `IoError` (`src/agents.blood:169-175`), so a test run over 180 seconds should abort the same way. I inferred this and did not run it.
- The result is a leaked worktree, no gate record, no failure counted, and a story stuck in `Build`. The comment at `:503` claims cleanup on every exit path.

**B10. Re-running a story ID bypasses the human unblock.**
- `run` never checks whether the story exists. It overwrites a `Blocked` or `Done` story and re-pins its pack (`src/autonomous.blood:533-541`, `src/ledger.blood:283-289`).
- Reaching Build again also force-deletes the old branch (`:204-211`).

**B11. The pack setting `max_review_rejections` does nothing.**
- It is parsed (`src/pack.blood:117-139`), but both entry points pass only `max_verify_failures` (`src/autonomous.blood:533`, `src/mcp.blood:311`).
- README line 134 documents it as policy. `max_failures` in `factory.toml` is also unused.

## NON-BLOCKING

- **Cached trial tests:** trial 3's `TEST_GATE` output is `executed=0 passed=5 cached=5`. The merged gate ran 4 and cached 1. The command really ran, but set `BLOOD_NO_VERDICT_CACHE=1` for gates.
- **Evidence labels can be forged:** callers can mark their own G0–G2, PlanGate and REVIEW claims as `computed` (`src/mcp.blood:178-183`). `mcp-smoke.db` has such a G1 row, and `src/mcp_tests.blood:60` asserts it. This does not open a gate.
- **The coder is not sandboxed:** it runs with `--dangerously-skip-permissions` (`factory.toml`), so the worktree separates files but does not contain the agent. It can also edit the tests or the test script.
- **Ignored coder failures:** a failed or timed-out coder still proceeds to the test gate (`src/autonomous.blood:268-273`).
- **Ledger timestamps are uptime, not dates:** trial values around 186,000,000 ms match this machine's uptime. They restart on reboot, so default `STORY-<ts>` IDs could collide.
- **Ledger consistency:** story and gate writes are not in a transaction. A task is marked `Done` before its commit and merge.
- **Verification is narrower than it sounds:** 9 of 14 spec actions call `sdlc_step` itself (`src/sdlc.blood:639-644`), so conformance is circular for those. `run_story_build_loop` has no unit test.
- **Trial coverage:** all three successful trials passed first time, so none exercised build retries, review rejection or human approval. `agents.blood` and `autonomous.blood` were modified after trial 1 finished, so that trial predates the current code.
- **Silent config fallback:** a wrong `--pack` or `--config` path falls back to defaults (`src/main.blood:67-78`, `src/agents.blood:119-130`).
- **Leftovers:** empty `.factory-worktrees/` directories and merged branches remain. `mdtodo` also has untracked `__pycache__`.
- **G1 path check missing over MCP:** already disclosed at README line 168.

## What held up

- The state machine refuses out-of-order stages.
- Autonomous runs always execute the test command themselves.
- Trial outcomes, attempts, times and test counts match the DBs, logs and git history. All three merges exist.
- Trial 4 was blocked after three G0 refusals and left the repo's tracked files untouched.
- There are 18 tests and 12 MCP tools, as claimed.

## Verdict: **FAIL**

Blocking: B1 to B11. Fix **B1, B2 and B3** first, because together they let one MCP client take a story to `Done` with no human, real test or independent review. **B8** comes next, because it allows command execution through a story ID.
