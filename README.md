# Spec Assembly

Spec Assembly is an **AI factory for agentic software development**. A coordinator
turns a request into acceptance criteria, chooses a workflow based on complexity
and risk, and prepares a pull request for human review.
Teams can **choose models by phase** to control cost and limit each agent’s
context to reduce token usage. The local CLI preserves verification evidence across sessions.

## How a spec becomes a pull request

[![Four delivery modes converge on verification and PR publication. Fixable CI failures loop back through repair, retesting and a new push.](docs/workflow.svg)](docs/workflow.svg)

### How the coordinator chooses a workflow

The highest applicable risk determines the mode, even for a one-line change.
For example, correcting a label is Fast. Changing who can read the labelled
data is Critical. Project checks apply in every mode.

| Mode | Example | What changes |
| --- | --- | --- |
| Fast | Fix a typo | One coordinator checks the edit directly. |
| Standard | Fix a layout bug | Add a focused regression check. |
| Full | Add a feature | Keep a brief and seek independent verification. |
| Critical | Change access to account data | Add boundary, failure and recovery checks using isolated fixtures. |

Before proposing a design, the coordinator asks one question at a time,
compares alternatives and recommends an approach. Expect pushback when a
simpler solution could meet your goal or an assumption carries a risk.
Full and Critical runs explore open decisions by default. Critical runs also
cover failure and recovery. Standard runs ask only about meaningful choices.
Fast runs skip brainstorming.

Say “use your judgment” or “skip brainstorming” to move to a proposal with
explicit assumptions. Choosing an option leaves required approvals pending.

You can approve the design and plan separately. If only the plan changes,
the design approval stands. The [planning guide](skills/software-factory/references/planning.md)
explains the checkpoint. Git permissions are separate.

### How model choice and context affect cost

When the agent runtime supports model selection, define a policy in the
project instructions. For example, use a lower-cost model for routine
implementation and reserve a stronger reasoning model for complex design
and independent review of sensitive changes.

Model pricing determines what you pay per token. To use fewer tokens, the
coordinator [limits each agent’s context](skills/software-factory/references/coordination.md)
to relevant files and criteria, requests findings instead of full transcripts,
and reuses verification evidence while its inputs remain unchanged.

With measured [usage by agent and model](skills/software-factory/references/metrics.md),
compare similar tasks in the same mode to see whether the policy lowers cost
without increasing retries or review failures.

### Example end-of-feature report

**Add CSV export · Full mode · 3 agents · 280,000 tokens · 121.5 estimated credits · $2.43 estimated cost**

The coordinator could share this summary after monitoring the PR. The figures
and rates are illustrative. No actual charge is known.

| Agent | Model | Uncached input | Cached input | Output | Total tokens | Est. credits | Est. USD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Coordinator | A | 20,000 | 80,000 | 5,000 | 105,000 | 48 | $0.96 |
| Implementer | B | 30,000 | 70,000 | 10,000 | 110,000 | 38.5 | $0.77 |
| Independent reviewer | A | 10,000 | 50,000 | 5,000 | 65,000 | 35 | $0.70 |
| **Total** | | **60,000** | **200,000** | **20,000** | **280,000** | **121.5** | **$2.43** |

- **Coverage** includes all three agents from the initial request through the final CI check.
- **Cache hit rate** was 76.9% of input tokens (200,000 of 260,000).
- **Delivery** took one repair cycle. All required checks passed on the latest commit.

<details>
<summary>How the estimate works</summary>

For every 10,000 tokens, assume Model A costs 10 credits for uncached input,
1 for cached input and 40 for output. Model B costs half as much. At $0.02
per credit, the implementer used (3 × 5) + (7 × 0.5) + (1 × 20) = 38.5 credits,
or $0.77.

For a real report, use the [recorded token breakdown](#measure-runs-and-reuse-lessons)
and the provider’s applicable rates. Count cached input once. If usage or
pricing is missing, mark the affected estimates as unavailable.

</details>

### Who owns the pull request?

The coordinator can delegate independent tasks to agents with separate file
ownership. It integrates their work, checks the result against the acceptance
criteria and records any gaps in independent verification. Only the coordinator
commits, pushes and opens or updates the PR.

During an active run, the coordinator [monitors CI](skills/software-factory/references/publication.md)
on each pushed commit. If a regression test fails, it inspects the failure,
fixes the issue within scope, reruns affected checks and pushes the correction
automatically. Monitoring starts again on the new commit, so a green result
from an earlier revision cannot mark the current one ready.

If a fix needs credentials, an external change or a product decision, the
coordinator reports the blocker and affected checks. It lists skipped or
missing checks separately and leaves merging to an explicit human decision.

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

Application publication follows the target project's rules. For Spec Assembly
itself, the [coordinator](AGENTS.md) automatically commits reviewed work,
pushes the branch, opens or updates the PR and follows checks through repairs.
The user decides when to merge.

## Plan checks from a diff

From the target repository, use the local checkout to ask for a recommendation.

```sh
node "$SPEC_ASSEMBLY/cli/factory.mjs" impact --base origin/main --json
```

The command reads tracked `.spec-assembly/impact.json` in the application.
For example, a project can route its calendar code to a browser journey.

```json
{
  "version": 1,
  "mandatory": ["unit", "lint", "build"],
  "rules": [
    { "paths": ["src/calendar/", "tests/calendar.spec.ts"], "checks": ["calendar"] }
  ]
}
```

A trailing slash matches a directory. Other paths match exactly. Check IDs
are labels, never shell commands. For a focused recommendation, combine all
matching rules with mandatory checks. Leave shared files unmatched to require
full verification. The planner uses committed changes since the unique merge
base plus local changes and nonignored untracked files. Both rename endpoints
count. Missing base or policy, policy edits, unknown paths and ambiguous or empty
changes return the full recommendation. Refresh the base before planning.

The result is advisory. Run all required project checks and account for indirect
dependencies. A focused result does not authorize publication or skipping CI.

## Measure runs and reuse lessons

Run these commands from the application repository. The `factory` shorthand
points to `node "$SPEC_ASSEMBLY/cli/factory.mjs"` as in the
[local CLI guide](skills/software-factory/references/runs.md).

```sh
factory report --last 20
factory report --mode full --json
```

The report shows how often the first observed CI attempt passed, how long
checks took, which runs needed repairs or human help, and how many samples
support each median. Full and documentation-only CI are separate. Missing
token counts stay unavailable. No collector runs in the background.

The coordination skill records verification attempts locally and closes the
run after monitoring the PR. A repeated issue can suggest a corrective action.
Only reviewed lessons matching the requested scope are recalled.
See [metrics, privacy and lesson commands](skills/software-factory/references/metrics.md)
for examples, GitHub import and limitations. Use `factory metrics off` to
stop collection in the repository or `factory metrics clear --confirm` to erase
the local history and lessons. Neither changes GitHub or the application.
