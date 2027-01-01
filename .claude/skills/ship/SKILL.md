---
name: ship
description: Check, commit, push and deploy finished AniArcade work — lint, tests and build must pass, only this session's changes are committed (others may share the tree), CI is confirmed, and only what changed is deployed. Use when work is done and should go live, or when asked to commit, push, ship or deploy.
---

# Ship finished work

The standing permission is: when everything is green and nothing is unresolved, commit,
PUSH and deploy Hosting without asking, then report briefly. Two deploys always wait for
Caden's OK: `database.rules.json` and `workers/mal-proxy/` (step 5). Anything red or unexplained
means stop and report instead.

(`skillOverrides.ship-local: "off"` in `.claude/settings.json` hides Claude Code's own built-in
`/ship`, which opens pull requests. Keep it: without it there are two.)

## 1. Know what is yours

`git status --short`. Other sessions and the user edit and commit this tree at the same
time. List the paths THIS session changed. A path with a letter in the FIRST column that is
not yours is someone else's staged work — plain `git add` + `git commit` would sweep it in.

**In a worktree?** `git rev-parse --git-dir --git-common-dir` prints two different paths. Then
read "From a worktree" below before going on: the order of the steps changes.

## 2. Green gate

**If every path you are shipping ends in `.md`, skip this step** and say so in the report:
nothing lints, builds or fs-scans Markdown, and CI skips such a push as well (step 4).
Otherwise:

```bash
npm run gate
```

That is lint, the unit tests, the build and the size budget, side by side when there is RAM
for it (`scripts/gate.js`). When only one game changed it leaves the other games' own tests to CI,
which always runs them all; it says which, and `-- --all` runs every one here. It prints a line each, and the end of a failing one's log. Run it
in the background, not as a foreground wait: its exit wakes you. Locally that is all: the smoke suite
and the online and browser playtest layers run on GitHub after the push
(`.github/workflows/playtest.yml`), so don't run them here. The one local extra: a change to a
game's screens, headings or button words gets `npm run playtest -- --game <id>` (local layer,
a few minutes), since a bot that no longer finds a button is cheaper to catch before the push.

A lint error in a file someone else is mid-edit on is not yours: check `git status` first.

## 3. Commit only your hunks

If nobody else has changes in the tree, a normal `git add <your paths>` + commit is fine
(check `git diff --cached --stat` BEFORE committing). Otherwise use a temp index:

```bash
OLD=$(git rev-parse HEAD)
export GIT_INDEX_FILE=$(mktemp)          # use the scratchpad dir, not /tmp
git read-tree "$OLD"
# for each of YOUR files: blob of your version (if another session also edited the file,
# build it from `git show HEAD:<path>` with only your edit applied)
git update-index --add --cacheinfo 100644,$(git hash-object -w <path>),<path>
TREE=$(git write-tree)
NEW=$(git commit-tree "$TREE" -p "$OLD" -F <message-file>)
unset GIT_INDEX_FILE
git update-ref HEAD "$NEW" "$OLD"        # fails if someone committed meanwhile: redo on the new HEAD
git reset -q -- <your paths>             # sync the real index so they don't show as staged reverts
```

Message style: the repo's own — an imperative sentence saying what a player or developer
gets ("Let AniDraft's host write their own roles and pick the deck"), a blank line, then a
body explaining why when it isn't obvious. **No `Co-Authored-By` or "Generated with"
lines, ever.** Split unrelated work into separate commits.

## From a worktree

Only main is played, deployed and seen by the other sessions, so work ships by landing on main,
not by pushing its branch.

```bash
B=$(git branch --show-current)                 # empty: a detached HEAD
git config "branch.$B.held"                    # "true": Caden has put this branch on hold
MAIN=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
```

**Stop and say why** if the HEAD is detached, or the branch is held (commit to it if asked, but
never rebase, push or deploy it). Otherwise:

1. Commit (step 3; the tree is yours alone, so a plain `git add` is fine).
2. `git fetch origin && git rebase origin/main`. On a conflict, `git rebase --abort` and stop:
   name the files, and say the branch is safe and `git rebase origin/main` in this worktree is
   where to pick it up.
