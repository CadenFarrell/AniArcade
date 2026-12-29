import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dist-playtest', 'dist-playtest-emu', 'playtest-report', 'seedProfiles.js', '**/.wrangler', '.claude/worktrees']),
  {
    files: ['generateProfiles.js', 'generateFacts.js', 'generateCasts.js', 'generateStills.js', 'generateNames.js', 'animeCatalog.js', 'factSources/*.js', 'scripts/*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  // The playtest bots run in Node (vitest, Playwright, the CLI) while also
  // touching the DOM they drive, so they get both sets of globals.
  {
    files: ['playtest/**/*.{js,jsx}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  // Accessibility at edit time, for the app's own screens. The browser
  // playtest's axe pass checks the same ground, but only later and only on the
  // screens a bot happens to reach; this reads every component as it is written.
  {
    files: ['src/**/*.jsx'],
    extends: [jsxA11y.flatConfigs.recommended],
    rules: {
      // Focus is moved on purpose: a turn opens on its answer box (typing IS
      // the turn, and on a passed phone nobody should have to find the field)
      // and a dialog takes focus into itself (useDialogLayer). Every autoFocus
      // here was a decision, not an accident.
      'jsx-a11y/no-autofocus': 'off',
      // `role` is also a plain prop on our own components (LapsSetting's
      // role="the opener" names the seat that opens a round); only DOM
      // elements carry ARIA roles.
      'jsx-a11y/aria-role': ['error', { ignoreNonDOM: true }],
    },
  },
  // The offline worker's template is a service worker (caches, clients, self);
  // its build plugin beside it runs in Node.
  {
    files: ['sw/serviceWorker.template.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['sw/plugin.js'],
    languageOptions: { globals: globals.node },
  },
  // The MAL proxy runs on Cloudflare Workers: fetch, Response and caches are
  // service-worker globals there, not browser ones.
  {
    files: ['workers/**/*.js'],
    languageOptions: { globals: globals.serviceworker },
  },
])
