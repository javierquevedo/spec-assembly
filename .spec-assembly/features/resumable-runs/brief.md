# Resumable runs • Phase 2

Full • base f143c73 • D1 and P1 explicitly approved. Verified locally.
Goal: recover a run in a new chat on the same worktree, show the next safe
action, and catch outdated evidence before publication. No product questions.

## D1 • Command experience

Run Node with the absolute path to the factory CLI from the target repository.
Examples below use factory as shorthand. Human summaries by default, optional
JSON, exit 0 for success, 1 for blocked gates and 2 for invalid input or state.

    factory inspect
    feature/division • changes present • no active run
    factory init division --mode full --design D1 --plan P1 --require test,lint,build,AC1
    factory status
    division • D1/P1 awaiting approval • next: confirm both revisions
    factory resume
    division • test passed • lint interrupted • next: rerun lint
    factory preflight
    BLOCKED • source changed after verification • next: verify current tree
    factory preflight
    READY FOR REVIEW • checks current • publication permissions still apply

Use the CLI for Full and Critical when available, optional for smaller work.
Keep the Markdown brief portable. Store operational metadata per worktree
under the Git directory, outside tracked files. No credentials or raw logs.
No cross-machine recovery, background daemon, automatic Git writes to refs
or index, deployment, merge or arbitrary command execution from saved state.

## P1 • Implementation and checks

Node built-ins, Git and node:test. Coordinator owns CLI dispatch, shared state
contract, docs, skill integration and final checks. Sol owns state transitions
and persistence. A second Sol can build Git inspection after contract agreement.
Astra independently verifies integrated behavior. One writer per file.

- AC1 • inspect/status/resume are read-only. Validate versioned state and safe
  IDs, isolate runs, serialize updates and replace atomically. Test missing,
  corrupt and interrupted writes, fresh process recovery and linked worktrees.
- AC2 • init/record capture scope, required checks, owners, D/P decisions and
  evidence. Record only explicit approvals or justified non-applicability.
  A revision change reopens only affected approvals and invalidates evidence.
  Test partial approvals and missing results. Never infer permission from state.
- AC3 • verify runs explicitly selected project npm scripts with live output
  in a trusted checkout. Record manual checks separately. Bind results to
  branch, base, content and requirements. Reject changed inputs during checks.
  Test staged, unstaged, deleted and untracked files, interrupted checks and
  missing scripts. Never store command output or execute saved instructions.
- AC4 • preflight checks intended branch, staged scope, clean remaining work,
  current approvals and all required evidence. Test unrelated paths, protected
  branches, stale results and staging identical verified content. Local checks
  cannot establish remote PR state, secrets absence or Git authorization.
  Coordinator checks remote state and permissions separately before each action,
  especially after interruption. Never repeat a publication action on resume.
- AC5 • persist one transient retry and at most two coordinator repair cycles
  per recurring failure across restarts. Stop for independent diagnosis at the
  limit. Missing permissions or credentials block immediately. Test exhaustion,
  interrupted repairs and successful recovery. The CLI tracks and gates work,
  the coordinator diagnoses and edits within scope. Never relax required checks.
- AC6 • exercise examples, exit codes and JSON end to end in disposable Git
  fixtures. Check diffs and links. Keep existing briefs compatible, leave
  application code and CI untouched. No real PR or production data in tests.

Factory commit, push and PR each need explicit approval.

## Integrated review

Coordinator implemented transitions and CLI integration. Sol owners supplied
persistence and Git helpers plus isolated tests. Independent Astra review flagged
failure classification, missing resume context and staged mode drift. Addressed
all three. Repair budgets deliberately group recurring failures by check ID
within a run, even across a successful rerun.

Verified payload 45c420f1e1aaed03 (SHA-256 prefix of README, skill entry,
runs guide then sorted CLI file contents). Node 23.11.0 on macOS, Git and npm.
Executed node --test cli/*.test.mjs from the checkout. All 17 passed in 13.6 s.
An earlier fixture omitted a Git helper binding. Fixed and reran the suite.

- AC1 • Store tests preserved committed data after interruption, rejected
  concurrent writers and corrupt data, isolated linked worktrees and IDs.
- AC2 • CLI tests reopened only the revised plan, kept design approval and
  rejected old approvals, missing checks and manual substitution for npm.
- AC3 • Staging identical bytes preserved passes. Changed inputs during npm
  returned pending. Deletion, symlink, executable and untracked cases covered.
- AC4 • Preflight blocked main, HEAD drift, incomplete staging, retained ignored
  deletions and out-of-scope paths. It accepted a reviewed staged fixture.
- AC5 • New processes retained retry and repair limits, a prerequisite block
  recovered without spending a repair and exhausted retries required diagnosis.
- AC6 • Exercised all commands and exit codes in fixtures. Real checkout
  inspect returned the expected branch and base. Links and diff checks passed.

No external publication in tests. No validation on Linux or other Node versions.
Recovery depends on trusted local state, accurate coordinator declarations and
a stable checkout. No cross-machine recovery or remote permission verification.
Five participants including planning review and coordinator. Two correction
cycles (review findings and fixture). Token counts and timings beyond the
suite unavailable. First CI pending.
