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

The project itself is two tiny dependency-free modules: a points wallet (`src/wallet.js`) and a
render queue for video production jobs (`src/render-queue.js`). Both export CSV through the
shared helper `src/csv.js`.

## Render queue example

Jobs run highest priority first; equal priorities run in the order they entered the queue. A
failed job is retried at the end of its own priority until it has been started `maxAttempts`
times. `toCsv()` lists every job in the order it was first added, for opening in a spreadsheet.
Each `// →` comment is what that `console.log` prints (`test/readme.test.js` runs this
example and checks every one).

```js
import { createRenderQueue } from './src/render-queue.js';

const queue = createRenderQueue({ maxAttempts: 2 });
queue.add({ id: 'trailer', priority: 1 });
queue.add({ id: 'teaser', priority: 1 });
queue.add({ id: 'final-cut', priority: 5 });

console.log(queue.next().id); // → final-cut
queue.complete('final-cut');

console.log(queue.next().id); // → trailer
console.log(queue.fail('trailer')); // → { id: 'trailer', priority: 1, state: 'waiting', attempts: 1 }

console.log(queue.next().id); // → teaser
queue.complete('teaser');

console.log(queue.next()); // → { id: 'trailer', priority: 1, state: 'running', attempts: 2 }
queue.complete('trailer');

console.log(queue.stats()); // → { waiting: 0, running: 0, done: 3, failed: 0 }
console.log(JSON.stringify(queue.toCsv())); // → "id,priority,state,attempts\r\ntrailer,1,done,2\r\nteaser,1,done,1\r\nfinal-cut,5,done,1"
```

## Checks

```sh
npm test
npm run build
```

Licensed under the Apache License 2.0.
