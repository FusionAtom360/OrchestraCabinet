import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

// Browser-only globals: everything the browser defines that Node does not.
const domGlobals = Object.keys(globals.browser).filter(
  (name) => !(name in globals.node) && !(name in globals.builtin),
);
const firebasePatterns = ['firebase', 'firebase/*', '@firebase/*'];
const domModules = ['react', 'react/*', 'react-dom', 'react-dom/*'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'docs'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Only src/data may import Firebase.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/data/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: firebasePatterns, message: 'Only src/data may import Firebase.' }] },
      ],
    },
  },
  {
    // src/core and src/pdf are pure: no Firebase, no DOM.
    files: ['src/core/**/*.{ts,tsx}', 'src/pdf/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: firebasePatterns, message: 'Only src/data may import Firebase.' },
            { group: domModules, message: 'src/core and src/pdf must not use the DOM or React.' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...domGlobals.map((name) => ({
          name,
          message: 'src/core and src/pdf must not use the DOM.',
        })),
      ],
    },
  },
);
