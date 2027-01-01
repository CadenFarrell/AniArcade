# Smoke tests — the online half

Loaded when Claude works on files in this folder. Moved from the root `CLAUDE.md`, which
still holds the cross-game architecture these notes build on.

`smoke/` is the online half, and it is kept out of `npm test` on purpose: it needs an
emulator and sits out `GRACE_MS` again and again — 5s here, not the real 20s, through
`VITE_TEST_GRACE_MS` in its config (`src/shared/utils/presence.js` says why only vitest may
shorten it). It runs on GitHub on every push, its files dealt to two machines
(`.github/workflows/playtest.yml`); run it
locally only when asked or when fixing a failure it found, and in the background. It has its own
`smoke/vitest.config.js`, and `test:smoke` wraps it in `firebase emulators:exec`, so each
run gets a fresh database. `harness.js` mounts the game's REAL online hook once per
simulated device with `renderHook`. Before each mount it runs `vi.resetModules` and
`doMock`s the firebase service, giving every device its own named app and anonymous uid.
It also gives each device in-memory storage. So the security rules see N separate
members, and a refresh restores that one device's saved room. `crash()` is a closed tab:
`goOffline`, so the server runs the `onDisconnect` write, then an unmount that runs no
exits. Write scenarios against the hook's return value, the way `OnlineGame.jsx` drives
it. Never `await` an `act()` that might not resolve: it holds every React update in the
process. Two devices pressing at once is ONE `act` round both
(`A.act(() => Promise.all([A.r.x(), B.r.x()]))`), never two `dev.act`s at the same time: those can end out of
order, and the next test's devices then never mount ("Cannot read properties of null (reading 'uid')").
