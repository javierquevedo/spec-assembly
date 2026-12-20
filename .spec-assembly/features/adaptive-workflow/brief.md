# Adaptive workflow • Phase 1

D1 and P1 explicitly approved. Implementation and documentation review complete.
Base 55a78a5. The consuming project pilot starts from 96fc426 in its own repository.

## D1 • User experience

Classify silently, then report mode and reason in one line. Apply project rules first.
Use the highest applicable risk, inspect uncertain dependencies and raise the mode
before crossing a new boundary. Risk and product approval are separate decisions.
New features and material design changes require explicit design and plan approval.
Keep stricter project rules, including publication permissions. Never infer approval.

| Input | Expected response | Escalation |
| --- | --- | --- |
| Correct a typo in a game prompt | Fast, coordinator only, project checks | A change to lesson meaning requires review |
| Fix a mobile overflow | Standard, focused interaction and layout checks | A redesign requires approval |
| Add a division game | Full, present prototype and plan, wait | Independent verification before publication |
| Change account progress isolation | Critical, inspect privacy boundaries and failure cases | Independent review, no live data changes |
| Typo turns out to affect consent semantics | Raise to Critical, pause affected work for any required approval | Keep unrelated checks moving |

Example compact record (illustrative, no actual run):
Standard • overflow • AC1 Next remains reachable at 375×812 • verification pending.
Metrics: agents 1 including coordinator, repairs 0, active time unavailable,
approval wait unavailable, tokens unavailable, first CI pending.

## P1 • Delivery and acceptance

1. Coordinator owns skill entry, routing, README and integration. Keep global
   constraints at entry and load phase references by need. AC1: walk all five
   examples plus conflicting project rules and missing evidence. Verify escalation,
   approval and publication decisions. Preserve Git policy in each repository.
2. In parallel after routing is defined, a documentation owner can extract
   project-specific details into linked guides in the pilot project. AC2: map
   every original requirement to its destination, resolve links and compare
   always-loaded bytes with baseline. Test combined game, SEO and progress scope.
3. Coordinator specifies delegation by independent value, ownership and available
   capacity, preserving configured model choices. AC3: small fixes use no worker,
   Full and Critical get independent review or explicitly disclose missing coverage.
   Workers receive scoped context and return deltas, evidence and blockers.
4. Coordinator provides compact brief and metrics examples. AC4: reconstruct
   current scope, approvals, decisions, checks, revision and blockers from a record.
   AC5: distinguish unavailable, pending, skipped and zero. Use actual measurements
   only. Keep post-publication results in the final report to avoid follow-up commits.
5. Independent reviewer checks scenarios and rule preservation on integrated files.
   Check diffs and documentation links in both repositories. Report observed
   sizes separately from token usage. No CI changes, CLI, runtime edits, historical
   migrations or new dependencies. Publish the generic workflow first, then pilot.
   Factory commit, push and PR each require explicit permission.

No open product questions. Publication subject to repository permissions.

## Verification

Reviewed content 285f01e382d07134 (SHA-256 prefix of README, SKILL and sorted
reference contents concatenated), based on 55a78a5. Manual scenario walkthrough,
not a live benchmark. Coordinator integrated, documentation owner handled the
pilot, independent reviewer identified ambiguous Git approval wording, now fixed.

- AC1 • Table walkthrough matched Fast for an isolated typo, Standard for
  overflow, Full with a checkpoint for a new game and Critical for account
  isolation. A consent meaning change escalates to Critical. Git permission
  alone does not trigger a product checkpoint. Missing evidence stays unverified.
- AC2 • Entry bytes fell from 8,033 to 3,380 here and 11,032 to 5,895 in
  the pilot. All 15 relative links resolved across both sets. The pilot kept
  43 rules and routes new games to game, SEO, progress and layout guidance.
- AC3 • Fast runs alone. Full and Critical call for independent verification
  with a disclosed gap if unavailable. Project permissions remain in force.
- AC4–5 • Checked both example records for scope, owners, evidence, approval
  and next action. The failed mobile example remains blocked from publication.
  Missing tokens, pending CI, skipped waits and zero repairs are distinct.

Three agents including coordinator, one review correction cycle. Active time,
approval wait and token totals unavailable. First CI pending. No runtime edits.
