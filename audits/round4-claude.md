# Round 4 audit: both round-3 blockers are fixed, no blocking findings

I changed no files and ran no builds, tests or smoke scripts. Evidence comes from:
- tracing the code
- diffing against `/workspace/blood-factory-src-backup-r3`
- the trial ledgers and git repos
- the leftover `/tmp/blood-factory-guard-smoke` output, dated 23:52–23:54, after the last `autonomous.blood` edit at 23:51

I did not reproduce the failure scenarios below live.

## 1. Fix verification

### R3-1, clean-`main` check: **FIXED** (edge cases in N1 and N2)
- **Own files ignored:** `main_tree_clean` skips paths starting with `.blood-factory.db` or `.factory-worktrees` (`autonomous.blood:236-259`).
- **Early check:** a dirty `main` is refused before any coder or reviewer call (`:357-376`). G0–G2 agent calls have already run by then.
- **Retryable:** both the early and pre-merge refusals leave the story in `Build` (`:360-375`, `:722-733`).
- **Evidence:** the `defaultdb` smoke repo reached `Done` with merge `366b461`, while `?? .blood-factory.db` was still untracked. `G-DIRTY` stayed in `Build` with a recorded refusal.

### R3-2, reviewed code equals merged code: **FIXED** (edge cases in N3–N5)

| Claim | Evidence in `autonomous.blood` |
|---|---|
| Tree recorded at review | `:182-186`, `:551` |
| Changed tree never merged | `:657-661`, `:688-704` |
| Branch switch or detached HEAD handled | `:663-672` |
| Branch tree must equal reviewed tree | `:681-687`; also catches commit hooks that rewrite files |
| Empty change set rejected | `:208-212`, `:557-567` |
| `Done` requires HEAD to move | `:775-788` |
| Diff flags added | `:177-178` |

- **Evidence:** in the `branch` smoke repo, the coder's side-branch change was merged into `main` (`5407335`).
- **`--text` is safe on binary content:** Blood's process capture decodes output lossily, so non-UTF-8 content should not crash the build.

### Round-2 fixes: all still hold

| # | Evidence |
|---|---|
| R2-1 | `autonomous.blood:335-349`, `:64` |
| R2-2 | `mcp.blood:468-478`, `:584-598`; `main.blood:257-262`; `autonomous.blood:324-334` |
| R2-3 | `autonomous.blood:168-215`, `:441-462` |
| R2-4 | `autonomous.blood:219-230`, `:722-745` |
| R2-5 | `autonomous.blood:354`, `:406-427`, `:657-680`, `:747-760` |

## 2. BLOCKING findings

None.

## 3. NON-BLOCKING findings

### Introduced by the round-3 fixes

**N1. A staged ledger can be deleted by the rollback. Fix this first.**
- The check ignores the ledger in any git state, not only when untracked.
- If the operator has staged `.blood-factory.db` without committing it, the status is `A ` or `AM`, and the check passes.
- `git merge` should then refuse because the index differs from HEAD. `rollback_main` runs `git reset --hard` (`:224`), which deletes staged files that are not in the target commit. That would remove the live ledger.
- I rate it non-blocking because the ledger must be staged, uncommitted, and the only dirt on `main`.
- **Fix:** ignore only `??` entries.

**N2. A committed ledger is not ignored.**
- Each status line is trimmed before 3 characters are removed (`:241-251`). ` M .blood-factory.db` therefore becomes `blood-factory.db` and no longer matches.
- Once the ledger is committed (for example with `git add -A && git commit`), later builds are refused whenever it has changed.
- It fails safely, but the "commit, stash, or remove" hint does not help. Following it with `git stash -u` or `git clean -fd` would remove an untracked ledger.
- The prefix match is also too broad: `.blood-factory.db.notes` would be ignored.
- **Fix:** parse the untrimmed line, match exact names, and suggest `git rm --cached` plus `.gitignore`.

**N3. A changed tree is committed before it is refused.**
- The commit at `:676-680` runs before the `tree_changed` check at `:688`. Unreviewed content can stay on `factory/<id>`, though it is never merged.
- The story then ends in terminal `Failed`, while the hint says "Retry the build" (`:693`).

**N4. The merged tree is not compared with the reviewed tree.**
- Only the branch tree is checked. If `main` moved during the build, the merge result differs from what was reviewed. That is normal git behaviour, and the merged test gate still runs on it.

**N5. The coder's intermediate commits enter `main` unreviewed.**
- The reviewer sees only the net diff. In the `branch` smoke repo, the coder's own commit `a470514 side` is in `main`'s history.
- A secret added in one commit and removed in the next would stay in history unseen.
- **Fix:** squash onto the base SHA with `git commit-tree`.

**N6. The reviewer prompt is out of date.**
- It still says binaries appear as "Binary files differ" (`agents.blood:463`). The comment at `autonomous.blood:165-166` has the same error.

**N7. Test gaps.**
- The `emptydiff` smoke check never reaches the empty-diff rule. Its ledger shows three `TEST_GATE` failures and no review. The unit test does cover the rule (`guard_tests.blood:250-254`).
- Nothing tests a worktree change during review, the later pre-merge dirty check, or a staged or committed ledger.
- No trial with a real coder and reviewer has run since the round-3 fixes.

### Already present

- **N8. Large repos probably cannot pass G0.** The full `git ls-files` output goes into one command-line argument (`autonomous.blood:853`, `agents.blood:141`, `:401`). Linux limits a single argument to 128 KiB, so a few thousand files would end in `Blocked`.
- **N9. Rollback can drop commits, not only edits.** `reset --hard` also removes commits made on `main` during the merged test. If another process merged a story in that window, that story stays `Done` with its code gone from the branch.
- **N10. Merges go to whatever is checked out.** The code never checks that the branch is `main`, or that HEAD is attached (`:747`).
- **N11. Smaller items from round 3 still apply:**
  - There is no per-story lock.
  - A ledger error after the merge skips the rollback.
  - `run` ignores the pack's `plan_gate_mode` (`main.blood:147`).
  - The CLI exits 0 on refusals.
  - The `tasks` row can say `Done` when the story does not.

## 4. README accuracy

**Correct:** 27 tests, 12 MCP tools, 3 + 4 planted mutation bugs, and the trial outcomes I checked against the ledgers. The limitations on lines 187, 188, 190 and 195 are also accurate.

| Line | Problem |
|---|---|
| **5, 38, 55** | "`main`" means whatever is checked out (N10). |
| **52, 115** | `approve` through `factory_review_submit` is effectively unreachable, because a passing merged gate moves the story straight to `Done`. |
| **55** | The ledger is not ignored once committed and modified (N2), and ignoring it when staged is unsafe (N1). |
| **57, 185** | "24 KB" is 24,000 bytes, including the status and file-list headers. |
| **58** | "== merged tree" is not checked (N4). "Refuses to commit" is wrong: it commits, then refuses to merge (N3). |
| **151** | Does not say that `run` ignores `plan_gate_mode`. |
| **161** | "Conformance replay" is overstated: 9 of 14 actions call `sdlc_step` itself (`sdlc.blood:646-651`). |
| **180** | Says the *merge* into a dirty `main` was refused. The current smoke test shows the *build* being refused earlier. |
| **189** | Mentions lost edits, but not lost commits (N9). |

## Conclusion

I found no realistic way to reach `Done` without a passing test gate, an approving review and a real merge. N1 and N2 share one small fix in `main_tree_clean` and should be done next, because N1 can destroy the audit ledger.

VERDICT: PASS
