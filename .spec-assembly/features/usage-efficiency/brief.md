# Usage efficiency

Spec 1. Reduce coordination overhead while keeping all checks and approval gates. Evaluate token and estimated credit reductions over five future comparable features. Targets of 40% and 60% are hypotheses.

Design 1 and plan 1 approved by the user before implementation. No open product questions.

- A1 Factory accepts optional per-agent counters at metrics finish and exposes them locally. ColeQuest groups linked usage by anonymous agent and model. Example fragment for node scripts/feature-usage.mjs --turns 1
  {"byAgent":[{"agent":"coordinator","model":"example","input":100,"cached":80,"output":5}]}
  Fixture tests reconcile totals, reject inconsistent breakdowns, preserve legacy records, partial coverage and disabled collection. No prompts or session IDs stored.
- A2 Coordinator reuses evidence, limits tool output and waits for CI completion. Verify success, failure and changed head handling with fixtures. Preserve independent review and mandatory checks.
- A3 Prefer Sol medium for routine coordination and implementation, Sol high for review and Astra high for complex design and critical review where selectable. Check guidance against available models. Report actual model and fallback. Instructions cannot switch a running coordinator.
- A4 Compare like modes and scopes only. Report insufficient samples explicitly. Test mixed and sparse history.

Coordinator owns the schema, integration and separate PRs. After contract definition, Factory CLI and ColeQuest collector can proceed independently with one writer each. Sol implements where available. Independent reviewer checks A1–A4 on integrated changes. Run Factory tests, ColeQuest usage fixtures and project checks on Node 24, inspect diffs and monitor both PRs. Publish Factory first. AC1 records test evidence and AC2 records independent review against the final tree in each local Factory run. The workflow retains only aggregate usage when connected to an older Factory CLI.
