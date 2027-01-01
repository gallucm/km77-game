import { defineConfig } from 'vite';

export default defineConfig({
    // Rutas relativas: la misma compilación sirve en cualquier carpeta.
    base: './',
    build: { target: 'es2022', assetsDir: 'codigo', chunkSizeWarningLimit: 900, modulePreload: false }
});
