# cao-devloop-testbed

The end-to-end testbed for [cao-devloop-kit](https://github.com/jedikim/cao-devloop-kit).

The code in this repository is written by AI agents running under
[CLI Agent Orchestrator (CAO)](https://github.com/awslabs/cli-agent-orchestrator):

| Role | Agent | Model |
|---|---|---|
| Conductor: plans, final pull request review, merge gate | Claude Code | Claude Fable 5.2 |
| Developer: writes and fixes code | Claude Code | Claude Opus 5.5 |
| Task reviewer: first review of every task | Claude Code | Claude Sonnet 5.5 |
| Codex reviewer: second review of every task, pull request build and test | Codex CLI | GPT-6.3-Astra |

What to look at:
- **Commit statuses** `devloop/review-1` and `devloop/review-2` on each task's last commit: both
  reviews per task.
- **Check runs** `codex/build-test` and `fable/final-review` on each pull request.
- **Reviews** by the kit's GitHub App: the conductor's approval or change request.

The project itself is a tiny dependency-free points wallet (`src/wallet.js`).

```sh
npm test
npm run build
```

Licensed under the Apache License 2.0.
