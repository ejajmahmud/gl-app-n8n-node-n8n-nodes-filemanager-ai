/**
 * @type {import('@types/eslint').ESLint.ConfigData}
 */
module.exports = {
  extends: './.eslintrc.js',
  rules: {
    'n8n-nodes-base/node-execute-block-missing-continue-on-fail': 'error',
  },
};
