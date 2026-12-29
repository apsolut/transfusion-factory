# Round 3 verdict: FAIL (2 blocking findings)

All five Round 2 defects are fixed as reported. However, the new clean-`main` check trips on files the factory itself writes. Separately, nothing ties the reviewed code to the code that gets merged.

I changed no files and ran no builds or tests. Findings come from tracing the code, plus the trial ledgers, the git repos and the leftover output in `/tmp/blood-factory-guard-smoke`. I did not reproduce the new failure scenarios live.

## 1. Round 2 fixes

| # | Status | Evidence |
|---|---|---|
| **R2-1** Empty test command | **FIXED** | The build loop uses the argument, then the stored command, then `detect_test_cmd`, and fails if still empty (`autonomous.blood:302-316`). With nothing detected, the command is `exit 1` (`:64`). In the leftover guard DB, `G-R21-NODE` ran `npm test` in both gates, and `G-R21-BARE` ended `Blocked` with no passing gate. |
| **R2-2** Repo switch | **FIXED** (relative paths: N1) | Approval without a pinned repo is refused over MCP (`mcp.blood:468-478`) and CLI (`main.blood:253-262`). `factory_build_start` refuses a missing or different repo (`mcp.blood:584-598`), and so does the build loop (`autonomous.blood:292-301`). |
| **R2-3** Hidden code | **FIXED** as reported (see R3-2) | The diff is staged with `git add -A` and compared to the base SHA (`autonomous.blood:171-176`). Oversized or failed diffs are rejected (`:177-199`, `:502-512`). An empty base SHA fails the build (`:389-408`). |
| **R2-4** Rollback data loss | **FIXED** (small race: N2) | A dirty `main` is refused before merge (`autonomous.blood:224-229`, `:628-640`). Rollback checks the reset result and HEAD (`:210-221`). |
| **R2-5** Git timeouts | **FIXED** (ledger errors: N3) | Worktree add, add, commit and merge use `run_git_safe` (`autonomous.blood:352`, `602`, `607`, `654`). Merge errors roll back (`:655-667`), an add failure records `BuildFail` (`:353-373`), and a `defer` cleans up (`:321`). |

**Other claims:**
- **Confirmed:** the ledger migration (`ledger.blood:210-218`), the synced task row (`autonomous.blood:711-721`) and the matching version strings (`0.3.1`).
- **`timed_out`:** it is recorded, but inferred from `exit == -1` (`:450`, `:679`), so any I/O error is also labelled a timeout.
- **Asymmetric limits:** (3,2) gets safety and liveness checks. (2,4) gets conformance only (`sdlc_tests.blood:344-355`).

## 2. BLOCKING

### R3-1. The clean-`main` check fails on the factory's own files, and the story ends in terminal `Failed`
This is a regression from the R2-4 fix. There are two triggers:

- **Default database location:** without `--db`, `run` creates `${repo}/.blood-factory.db` inside the target repo (`main.blood:183-185`).
  - Nothing ignores or excludes that file, and the merge check counts untracked files (`autonomous.blood:225`).
  - Unless the user already gitignores it, **every default `run` that reaches the merge step is refused**, after all the agent calls have been paid for.
  - The trials did not expose this because their ledgers sit outside the repos.
- **Test leftovers:** `MERGED_TEST_GATE` runs directly in `main` (`:670`), and its output is never cleaned up.
  - `factory-trials/mdtodo` shows this now. It has untracked `__pycache__/*.pyc` files stamped 23:08:54, the same second as the Trial 2 merge.
  - The next story in that repo would be refused.

`BuildFail` is terminal (`sdlc.blood:331`), so the approved work cannot be retried under that story.

**Fix:**
- Move the default DB outside the work tree, or add it and `.factory-worktrees/` to `.git/info/exclude`.
- Run the merged gate in a temporary worktree, or remove only the files it created.
- Check for a dirty `main` before spending agent calls, and make this refusal retryable.

