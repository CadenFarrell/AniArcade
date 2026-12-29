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
the stored shape; `hub/HubScreen.test.jsx` drives every registered game from its tile into local
setup and back. Two traps:

- `vi.mock` goes at a file's top level, never inside a `describe` or a test: vitest 5 throws on
  it. A mock that differs per test is `vi.doMock` (`ModePicker.test.jsx`).
- vitest loads `.env.local` (production Firebase), so a component test must
  `vi.mock('shared/services/firebase')` before anything mounts.

When to run which tests is root CLAUDE.md's "Run tests only when a change can break them";
add `--reporter=dot` to a folder run that covers a wide change.
