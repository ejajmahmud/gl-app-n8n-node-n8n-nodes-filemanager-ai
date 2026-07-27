/**
 * @type {import('@types/eslint').ESLint.ConfigData}
 */
module.exports = {
  root: true,
  env: {
    es6: true,
    node: true,
  },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: ['./tsconfig.json'],
    sourceType: 'module',
    extraFileExtensions: ['.json'],
  },
  plugins: ['eslint-plugin-n8n-nodes-base'],
  extends: ['plugin:eslint-plugin-n8n-nodes-base/nodes'],
  rules: {
    'n8n-nodes-base/node-execute-block-missing-continue-on-fail': 'warn',
  },
  ignorePatterns: ['dist/**', 'dist-test/**', 'node_modules/**', 'test/**'],
};
