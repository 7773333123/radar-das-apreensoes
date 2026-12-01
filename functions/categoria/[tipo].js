import h from '../../api/pagina.js';
import { rodar } from '../../cloudflare/vercel.js';

// Antes um rewrite do vercel.json.
export const onRequest = (c) => rodar(h, c, `/api/pagina?tipo=categoria&id=${encodeURIComponent(c.params.tipo)}`);
