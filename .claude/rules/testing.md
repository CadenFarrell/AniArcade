---
paths:
  - "src/**/*.test.js"
  - "src/**/*.test.jsx"
  - "src/shared/testing/**"
  - "vite.config.js"
---

# Unit and component tests

Vitest's config is the `test` block of `vite.config.js`: `include` is
`src/**/*.test.{js,jsx}` (plus `playtest/core/**/*.test.js`, the bots' pure helpers, and
`sw/**/*.test.js`, the offline worker's install) under a
default `environment: 'node'`. A `.test.jsx` must open with a
`// @vitest-environment jsdom` docblock, or it fails on `document is not defined`.

`src/shared/testing/arcade.jsx` mounts the same providers `main.jsx` does and seeds profiles in
the stored shape, and `src/shared/testing/hub.js` finds tiles and leaves games;
`hub/everyGame.test.jsx` drives every registered game from its tile into local
setup and back. Two traps:

- `vi.mock` goes at a file's top level, never inside a `describe` or a test: vitest 5 throws on
  it. A mock that differs per test is `vi.doMock` (`ModePicker.test.jsx`).
- vitest loads `.env.local` (production Firebase), so a component test must
  `vi.mock('shared/services/firebase')` before anything mounts.

**Keep the suite quick.** Vitest shares FILES between four workers, never the tests inside one, so
one long file holds up the whole run: split it. And never sit out real time:

- `everyGame.test.jsx` answers `prefers-reduced-motion`, so leaving a game skips the half-second
  wipe; `HubScreen.test.jsx` keeps the real one (Caden's OK, 2026-12-29).
- `buildQuestions.test.js` runs AniTune's request spacing on fake time, `Date` and `setTimeout`
  together for the whole file, since the client keeps its next free slot at module level.

`npm run gate` picks its tests with `playtest/core/affected.js`, not vitest's `--changed`: shared
code imports `hub/registry.js`, which ties almost every screen test to every game.

When to run which tests is root CLAUDE.md's "Run tests only when a change can break them";
add `--reporter=dot` to a folder run that covers a wide change.