### R3-2. The merged code is never checked against the reviewed code
The reviewed tree is not recorded. After approval, the loop runs `git add -A` again (`autonomous.blood:602`), commits on whatever branch the worktree has checked out (`:607`), then merges `factory/<id>` by name (`:654`).

- **`Done` with nothing merged:**
  1. The coder runs `git checkout -b my-feature` in the worktree.
  2. The test gate and review pass on the real changes, but the commit lands on `my-feature`.
  3. Merging the unchanged `factory/<id>` prints "Already up to date" and exits 0.
  4. The merged gate passes on the old code, and the story is recorded as `Done`, `merged: true`.

  The prompt says not to commit (`agents.blood:454`), but does not forbid switching branches.
- **Unreviewed code merged:** anything written to the worktree during the review (up to 240 s) is staged and committed unseen. A watcher or dev server left running by the coder is enough. A pre-commit hook that rewrites files has the same effect.

I saw neither case in the trials.

**Fix:**
- Record `git write-tree` when the diff is collected.
- After the commit, require `factory/<id>^{tree}` to equal that tree.
- Reject an empty diff.
- After the merge, require HEAD to have moved.

## 3. NON-BLOCKING

- **N1. Relative repo paths:** MCP create stores `repo_path` as given (`mcp.blood:323-324`). A pinned `.` therefore means a different repo if the operator runs `approve --run-build` from another directory. Other relative paths put the worktree in the wrong place and end in `Failed`. Require absolute paths.
- **N2. Rollback race:** cleanliness is checked once, before a merged test that can run for 180 s. Edits made to `main` in that window are lost if the rollback runs.
- **N3. Ledger errors after merge:** a database error at `autonomous.blood:671-680` exits before the rollback at `:696`. A merge that failed its tests could stay on `main`. A CLI and an MCP server sharing one DB make a lock error possible.
- **N4. Coder failure is ignored:** the coder's exit code is only logged (`:423-424`). If the coder fails without changing anything, existing tests pass, and only the reviewer stands between an empty diff and `Done`.
- **N5. Text files can be hidden as binary:** a `-diff` or `binary` rule in `.gitattributes` makes git print only "Binary files differ". The marker is visible, but the content is not. Add `--text --no-ext-diff --no-textconv`, or reject such files.
- **N6. No CLI way to resume a build:** after `unblock`, or `approve` without `--run-build`, the story sits in `Build`. `approve --run-build` then refuses it, so only MCP `factory_build_start` can continue.
- **N7. No lock per story:** a second build of the same story deletes the first one's worktree (`:325`).
- **N8. Test gaps:** nothing covers the default DB path, two stories in one repo, a branch switch, changes during review, or a failed merged gate through the full loop.

## 4. README accuracy

**Correct:**
- There are 25 tests by count, 12 MCP tools, and 3 + 4 planted mutation bugs.
- The Trial 3C row matches its log, ledger and git history: `28f4118`, 11/11 tests in both gates, 68,359 ms.
- The guard results on line 179 that I checked match the leftover smoke output. I did not check the migration result there.

**Wrong or overstated:**

| Line | Problem |
|---|---|
| **5, 38-39** | The approve, merge, `Done` flow does not hold for the default `--db` location (R3-1) or after a branch switch (R3-2). |
| **55** | Says `__pycache__/` counts as dirty, but not that the factory's own merged test creates it. |
| **57** | "Reviewer sees the committed change set" and "the reviewed diff equals the committed diff" are not enforced (R3-2). |
| **86** | Omits that `--db` defaults to a file inside the target repo, which blocks the merge. |
| **185** | Says only binary files are shown as a marker. Text files marked `-diff` are too (N5). |
| **186** | Blames uncommitted or untracked files in general, without saying the factory can create them. |
| **189** | "Cleaned up on the next run" is misleading. `run` refuses an existing story ID (`autonomous.blood:753-755`), so only a `factory_build_start` retry of the same story cleans it up. |

## Conclusion

Fix **R3-1** first, because it breaks the default `run` command. **R3-2** needs only a few git checks, and it closes the remaining route to a false `Done`.

VERDICT: FAIL
