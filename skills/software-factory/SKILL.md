---
name: software-factory
description: Deliver software changes from request to verified PR with adaptive planning, scoped delegation and explicit design approval for features and material redesigns.
---

# Software factory

The coordinator owns delivery. Work in the target application and treat the skill checkout as read-only during application runs. Inspect Git status, current branch and PR, project rules, relevant code and checks. Preserve existing work. Ask for the intended behavior if missing. Select an active feature branch or create `feature/<short-description>` before edits.

## Route by impact

Report mode and reason in one line. Choose the highest applicable mode across all affected areas. Inspect uncertain dependencies before acting. Load the union of relevant project guides. Reassess on discoveries, pause affected work and satisfy new requirements before continuing.

| Mode | Trigger | Work |
| --- | --- | --- |
| Critical | Access, privacy, consent semantics, data isolation or destructive operations | Full plus boundary, failure and recovery review. Use isolated fixtures and respect live-operation limits. |
| Full | New feature, material redesign or broad cross-system change | Explore alternatives with the user, plan, integrate and independently verify |
| Standard | Bounded behavior change or focused bug fix | Compact plan, focused regression checks, delegate only for independent value |
| Fast | Local mechanical edit with understood impact | Coordinator alone, direct check |

Before proposing a design, follow the [design conversation](references/planning.md#design-conversation) for Full and Critical, and for Standard only when meaningful alternatives would change the outcome. Skip brainstorming for Fast. A design preference never substitutes for required approval.

When a tracked .spec-assembly/impact.json exists, use the local CLI impact --base with the verified target ref to suggest additional checks. Reassess indirect effects. A full result calls for the project’s complete validation. Never execute policy values as commands.

## Rules for every mode

Use the [local CLI](references/runs.md) for Full and Critical when available, optionally for smaller work. Resolve cli/factory.mjs from the checkout root and run it in the target project. Resume existing runs before edits. Initialize new runs after required planning approval. Resolve preflight blockers before committing. Keep project checks and Git permissions separate.

- Project and user restrictions always apply. Mode never waives required checks or permissions. For new features and material design changes read [planning](references/planning.md) and stop for explicit approval of both current revisions before implementation. Apply any additional project planning checkpoints as specified. Git permissions are separate. Reopen affected approvals on material scope, design or plan changes. Risk alone adds no product checkpoint.
- For Full and Critical read planning and coordination, keep a durable brief and seek independent verification. If unavailable, explicitly report the coverage gap. Before delegation or independent review read [coordination](references/coordination.md). Respect configured models and capacity. Only the coordinator may commit, push or manage PRs.
- Record scope, decisions, approval status, owner and observable criteria with IDs. For small work use a short chat record unless project rules require a file. Update in place. Inspect the integrated diff and exercise the user entry point. Run project checks. For UI inspect rendered interactions at relevant sizes. Record per criterion the tested revision, check, expected and observed behavior. After fixes rerun failed and affected checks, replacing stale evidence. Never claim unverified success.
- Follow [metrics](references/metrics.md) when enabled. Use compact starts for small runs. Recall relevant scope advice once, note verified failures, and close after monitoring. Count the coordinator once. Report only measured usage and coverage. Keep unavailable, partial, skipped and zero distinct. Metrics never block delivery.
- Never merge unless explicitly requested. Before publication read [publication](references/publication.md). Report changes, how to try them, evidence, limitations and final metrics. Reference existing records instead of repeating them.
