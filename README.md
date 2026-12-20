# Spec Assembly

Spec Assembly turns a request into a reviewed change in your application repository.
The `software-factory` skill coordinates the work in Claude Code or Codex.
You approve the design and implementation plan for new features and material
redesigns. The local CLI keeps track of checks when you switch chats.

## How a spec becomes a pull request

```mermaid
flowchart TD
    A["Describe the outcome in the application repo"] --> B["Read project rules and assess impact"]
    B --> C{"Does the change require design and plan approval?"}
    C -->|Yes| D["Draft the brief, acceptance criteria and examples"]
    D --> E{"Both current revisions approved?"}
    E -->|Request changes| D
    E -->|Yes| F["Implement on a feature branch"]
    C -->|No| F
    F --> G["Run project checks and verify each criterion"]
    G --> H{"Evidence current and complete?"}
    H -->|No| I{"Can the team fix it within scope and budget?"}
    I -->|Yes| F
    I -->|No| J["Report the blocker and wait for a decision"]
    H -->|Yes| K["Review staged changes and check publication permissions"]
    K --> L["If authorized, open or update the PR and monitor CI"]
    L -->|Failure| I
    L -->|Checks complete| M["Report results and leave the merge to the user"]
```

The coordinator selects the highest applicable mode and reassesses it when
the scope changes. Project rules apply in every mode.

| Mode | Example | What changes |
| --- | --- | --- |
| Fast | Fix a typo | One coordinator checks the edit directly. |
| Standard | Fix a layout bug | Add a focused regression check. |
| Full | Add a feature | Keep a brief and seek independent verification. |
| Critical | Change access to account data | Add boundary, failure and recovery checks using isolated fixtures. |

You can approve the design and plan separately. If only the plan changes,
the design approval stands. The [planning guide](skills/software-factory/references/planning.md)
explains the checkpoint. Git permissions are separate.

## Install the skill locally

These commands target macOS and Linux. Start with Git and a signed-in
[Claude Code](https://code.claude.com/docs/en/quickstart) or
[Codex CLI](https://developers.openai.com/codex/cli/) installation.
The local verification CLI also uses Node.js 22+ and npm. It needs no package install.

Clone once, outside your application. If you already have this repository,
set `SPEC_ASSEMBLY` to its absolute path and skip the clone. Run the setup
blocks in the same terminal.

```sh
export SPEC_ASSEMBLY="$HOME/dev/spec-assembly"
git clone https://github.com/javierquevedo/spec-assembly.git "$SPEC_ASSEMBLY"
test -f "$SPEC_ASSEMBLY/skills/software-factory/SKILL.md" && echo "Skill found"
```

Choose one or both clients below. Each link points to the same checkout,
including the skill's reference guides. If a link already exists, inspect it
with `ls -l` before changing anything. Keep the checkout in place.

### Claude Code

```sh
mkdir -p "$HOME/.claude/skills"
ln -s "$SPEC_ASSEMBLY/skills/software-factory" "$HOME/.claude/skills/software-factory"
```

In your **application repository**, start `claude`. Type `/software-factory`
in the prompt to find the skill. Try this first request inside Claude Code.

```text
/software-factory Add a CLI that counts nonblank lines from stdin. Show sample input, output, error cases and a plan. Stop for my approval. Do not publish.
```

See [Claude Code skills](https://code.claude.com/docs/en/skills) for discovery and project-level installation.

### Codex

```sh
mkdir -p "$HOME/.agents/skills"
ln -s "$SPEC_ASSEMBLY/skills/software-factory" "$HOME/.agents/skills/software-factory"
```

In your **application repository**, start `codex`. Check `/skills` or type
`$` to find the skill. Enter this prompt inside Codex, outside the shell.

```text
$software-factory Add a CLI that counts nonblank lines from stdin. Show sample input, output, error cases and a plan. Stop for my approval. Do not publish.
```

See [Codex skill discovery](https://learn.chatgpt.com/docs/build-skills) for other installation locations.

## Review and continue

For the example above, a useful acceptance check is that an empty line and
a whitespace-only line both contribute zero. Review the proposed examples
and the plan. If the revisions are D1 and P1 and you agree with both, reply
`I approve D1 and P1. Implement and verify locally. Do not publish.`

For a Full run, look for `.spec-assembly/features/<slug>/brief.md` in the
application. It records decisions, owners and evidence. Small changes can use
a [compact chat record](skills/software-factory/references/records.md).
If the client cannot find the skill, reopen the session and provide the
absolute path to [SKILL.md](skills/software-factory/SKILL.md) directly.

## Inspect or resume a run

From a trusted application checkout with at least one commit, run these
read-only commands. In a new shell, set `SPEC_ASSEMBLY` again first.

```sh
node "$SPEC_ASSEMBLY/cli/factory.mjs" inspect
# After a run has been initialized, on its original feature branch
node "$SPEC_ASSEMBLY/cli/factory.mjs" resume
```

The CLI reports the next action. Run state stays in the worktree's Git
directory. To continue in a new chat, invoke the skill again and ask it to
read the brief and resume the current run. See the [CLI guide](skills/software-factory/references/runs.md)
for initialization, verification, repair limits and preflight checks.

## Update and test Spec Assembly

With a clean checkout on the default branch, run `git -C "$SPEC_ASSEMBLY" pull --ff-only`.
Both clients use the updated files through their links. Restart the session
if needed. To run the isolated tests, use `node --test "$SPEC_ASSEMBLY"/cli/*.test.mjs`.

Application publication follows the target project's rules. When changing
Spec Assembly itself, follow [its approval policy](AGENTS.md) for each Git action.
