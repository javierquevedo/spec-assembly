# Planning and approval

In an empty project choose the smallest suitable stack and record why. For Full and Critical work with independent review tasks, follow [coordination](coordination.md) and run useful read-only passes concurrently. Otherwise cover these questions locally.

## Design conversation

Inspect the project and prior decisions first. Identify the outcome the user wants and the open choice most likely to change it. Even with a clear request, look for a simpler approach, a missed need or an assumption worth challenging. For Critical work include who could be affected, what could fail and how to recover.

Ask one focused question at a time. If the goal is unclear, start there. For a real choice, recommend an option and explain why it fits the goal. Compare two or three viable approaches in terms the user cares about, including the cost of your recommendation. Leave room for another answer. Wait for the reply before settling dependent decisions and adapt the next question to what you learn.

For example, if a user asks for a countdown to help beginners practise multiplication, ask “Is the priority accuracy or speed? I’d start with untimed practice so learners can work through mistakes, though it won’t train quick recall. A timed round could help with fluency once they know the facts.” If they choose accuracy, explore feedback on mistakes before discussing timers.

Explain concrete concerns candidly and suggest improvements. Respect an informed choice and keep optional ideas out of scope unless accepted. Stop when further questions would only refine routine details. Skip settled questions. If the user says “use your judgment” or “skip brainstorming”, choose reasonable defaults and state assumptions. Flag genuine blockers and preserve required approvals.

Summarize consequential choices in the brief or small-work chat record, including why significant alternatives were declined. Continue straight to the proposal without a separate brainstorming sign-off.

## Design and plan

Turn the spec into observable acceptance criteria and flag consequential ambiguities. Inspect the codebase and propose an implementation plan with dependencies and checks. For UI work, cover the primary journey, layout, component reuse, responsive behavior, keyboard interaction, and relevant empty, loading and error states. Prepare an inspectable mockup or isolated prototype for UI features. For a CLI or API, show representative inputs, outputs, and error behavior. Keep review artifacts separate from production code.

Prepare a short plan. Give each acceptance criterion an identifier and an observable result. Identify what the user can do when the feature is complete, how each outcome will be checked, and which changes can proceed together. Resolve reversible details using project conventions. Continue independent planning while awaiting an answer.

Keep a feature brief in `.spec-assembly/features/<feature-slug>/brief.md` in the application repository. Record the spec, design and plan revisions, acceptance criteria, decisions, task owners and dependencies, approval status, and verification evidence. Update it as the run progresses so another chat can resume from it. When approval is required, until it is granted, this file and isolated design artifacts are the only project files the factory may create.

## Required user checkpoint

Apply this checkpoint when required by the entry rules. For other work record approval as not required.

Present the design and implementation plan together, each with its own revision and approval status. Include the inspectable design artifact or examples, architecture decisions, task owners, shared interfaces, dependencies, parallel work, and how each acceptance criterion will be tested. State unresolved product questions. On a revision, identify what changed and whether it affects either prior approval. Ask the user to approve both or identify changes. End the turn at this checkpoint.

Begin implementation only after the user explicitly approves both current revisions. Before then, limit every assignment to review, design, or planning. Hold off on scaffolding the app, installing its dependencies, writing production code or tests, and dispatching builders. Preserve approval of an unchanged part when the other is revised. If a requested change affects both, show both revised parts for approval. Silence or a general request to try the factory does not approve a feature proposal.
