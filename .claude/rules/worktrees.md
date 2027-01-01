---
paths:
  - ".worktreeinclude"
  - ".claude/settings.json"
  - "scripts/gate.js"
  - "scripts/linkModules.js"
  - "scripts/tidy-worktrees.js"
  - "smoke/**"
  - "playtest/run.js"
---

# Worktrees

Claude Code makes them in `.claude/worktrees/<name>/` (gitignored), on a new branch from
`origin/main`. `/ship` has a section for finishing work from one.

**What a new one gets.** `.worktreeinclude` lists the gitignored files copied in: `.env.local`
(production Firebase, as in the main checkout) and `.claude/settings.local.json`.
`node_modules` is a link to the main checkout's. `worktree.symlinkDirectories` in
`.claude/settings.json` asks for it, but Windows refuses symlinks to an account that is not an
administrator and has Developer Mode off, and Claude Code says nothing when it fails.
So `scripts/linkModules.js` makes a junction, which needs no rights: `npm run lint` and
`npm run gate` run it first, and `node scripts/linkModules.js` does it by hand.

**Finished ones are deleted by `scripts/tidy-worktrees.js`**, branch included: `/ship` names its
own as its last step, and a `SessionStart` hook sweeps up what a closed or crashed session left.
Finished means every commit on `origin/main`, nothing uncommitted, no running session's lock, not
on hold, and (the sweep only) an hour without git activity. Anything else stays, so never delete one
by hand to tidy up: `node scripts/tidy-worktrees.js <name>` from the main checkout does it, or says
why not.

**The packages are shared, so:**

- Never run `npm install`, `npm ci` or `npm update` in a worktree. Through the link it rewrites the
  main checkout's packages under every other session. To try a dependency, remove the link
  (`cmd /c rmdir node_modules`) and install a real copy there.
- Claude Code's own removal (`ExitWorktree`, or the prompt as a session ends) deletes only the
  link. `git worktree remove --force` does not: it has deleted real packages through one
  (2026-10-27). By hand, `cmd /c rmdir <worktree>\node_modules` comes first.
- `node_modules/.cache` is shared too, so anything written there needs a name of its own per
  checkout or per install: `gate.js`'s logs, the linter bundles.

**One emulator at a time on this machine.** Ports 9000 (database) and 9099 (auth) are written
into `src/shared/services/firebase.js`, `smoke/` and `playtest/`, so two worktrees cannot each
have one:

- `npm run test:smoke` starts its own and dies with "port taken" if another is up.
- `npm run playtest -- --layer online` (and `browser`) **reuses** whatever is listening. That may be
  another worktree's, serving *its* `database.rules.json`: a rules change here would be tested
  against the wrong rules, and pass or fail for no reason you can see. Before trusting an online
  run, check who holds 9000, and wait for theirs to finish. Never kill it.

The browser layer's preview ports (4198/4199) move to a free pair by themselves. A dev server
in a worktree needs its own `--port`, and so has its own empty localStorage: 5173 is the main
checkout's, with the real profiles.

**Branches on hold.** `git config branch.<name>.held true` marks one Caden has said must not
ship yet; every worktree sees it and `/ship` stops on it. Clear it only on Caden's word:
`git config --unset branch.<name>.held`.
