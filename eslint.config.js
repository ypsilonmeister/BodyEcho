import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      }],
      'react-hooks/immutability': 'error',
      'react-hooks/refs': 'error',
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  // Staged rollout: the game hooks below still violate these rules (they type
  // `joints` / `colors` as `any`, read refs while rendering, or use a function
  // before its declaration). They stay off here until each hook is fixed; see
  // the plan in Issue #18 / its PR. Remove a file from a list once it passes.
  {
    files: [
      'src/components/games/useBalanceGame.ts',
      'src/components/games/useBalloonPopGame.ts',
      'src/components/games/useCatchDodgeGame.ts',
      'src/components/games/useKanjiWritingGame.ts',
      'src/components/games/usePoseMatchingGame.ts',
      'src/components/games/useSlowTraceGame.ts',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: [
      'src/components/games/useCatchDodgeGame.ts',
      'src/components/games/useKanjiWritingGame.ts',
    ],
    rules: {
      'react-hooks/immutability': 'off',
    },
  },
  {
    files: [
      'src/components/games/useKanjiWritingGame.ts',
      'src/components/games/usePoseMatchingGame.ts',
      'src/components/games/useSlowTraceGame.ts',
    ],
    rules: {
      'react-hooks/refs': 'off',
    },
  },
])
