import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'private_assets/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
