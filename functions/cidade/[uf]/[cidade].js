import h from '../../../api/pagina.js';
import { rodar } from '../../../cloudflare/vercel.js';

// Antes um rewrite do vercel.json.
export const onRequest = (c) => rodar(h, c, `/api/pagina?tipo=cidade&id=${encodeURIComponent(c.params.uf)}&cidade=${encodeURIComponent(c.params.cidade)}`);
