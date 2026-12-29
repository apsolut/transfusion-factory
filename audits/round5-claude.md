# Round 5 audit: no blocking findings, but claim 2 (ledger safety) is only partly fixed

**How this was checked**
- I traced the full sources and the round-5 diff. I changed no files and ran no builds, tests or smoke scripts.
- **Trial evidence not reviewed:** access to `/workspace/factory-trials`, including `trial5-bloodstats.log` and `trial5b-resume.log`, was denied. I did not confirm any round-5 trial outcome.
- `/tmp/blood-factory-guard-smoke` was also blocked, so I read the smoke script but not its results.
- Findings that depend on git or SQLite file behaviour are inferred from the code and marked *(inferred)*.

## 1. Fix verification

| # | Claim | Status |
|---|---|---|
| 1 | CLI `resume` | **FIXED** |
| 2 | Ledger rollback safety and concurrent edits | **PARTIAL** |
| 3 | `run` follows the pack's `plan_gate_mode` | **FIXED** |
| 4 | Canonical paths, Python leftovers, rollback on SQLite error | **FIXED** (side effect in N1) |

### Claim 1: FIXED
All references are to `autonomous.blood` unless noted.
- **CLI wiring:** `main.blood:346-400`.
- **Stage and gates:** requires `Build`, G0–G2 and plan approval (`:1557`). This is slightly stricter than MCP (`mcp.blood:573`).
- **Repo:** an unpinned story is refused (`:1572`), a different repo is refused (`:1579`), and a missing repo is refused (`:1583`). The build loop checks the pin again (`:600-606`).
- **Test command:** never empty (`:1590-1599`, `:619`).
- **Build-loop checks:** clean main (`:630`, `:995`) and reviewed tree (`:933`, `:955`) both apply.
- **After `unblock`:** counters reset to 0, so a resumed story gets a fresh set of attempts (`sdlc.blood`, `.Unblock`).

### Claim 2: PARTIAL
**Works:**
- Ledger files are backed up and restored around the reset (`:470-473`).
- Staged ledger files are unstaged before the merge (`:993`).
- A changed fingerprint skips the rollback, and a failed merged gate then ends `Failed` (`:483-489`, `:1145-1151`).

**Gaps:** "never deletes or overwrites" is too strong. See N2–N5.

### Claim 3: FIXED
- An omitted flag uses the pack, an explicit flag overrides it, and an invalid value fails (`main.blood:194-201`).
- MCP still refuses `human` by default (`mcp.blood:490`, `:671`; `main.blood:90`).

### Claim 4: FIXED
- **Paths:** `main.blood:183-187`, `:381-385`; `mcp.blood:325`, `:594`; `autonomous.blood:255-261`.
- **Python leftovers:** ignored only when untracked (`autonomous.blood:513`).
- **SQLite errors after the merge:** all three writes trigger the guarded rollback (`:1058`, `:1089`, `:1136`).

## 2. BLOCKING findings

None.

## 3. NON-BLOCKING findings

### Fix first

**N1. A rolled-back story can still be marked `Done` over MCP (new in round 5).**
- The passing `MERGED_TEST_GATE` row is written at `:1064`. If the later `Done` write fails, main is rolled back (`:1138`), but that row stays and the story remains in `Build`.
- `ledger_has_computed_merged_pass` accepts any past passing row. `factory_review_submit approve` (`mcp.blood:719-730`) would then mark the story `Done` with nothing merged.
- In round 4 this error left the merge in place, so the row was still true.
- I rate it non-blocking because it needs a SQLite failure between two consecutive writes, followed by an approve call. The code had also passed its tests and review.
- **Fix:** store the merge SHA in the gate row and require it to be an ancestor of `HEAD` on approve. Accept only the latest row.

**N2. Ledger writes after a restore can be lost *(inferred)*.**
- If the reset replaces the ledger file, the open SQLite connection still points at the old, unlinked file. The restore creates a new one.
- The next write, such as `Failed` at `:1149`, may never reach the file on disk.
- This can happen if the ledger is staged during the merged gate, because the fingerprint skips ledger paths (`:450`). It can also happen when only the `.db` file is tracked (N3).
- The first r5 ledger test reopens the file but writes nothing after the rollback. The second reads only through the original connection.
- The `ledger` smoke check does not reach the restore path, because the ledger is unstaged first.
- **Fix:** use `git reset --keep`, or refuse to build while the ledger is tracked.

