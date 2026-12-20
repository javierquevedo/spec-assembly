# Spec Assembly

A Codex software factory where coordinated agents turn specs into tested applications, with your approval of the design and implementation plan before building.

This repository versions the Codex workflow. Open a separate application repository as your working directory for each factory run. Application code, dependencies, and tests belong to that project.

## Try it in an application repository

Clone this repository, then open a Codex chat in your application directory. Replace `<absolute-path-to-spec-assembly>` in the example below with the absolute path to your clone and describe your feature.

> Use the software-factory skill at <absolute-path-to-spec-assembly>/skills/software-factory/SKILL.md. Build a CLI in this project that counts nonblank lines from stdin. Show me the design and implementation plan for approval.

## Adaptive delivery

The [skill](skills/software-factory/SKILL.md) selects the highest applicable mode and revisits it as scope changes. Fast handles mechanical edits alone. Standard adds targeted regression checks. Full covers new features and broad changes with independent review. Critical adds boundary and recovery checks for sensitive work. Project requirements apply in all four modes.

For new features and material redesigns the coordinator pauses for explicit approval of both the design and the implementation plan before dispatching builders. You can approve one part and request revisions to the other.

A typo can use a short chat record. A new game keeps a feature brief with approved revisions, decisions and evidence. See [example records](skills/software-factory/references/records.md). Missing telemetry stays unavailable. The workflow does not install a collector.

Application publication follows the target project's rules. When editing Spec Assembly itself, follow [its approval policy](AGENTS.md) for each Git action.

To share the workflow, push this repository to your own Git remote. Other users can clone it alongside their application repositories and reference their local copy of the skill.

## Resume a run

Use the [local CLI guide](skills/software-factory/references/runs.md) to track
approvals and check results across chats in one worktree. Run
`node --test cli/*.test.mjs` from this repository for isolated fixtures.
