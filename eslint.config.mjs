import typescriptConfig from '@playcanvas/eslint-config/typescript';

export default [
    { ignores: ['.claude'] },
    ...typescriptConfig,
    {
        // Los generadores de assets se corren a mano, con el driver del navegador instalado en el momento:
        // npm install --no-save @playwright/test@1.65.0
        files: ['scripts/generate-*.mjs'],
        rules: { 'import-x/no-unresolved': ['error', { ignore: ['^@playwright/test$'] }] }
    }
];
