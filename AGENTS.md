# Working rules

- Work on an active feature branch. Create new branches as `feature/<short-description>`. Preserve unrelated edits.
- The coordinator owns publication. Tell workers to stay on the assigned branch and leave Git publication to the coordinator.
- After review and verification, stage only the intended changes, commit, push and open or update the PR automatically. Do not request separate confirmation for these actions or for corrective commits and pushes. Respect explicit limits from the user.
- Report the PR URL and current status promptly. Monitor checks on the latest head until they finish. Diagnose failures, fix in-scope issues, run relevant checks and push corrections automatically. Restart monitoring for every new head. If blocked, report the exact missing prerequisite and affected checks. Distinguish no checks, skipped checks and successful checks.
- Keep required design and plan approvals. Never merge unless explicitly requested.
