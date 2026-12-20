# Phase 4 • Run metrics and continuous learning

Full • base 1610e15 • D1 and P1 approved before implementation.
Goal: show where time and tokens go, surface recurring failures, and bring
only relevant, reviewed guidance into later work. No open product questions.

## D1 • User experience

The coordinator records available measurements during normal work and closes
the run after monitoring the PR. Fast and Standard can record a compact summary
without creating a full verification run. Local reports are read-only by default.
Illustrative output, not measured ColeQuest results:

    factory report --last 20 --mode full
    Full | 8 completed runs | 1 still open
    First CI passed 6/7 | 1 unavailable | median CI 4m 52s (7)
    Local checks 1m 12s median (8) | 2 runs needed repairs
    Tokens 18,200 median (3/8 complete) | 1 partial | 4 unavailable
    Review: two distinct runs repeated a browser timeout in the catalogue.

    factory report --json
    factory lessons --scope catalogue
    Check the consent overlay before measuring navigation controls.

Use bounded summaries in chat. Keep a project-local history in the shared Git
directory so linked worktrees contribute without sharing approvals or operational
state. No external collector, background process, application edits or new
dependencies. Allow opt-out and local deletion. Never ingest conversations,
script arguments, output, source files, credentials or private URLs.

## P1 • Delivery and acceptance

Coordinator owns CLI dispatch, schema, skill, integration and publication.
After the schema is agreed, independent Sol owners can implement collection
and reporting in parallel. Astra reviews the combined implementation.

- AC1 • Collect check duration, result, retries and repairs from CLI operations.
  Test interrupted attempts, resumed runs, concurrent worktrees, duplicate
  updates and old v1 state. Preserve status, evidence, approval and preflight
  behavior even when optional metrics cannot be written.
- AC2 • Capture participant counts, interventions, active time and approval
  wait only when measured. Accept attributable input, cached and output token
  counters where available, with provenance. Avoid counting cache twice or
  overlapping agents. Distinguish zero, partial, missing and skipped. No
  inference from byte counts, timestamps of files or wall time between chats.
- AC3 • During existing PR monitoring record GitHub Actions results by repo,
  PR, head SHA, workflow run and attempt. Retain the first outcome after fixes.
  Support explicit read-only GitHub import with local deduplication. Separate
  PR CI from main, previews and production smoke. Test missing GitHub access,
  cancelled, skipped, pending and rerun cases. Never invent a run-to-PR link.
- AC4 • Report by mode and window with medians, sample sizes, coverage,
  first-pass CI and repair rates. Separate docs-only and full CI. Only compare
  similar cohorts and report insufficient data for unsupported trends.
  Test deterministic text and JSON, invalid filters and mixed partial data.
- AC5 • Use bounded failure categories and scope IDs. Propose a lesson only
  after recurrence across at least two distinct runs. A reviewed local lesson
  needs evidence, scope and corrective action. Allow retirement. Surface at most
  three matching lessons once per run, at most 600 characters total. Never
  execute lessons, edit project rules automatically or weaken checks.
- AC6 • Check privacy and deletion in disposable repos. Run all CLI tests,
  validate docs, pilot on available ColeQuest CI history read-only, inspect
  the final diff and preflight. Publish and monitor without merging.

Baseline: the two existing ColeQuest CLI records have check states and repair
counts, with no usage or duration fields. Historical CI timing is available
independently. No retrospective token savings can be asserted.

## Verification and review

All 61 CLI tests passed on Node 24.5.0, with no skips. Local documentation
links and code fences were checked. Evidence by acceptance criterion follows.

- AC1 • CLI integration and store tests cover resumed and interrupted attempts,
  linked worktrees and optional measurement failures.
- AC2 • Measurement and report fixtures separate partial counters, skipped
  approval waits, missing values and measured zero. Cached input counts once.
- AC3 • CI fixtures cover retries, missing evidence and repeat imports.
  A read-only pilot covered seven executions across four pull requests.
- AC4 • Report fixtures check comparable groups, medians and sample counts.
  The pilot is too small to support a trend. Token savings remain unmeasured.
- AC5 • Lesson tests cover distinct completed runs, approval, scope, recall
  bounds and retirement.
- AC6 • Disposable repositories cover privacy, opt-out and explicit clearing.
  The pilot used memory only and left the application unchanged.

Independent review led to preserving unknown first attempts, marking late
collection as incomplete, restricting PR links to matching checked-out changes
and keeping collection disabled after clearing corrupt history.
