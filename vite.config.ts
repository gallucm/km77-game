import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Junta modelos, luz y sonidos en assets/modelos.json. Solo para la vista privada. */
function packModels(): Plugin {
    let out = '';
    return {
        name: 'juntar-modelos',
        configResolved: (c) => void (out = join(c.root, c.build.outDir, 'assets')),
        closeBundle() {
            const pack: Record<string, string> = {};
            for (const f of readdirSync(out, { recursive: true, withFileTypes: true })) {
                if (!/\.(glb|bin|mp3)$/.test(f.name)) continue;
                const path = join(f.parentPath, f.name);
                pack[relative(out, path).replaceAll('\\', '/')] = readFileSync(path).toString('base64');
                rmSync(path);
            }
            writeFileSync(join(out, 'modelos.json'), JSON.stringify(pack));
        }
    };
}

export default defineConfig(({ mode }) => ({
    // Rutas relativas: la misma compilación sirve en cualquier carpeta.
    base: './',
    plugins: mode === 'vista' ? [packModels()] : [],
    build: { target: 'es2022', assetsDir: 'codigo', chunkSizeWarningLimit: 900, modulePreload: false }
}));
