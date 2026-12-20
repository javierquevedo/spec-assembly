# Compact records

Illustrative only. Keep the current decision first. Link durable designs and significant superseded decisions. Avoid copying logs or storing secrets. Retain all required evidence even when a short record needs to grow.

## Fast example

Fast • typo in help • coordinator • approval not required • AC1 at abc123, inspected help, expected “Next”, observed “Next”. Agents 1, repairs 0, active time and tokens unavailable, approval wait skipped (no checkpoint), CI pending.

## Feature example

- Full • add division practice • D2/P1 approved • [design and decisions in the feature folder] • reuse existing session logic.
- Coordinator integrates after UI and test owners agree on the session contract. Independent reviewer checks the combined revision. No blockers.
- AC1 • abc123 • keyboard journey • expected one session per Enter, observed one • passed.
- AC2 • abc123 • mobile layout • expected visible Next, observed clipped Next • failed, UI owner repairing. Publication pending.
- Agents 4 including coordinator, repairs 1 started, active time unavailable, approval wait 6 min, tokens unavailable, first CI pending.

Count each participating agent once and each correction cycle once regardless of command count. Do not sum overlapping time or infer token counts from bytes. Report post-publication metrics in the final response without a follow-up commit.
