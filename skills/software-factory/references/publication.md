# Publication

Publish automatically after review, including corrective commits and pushes. Respect explicit user limits and applicable target repository requirements. Stage only reviewed paths. Exclude secrets, temporary output and unrelated changes. Confirm evidence covers the current changes.

Before publication, review the diff and validation results, and resolve outstanding issues where possible. Commit and push the reviewed changes and create or update the feature PR without an additional confirmation unless the user or applicable higher-priority instructions require it. Report the changes, validation results, unresolved issues, and PR link to the user.

## Monitor pull request checks

After creating or updating a PR, immediately report its URL and current check status before waiting for checks. Keep the URL visible in progress updates while monitoring the current head commit until its checks finish. Inspect failures and fix those within the authorized scope, run relevant local checks, push the corrections, and monitor the checks on the new head. Continue while there is a concrete path to resolution; if a failure requires credentials, external changes, or a product decision, report the blocker and affected checks. Verify the latest remote head before reporting results. Report skipped checks and absent CI separately from passing checks. Report the final check status and PR URL. Never merge unless explicitly requested.

Once checks appear, run `node <factory-root>/cli/watch.mjs <number>` from the target repository with Node 24 and GitHub CLI. It waits for the checks, rechecks the head and prints the final summary. Confirm the returned SHA matches the intended commit. If no checks appear, verify workflow registration and pending runs before reporting absent CI. Distinguish CLI errors from failed checks.

## Close the local run

When [metrics](metrics.md) are enabled, import the relevant GitHub Actions PR
workflow with `metrics ci --pr <number> --workflow <filename> --link` on
the checked-out head and refresh it after corrections. If there is no
workflow, report that gap. Use `metrics finish` with the available measured
totals after monitoring. Do not rerun checks or commit just to collect metrics.
