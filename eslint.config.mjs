import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config({ ignores: ['dist', 'dist-vista', 'node_modules'] }, js.configs.recommended, ...ts.configs.recommended, {
    rules: {
        '@typescript-eslint/no-non-null-assertion': 'off',
        '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
        '@typescript-eslint/no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true }]
    }
});
