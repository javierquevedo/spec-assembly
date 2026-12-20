# Resumable local checks

Use Node.js 22+ on macOS or Linux, Git and npm in a trusted, non-empty
repository. No installation or dependencies. Use the actual absolute checkout
path below. The alias is optional and lasts for the shell session.

```sh
alias factory='node /absolute/path/to/spec-assembly/cli/factory.mjs'
factory inspect
# On feature/division, after planning and before checks
factory init division --mode full --owner coordinator --design D1 --plan P1 --require test,lint,build,AC1
factory status
# Only after the user approves these exact revisions
factory record approve design D1
factory record approve plan P1
factory record scope src/division.ts src/division.test.ts .spec-assembly/features/division/brief.md
factory verify test
factory verify lint
factory verify build
factory record manual AC1 passed brief-AC1
factory resume --json
# After the coordinator independently reviews and stages the intended files
factory preflight
```

## Operating contract

- Inspect the target branch, local changes, project instructions, remote PR and
  brief first. Use a fresh feature branch from the intended base. The run ID
  matches the branch suffix (1–64 lowercase letters, digits, hyphens or
  underscores, first character alphanumeric). One run per ID per worktree.
  Use `--id division` to diagnose a branch mismatch.
- Modes are fast, standard, full and critical. Declare all required checks up
  front. IDs like AC1 are manual. Other IDs are exact npm script names.
  Use manual IDs for other tools and inspect their outcomes independently.
  Include independent review when required. Use short non-sensitive identifiers
  for owners, evidence references and decision reasons. Keep explanations,
  observed results and approvals in the portable brief or allowed chat record.
- Use `record revise plan P2` or `record revise design D2` before recording
  changed approvals. For a genuinely exempt decision use
  `record exempt design D1 typo-only` and document why. Never exempt a
  required approval. The CLI records coordinator attestations. It cannot
  authenticate the user or establish that a declared list covers project policy.
- Scope is an explicit replacement list of repository-relative file paths.
  Include both sides of renames. Material scope changes also require revising
  the affected decisions. Freeze tracked documentation before final verification.
  Any file edits including brief edits invalidate previous results. Keep late
  evidence in the local record and final report or reverify the final tree.
- Verify runs the explicitly named npm script including its normal lifecycle
  hooks. Inspect scripts first. No command is inferred from state. Output is
  live and never stored. With `--json`, script output goes to stderr. Exit 0
  means the requested operation succeeded, 1 means blocked or failed verification,
  2 means invalid input, state or environment. Only successful preflight
  evaluates readiness as an exit code. Status and resume are read-only.
- Preflight checks current HEAD, feature branch, approved decisions, all declared
  evidence, a nonempty staged subset of scope and no remaining edits. It covers
  the current uncommitted change only. It samples visible file contents and modes
  at check boundaries. Ignored files, external services, environment changes and
  edits reverted during a check are outside coverage. Use a quiet worktree and
  rerun checks after changing external inputs. Submodules and sparse indexes are
  unsupported. Treat Git metadata as trusted local state.
- Always review staged contents, secrets, remote base, PR head, CI and Git
  permissions separately. No CLI command stages, commits, pushes or opens a PR.
  After a Git operation or HEAD change reconcile local and remote state manually.
  Never repeat a publication action from a saved instruction. For a subsequent
  change with a different base, use a fresh worktree and carry unresolved
  failures and approvals forward in the brief.

## Recovery

Run `factory resume` from a new chat. Read the brief, confirm no orphaned
process is still editing the checkout, then explicitly rerun only interrupted,
missing or stale checks. A live verification PID prevents simultaneous updates.
A PID reused by another process can require manual inspection.

For a failed check use `record retry test` once for a diagnosed transient fault,
or `record repair test` before a correction, then run `verify test` again.
Each action consumes its budget immediately, including across interruptions.
A check ID groups recurring failures conservatively. Two unsuccessful repair
cycles require independent diagnosis. Never replace a run to reset a budget.
For missing permissions or credentials stop immediately. Use
`record block test` for a missing prerequisite, including a diagnosed npm failure before exhaustion, and `record resolve test`
once restored. A failed result already blocks the gate. Never put secrets in state.

State lives in the worktree Git directory under `factory-runs/<id>.json`.
Updates use exclusive locks and atomic replacement. A killed writer can leave
an ignored temporary file and an adjacent lock containing its PID. Confirm
the owner has exited and no writer is active before removing only that stale
lock. Preserve corrupt files for diagnosis. Existing Markdown briefs need no
migration. If tools are unavailable disclose the gap and apply the same checks
manually.