3. Run the gate (step 2) now, on the rebased result. That is what will be on main.
4. `git push origin HEAD:main`. Rejected means someone pushed meanwhile: back to 2. Never force.
5. Bring the main checkout along if it can come: when `git -C "$MAIN" branch --show-current`
   says main, `git -C "$MAIN" merge --ff-only origin/main`. If git refuses (unpushed commits or
   someone's edits in the way), leave it exactly as it is and say so in the report.
6. Carry on with `ci-wait` below; it follows this HEAD, now main's.

## 4. Push and confirm CI

```bash
git push
node scripts/ci-wait.js                        # in the background: CI on HEAD
node scripts/ci-wait.js Playtest --job smoke   # in the background: only for room changes, below
```

Each exits when its run is done (0 green, 1 red, 2 could not tell) and prints the failures.

A push whose every changed file is `.md` starts no run (`paths-ignore` in `ci.yml`): don't
poll for one, report "CI: not run (docs only)". GitHub skips only when EVERY file matches, so
a mixed push runs as usual.

Two workflows start per push: **CI** (lint, every test, build, size; a minute or two) and
**Playtest** (smoke, and every playtest layer on the games the push reaches; the longest wait
of the two when that is all of them). Never sleep or loop on them yourself.
If this ship deploys Hosting, make the clean checkout and its build (step 5) while CI runs, and
deploy from it only once CI is green. A red CI throws that build away.

- **CI is the deploy gate.** A red CI is a stop: read the log (`html_url`), fix, ship again.
  Remember CI is Linux and case-sensitive.
- **Playtest's `smoke` job is a gate only for room changes**: anything under a game's
  `hooks/`, `rules.js`, `src/shared/hooks/`, `src/shared/utils/{presence,handoff,night}.js` or
  `database.rules.json`. A broken room spoils online play for a whole table, and a bad
  database rule is harder to take back than a hosting deploy. Otherwise don't wait for it.
- **A sweep may say it "gave way".** One sweep of pushes runs at a time; a push still waiting when
  a newer one lands is dropped, and the newer one plays both. `ci-wait` follows it there. The
  smoke job never queues, so the gate above is not delayed.
- **The playtest jobs are never a gate.** Deploy, then leave
  `node scripts/ci-wait.js Playtest` in the background and report its result when
  it lands: a failing game/layer's annotation carries the failure and its replay command.
  A red playtest is the next ship's first job, replayed locally by seed; until it is green,
  every push plays that layer again from its last green commit. If the session ends
  first, GitHub emails Caden on a failed run.

## 5. Deploy only what changed

Decide from `git diff --name-only <last deployed>..HEAD` — or this ship's commits:

| changed | deploy |
| --- | --- |
| anything the built app ships (`src/`, `public/`, `index.html`, `sw/`, `vite.config.js`, `package.json` deps) | `npx firebase deploy --only hosting`, unprompted |
| `database.rules.json` | `npx firebase deploy --only database`, **only on Caden's OK** |
| `workers/mal-proxy/` | `npx wrangler deploy` from that folder, **only on Caden's OK** |
| only docs, tests, `playtest/`, `smoke/`, `.claude/`, `scripts/`, generators | nothing |

The two that need an OK raise a permission prompt (`ask` rules in `.claude/settings.json`). Say
what changed in the rules or the proxy first, in plain words, so the prompt can be answered. No
answer is a no: ship the rest and report it as waiting. **But hosting that relies on new database
rules waits with them**, since the live app would be refused by the old ones: rules first, then
hosting. Never spell a deploy another way to avoid the prompt.

Before a hosting or database deploy, read `.claude/rules/hosting.md` (the two sites, the
redirect, the emulator namespace). It does not load by itself here.

**Hosting is built from a clean checkout of the commit, never from the main tree** (it may
hold another session's unfinished work, and `.env.local` must be the production one):

```powershell
# $wt: a new folder outside the repo (the scratchpad); $main: the main checkout
git worktree add --detach $wt HEAD
New-Item -ItemType Junction -Path "$wt\node_modules" -Target "$main\node_modules"
Copy-Item "$main\.env.local" "$wt\.env.local"
# in $wt: npm run build; npx firebase deploy --only hosting
cmd /c rmdir "$wt\node_modules"          # FIRST: removes only the link
git worktree remove --force $wt          # before this, or git deletes real packages through the junction
```

If the main tree is clean and has no one else's changes, building and deploying from it is
fine. If a deploy command is blocked, tell the user; don't work around it.

Afterwards confirm the live site answers: `curl -sI https://aniarcade.web.app/ | head -1`.

## 6. Leave no worktree behind

Only if this ship came from a worktree and landed on main. This is Caden's standing request
(2026-12-31), so it needs no asking. Wait until CI is green and any deploy is finished; a red CI
is fixed in the worktree, so it stays. Then:

1. Note the worktree's folder name and the full shipped hash. Stop anything of yours still
   running in it (a `ci-wait`, a dev server): Windows won't delete a folder in use.
2. `ExitWorktree` with `action: "keep"`. Not `remove`: that compares with where the branch began,
   not with main, and the script below checks more.
3. From the main checkout: `node scripts/tidy-worktrees.js <name>`. It deletes the folder and
   the branch, or says why it kept them. Put that reason in the report and never force it.
4. Start the Playtest watch from here if it is still wanted:
   `node scripts/ci-wait.js Playtest --sha <hash>`.

A session that was *started* in its worktree can't leave it (`ExitWorktree` says there is none to
leave). Skip this step: the next session's start sweeps it up.

## 7. Report, briefly

What changed, that the checks passed, the commit hash(es), CI's result, what was deployed, and
the Playtest run: its result if it has landed, or that it is still running and being watched.
Check every ask from the task against what shipped and say plainly that each one is done —
or name what isn't.
