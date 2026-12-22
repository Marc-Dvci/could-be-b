import hooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'
import ts from 'typescript-eslint'

export default defineConfig(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', '.cache', 'scripts'] },
  ts.configs.recommended,
  hooks.configs.flat.recommended,
)
