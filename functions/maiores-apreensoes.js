import h from '../api/pagina.js';
import { rodar } from '../cloudflare/vercel.js';

// Ranking do ano corrente.
export const onRequest = (c) => rodar(h, c, '/api/pagina?tipo=maiores');
