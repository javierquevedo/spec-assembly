# Measurements and reviewed lessons

Use the [local CLI](runs.md) in the target application. Metrics are optional.
Keep normal verification and publication moving if collection fails. There
is no background process, model-specific transcript reader or remote collector.

## Collect one run

Use the existing verification run for Full and Critical work. From its feature
branch, `init` opens a local measurement record. Each `verify` records result
and elapsed npm time. Retry and repair counters come from the run state.
Fast and Standard can instead open a compact record, with a unique ID per
worktree. Outside a feature branch, supply that same ID to later local commands.

```sh
factory metrics start --id help-fix --mode fast
factory lessons --id help-fix --scope catalogue
factory metrics finish --id help-fix --agents 1 --interventions 0 --approval-ms skipped
```

At the end of monitoring, finish the active run once. Example values below
are illustrative. Only enter measured, run-specific counters. Closing again
updates measurements in place and preserves the original finish time.

```sh
factory metrics finish --agents 3 --interventions 0 --active-ms 95000 --approval-ms 18000
factory metrics finish --source codex --input 12000 --cached 7000 --output 1500
```

Optionally append `--by-agent` with a JSON array to a finish command with all three token counters. For the 12000 input example above a single row would be
`'[{"agent":"coordinator","model":"example","input":12000,"cached":7000,"output":1500}]'`.
Use one row per agent and model. Label workers worker-1, worker-2 and so on within each run. Include only public model labels. Never supply thread IDs, names or prompts. Row sums must match the measured totals. Missing workers require partial coverage. Inspect `local.tokens.byAgent` in the local JSON report. Older runs have no breakdown. Use `report --mode <mode> --json` and `local.tokens.bySource.codex` for Codex medians. Verify scope separately and skip credit comparisons when model or rate data is missing. Compare complete runs of the same mode, source and similar scope, and disclose insufficient samples before drawing conclusions.

- Include the coordinator once in the agent count. Interventions are unplanned
  human interventions, excluding planned approvals and the merge. An explicit
  zero counts toward autonomous completion. Omit unknown values.
- Use measured active wall time excluding waits. Do not sum concurrent agents.
  Report approval wait separately. Skip it only when no checkpoint applied.
- Source is codex, claude or other. Normalize input to **include** cached
  input. Total is input plus output. Do not combine a parent total with
  child usage already included in it. Use `--partial` for incomplete coverage
  even if both counters exist. Omit usage entirely when not attributable.
  These numbers are coordinator attestations. Never estimate from bytes.
- Run measurement keys derive from the worktree and run ID. Keep one ID per
  task. Changing the checkout path can break continuity. Old operational runs
  remain valid without migration. Late collection and interrupted measurements
  cannot establish a complete local check duration.

## Import GitHub Actions

Use an authenticated GitHub CLI in the repository. During PR monitoring, after
the current head has checks, import its workflow. Repeat after repairs or
at completion to update pending attempts. This uses GET requests only.

```sh
factory metrics ci --pr 78 --workflow ci.yml --link
factory metrics ci --pr 73 --workflow ci.yml
```

Use `--link` only from the associated feature branch with a metrics run and
a matching checked-out commit. Omit it for historical imports. Importing
cannot create a local run. The explicit GitHub import writes normalized rows
locally, never logs or GitHub credentials. A missing workflow or lost access
does not authorize guessing a result. An empty import is not a pass.

Association uses the GitHub PR link or, if absent, matching source repository,
branch, lifetime and commit evidence without a competing PR. Renamed or
deleted branches, incomplete source metadata and retention gaps can limit
coverage. Only pull_request events for the requested workflow count. The
importer recognizes ColeQuest's full and documentation paths by observed
jobs and steps. Unrecognized layouts remain unknown. Do not import preview
or production workflows as PR CI.

## Read the report

```sh
factory report --last 20
factory report --last 10 --mode standard --json
```

The positive window applies separately to local runs by start time and
PR/workflow pairs by earliest observed run. Mode filtering restricts CI to
explicitly linked PRs. Local medians and rates use completed runs with
measurements. The JSON includes sample counts, observed outcomes and token
components. Times are milliseconds. Local duration sums timed checks,
including retries. It does not measure development time.

CI uses the first observed attempt per repository, PR and workflow, even
after a successful repair. Its duration runs from start to last update.
Only successes and failures enter the first-pass denominator. Pending,
cancelled, skipped and unknown outcomes remain separate. Comparison splits
the selected history into newer and older halves. It requires five usable
observations per half within one local mode or one known CI kind and workflow.
A difference between medians does not establish savings or causality.

## Learn from recurring failures

Record a diagnosed issue once for each affected run. Supply a short, public
scope ID in lowercase kebab case. Never include a path, person, token or URL.
The report proposes a pair after two distinct completed runs, independently
of report filters. Review evidence before enabling a matching action.

```sh
factory metrics failure --scope catalogue --category browser-timeout
factory report
factory metrics approve --scope catalogue --category browser-timeout --action check-consent-overlay
factory lessons --scope catalogue
factory metrics retire --scope catalogue --category browser-timeout
```

The lessons command requires an open run. Each reviewed lesson is delivered
once per run across calls, up to three messages and 600 characters in total.
Retirement suppresses that pair. Advice never executes, modifies project
rules or overrides safety and approval requirements.

| Category | Reviewed actions |
| --- | --- |
| browser-timeout | check-consent-overlay, inspect-browser-waits |
| test-failure | reproduce-focused-test |
| lint-failure | inspect-lint-diagnostics |
| build-failure | verify-build-prerequisites |
| ci-failure | inspect-failed-job |
| dependency-failure | verify-runtime-lockfile |

## Privacy and deletion

Local records reside in `spec-assembly/factory-runs/history.json` beneath
the common Git directory. Linked worktrees share metrics and reviewed advice.
Operational approvals remain separate. Stored measurements include times,
counts, opaque IDs, PR numbers, commit SHAs, workflow and attempt IDs,
statuses, scope and action identifiers. No prompts, raw terminal output,
source content, command arguments, PR descriptions or access tokens belong
in the records. The local history is not encrypted.

Use `factory metrics off` to stop writes and `factory metrics on` to resume.
Set `SPEC_ASSEMBLY_METRICS=off` for a process-level opt-out. Reports remain
read-only and available. `factory metrics clear --confirm` erases the shared
measurement history and lessons, preserving the opt-out. Clearing corrupt
history disables collection until re-enabled. It leaves operational evidence
and remote information intact. After a killed writer follow the
[lock recovery guidance](runs.md) for the adjacent history lock.