**N3. A committed ledger still breaks builds.**
- **All ledger files committed:** round-4 N2 is not fixed. `main_tree_clean` still trims the line before removing 3 characters (`:500-511`), so ` M .blood-factory.db-wal` is not recognised.
  - Each build is refused as dirty, and committing again does not help because `resume` writes to the ledger before the check (`:627`).
  - Following the "stash" hint would revert the ledger.
- **Only the `.db` committed (new) *(inferred)*:** `git rm --cached` also removes it from the index when it is tracked in `HEAD` (`:531`).
  - Git refuses to merge when the index differs from `HEAD`, so an approved story ends in terminal `Failed`.
- **Fix:** parse the untrimmed line. Unstage with `git reset -- <file>`, and refuse a tracked ledger early with a `git rm --cached` plus `.gitignore` hint.

**N4. The backup is not checked before the reset.**
- Copy errors are ignored (`:356`) and the reset runs anyway.
- The backup folder is deleted even after `RESTORE FAILED` (`:383`), which could remove the last good copy, for example on a full disk.
- **Fix:** compare digests before the reset, and keep the backup if the restore fails.

### Other new or remaining issues

- **N5. Some concurrent edits are still unprotected.**
  - A failed merge calls `rollback_main` without the fingerprint guard (`:1023`).
  - Edits made between the clean check (`:995`) and the fingerprint (`:1037`) become part of the baseline.
  - In both cases `reset --hard` can wipe edits to tracked files. The window is normally short, up to the 30 s merge timeout.
- **N6. Test output can disable the rollback.** If the merged test creates any untracked, non-ignored file such as `.coverage` or `dist/`, the fingerprint changes and a broken merge stays on main. `reset --hard` would not delete such files, so only tracked changes and `HEAD` need to block it.
- **N7. The current directory can now decide the plan gate.** Without `--pack`, `run` loads `packs/default.toml` from the working directory (`main.blood:74`). Running inside a target repo whose pack says `auto` skips human approval, where round 4 defaulted to `human`. The mode is logged. **Fix:** require an explicit `--pack` or `--plan-gate` for `auto`.
- **N8. A custom `--db` in the repo root makes main dirty.** Only `.blood-factory.db*` is ignored (`:410`), so `--db <repo>/factory.db` blocks builds unless it is gitignored.
- **N9. `resume --test-cmd` is permanent.** It overwrites the stored command (`:627`), even if the build is then refused as dirty.
- **N10. `resume` leaves a thin trail.** Refusals made before the build loop are not written to the ledger, unlike MCP refusals. They also exit 0.
- **N11. No per-story lock.** `resume` can delete the worktree of a build already running for the same story (`:651`). The tree checks still stop unreviewed code from merging.
- **N12. Test gap.** Only the first of the three SQLite-error branches is tested.
- **N13. Still open from round 4:**
  - Changed trees are committed before being refused.
  - Coder intermediate commits enter history unreviewed.
  - Large file lists may exceed the argument limit.
  - The reviewer prompt still says "Binary files differ" (`agents.blood:463`).

## 4. README accuracy

**Correct:** 36 tests, 12 MCP tools, six modes, the plan-gate rules (line 91) and the `resume` guards (lines 108–116).

| Line | Problem |
|---|---|
| **5** | "Rolls back on a failed merged test gate" omits the skipped-rollback case. |
| **54** | A stale pass can satisfy this check after a rollback (N1). |
| **57** | Ledger files are not ignored once tracked and modified (N3). The retry advice omits `resume`. |
| **58** | "Neither breaks the merge" is wrong for a ledger tracked in `HEAD` (N3). "Restored byte-for-byte" omits failed backups and later writes (N2, N4). "Whatever `--db` path" omits N8. |
| **59** | Says the story ends `Failed` after a ledger error. It actually stays in `Build` (`:1061`, `:1092`, `:1140`). |
| **62** | "Refuses to commit" is wrong: it commits, then refuses to merge. The "merged tree" is never compared. |
| **108** | Does not say `--test-cmd` replaces the stored command (N9). |
| **202** | Says a *merge* into a dirty main was refused. The smoke test shows the *build* being refused. |
| **210** | Mentions only tracked files. Untracked test output also skips the rollback (N6). |

The trial table (lines 191–198) has no round-5 entry.

## Conclusion

I found no realistic path to `Done` without passing tests and an approving review, and no way around the `resume` guards. N1 is the one path to a false `Done`, and it depends on a rare database failure. Fix N1 first, then N2–N4 together, since all three concern the ledger during rollback.

VERDICT: PASS
