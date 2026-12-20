# Planning and approval

In an empty project choose the smallest suitable stack and record why. For Full and Critical work with independent review tasks, follow [coordination](coordination.md) and run useful read-only passes concurrently. Otherwise cover these questions locally.

Turn the spec into observable acceptance criteria and flag consequential ambiguities. Inspect the codebase and propose an implementation plan with dependencies and checks. For UI work, cover the primary journey, layout, component reuse, responsive behavior, keyboard interaction, and relevant empty, loading and error states. Prepare an inspectable mockup or isolated prototype for UI features. For a CLI or API, show representative inputs, outputs, and error behavior. Keep review artifacts separate from production code.

Prepare a short plan. Give each acceptance criterion an identifier and an observable result. Identify what the user can do when the feature is complete, how each outcome will be checked, and which changes can proceed together. Resolve reversible details using project conventions. Ask about conflicting requirements only when the answer affects the product materially. Continue independent planning while awaiting an answer.

Keep a feature brief in `.spec-assembly/features/<feature-slug>/brief.md` in the application repository. Record the spec, design and plan revisions, acceptance criteria, decisions, task owners and dependencies, approval status, and verification evidence. Update it as the run progresses so another chat can resume from it. When approval is required, until it is granted, this file and isolated design artifacts are the only project files the factory may create.

## Required user checkpoint

Apply this checkpoint when required by the entry rules. For other work record approval as not required.

Present the design and implementation plan together, each with its own revision and approval status. Include the inspectable design artifact or examples, architecture decisions, task owners, shared interfaces, dependencies, parallel work, and how each acceptance criterion will be tested. State unresolved product questions. On a revision, identify what changed and whether it affects either prior approval. Ask the user to approve both or identify changes. End the turn at this checkpoint.

Begin implementation only after the user explicitly approves both current revisions. Before then, limit every assignment to review, design, or planning. Hold off on scaffolding the app, installing its dependencies, writing production code or tests, and dispatching builders. Preserve approval of an unchanged part when the other is revised. If a requested change affects both, show both revised parts for approval. Silence or a general request to try the factory does not approve a feature proposal.
