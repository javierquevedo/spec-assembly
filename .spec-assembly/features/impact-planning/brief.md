# Phase 3 • Test impact planning

Full • base ebb3906 • D1 and P1 explicitly approved. Local verification complete.

## D1 • Read-only impact report

A coordinator in the target application asks which additional checks to run.
The optional project policy is declarative JSON with repository-relative exact
paths, directory prefixes and check IDs. Never execute commands from a policy.
Use a comparison base plus committed, staged, unstaged and untracked paths.
Return a compact reason and a deterministic list. Provide the same fields as JSON.

    factory impact --base origin/main
    focused | multiplication | unit, lint, build, multiplication, headers, preview, seo
    factory impact --base origin/main --json
    {"scope":"full","reason":"unmatched path","checks":["full"]}

These are examples. Missing or invalid rules, ambiguous changes, missing base
and shared code default to full. No inference of approval, test success or
permission to drop required checks. Keep CLI independent of any specific app.

## P1 • Delivery

Coordinator owns command and policy contract, documentation and integration.
Sol implements the pure selector and Git input with isolated fixture tests.
Astra independently verifies after integration. The pilot can proceed once the
contract is agreed. No runtime dependency on a second checkout in hosted CI.

- AC1 • Test committed and local changes, both sides of renames, deletions,
  spaces, alternate working directories and the union of multiple matching rules.
- AC2 • Test full fallback, invalid policy and base, mandatory check inclusion,
  deterministic JSON and absence of state or repository changes.
- AC3 • Run existing Node tests, exercise the pilot in a disposable repository,
  review the diff and verify docs. Keep existing preflight and approvals intact.

No open product questions. User update: publish and monitor automatically, including corrective pushes. Merge remains manual.

## Verification

D1/P1 delivered. The coordinator integrated dispatch and guides, Sol implemented
selection and Git fixtures, Astra reviewed independently. Moved impact before
ordinary inspection so missing HEAD also falls back to full. One review cycle.

- AC1 • Node 24.5.0, node --test cli/*.test.mjs passed all 40 tests.
  Temporary repositories covered merge bases, local changes, both endpoints
  of renames, nested working directories, deleted paths and overlapping rules.
- AC2 • Missing and invalid policies, unborn HEAD, unresolved conflicts and
  changed policy returned full. Index, refs and run state remained unchanged.
- AC3 • Pilot fixture on the integrated implementation over ebb3906 returned
  docs for README, the combined checks after adding a multiplication change,
  then full for shared App.tsx. Reviewed changes and whitespace. No new links,
  project dependencies or CI changes here. Tokens and wait times unavailable.
