// Función de Vercel: /api/ranking. La lógica está en server/ranking.ts.
import { handle } from '../server/ranking.ts';

export default { fetch: (request: Request) => handle(request, process.env) };
