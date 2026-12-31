import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// src/ importa sin extensión (lo resuelve Vite); Node necesita que se la agreguen.
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith('.') && context.parentURL) {
            for (const suffix of ['.ts', '/index.ts']) {
                const url = new URL(specifier + suffix, context.parentURL);
                if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
            }
        }
        return nextResolve(specifier, context);
    }
});
