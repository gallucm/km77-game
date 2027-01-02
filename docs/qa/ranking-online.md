# Verificación del ranking online

Fecha: 2/1/2027. Rama: `feature/ranking-online`.

## Verificado

- `npm run check`: tipos, lint, formato, pruebas y build.
- Con un Redis local: mejor tiempo por persona, dos personas con el mismo nombre, freno de envíos, tope de 500 y datos ajenos intactos.
- En un navegador automatizado contra ese Redis: publicar al terminar, tabla de todos, base caída y reintento al volver a abrir.
- La función compila y se carga con `vercel build`.

## Pendiente

- Publicar desde el sitio real, con la base de Upstash.
- No hay forma de borrar un tiempo propio desde el juego.
