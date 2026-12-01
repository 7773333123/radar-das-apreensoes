import h from '../api/sitemap.js';
import { rodar } from '../cloudflare/vercel.js';

// Antes um rewrite do vercel.json.
export const onRequest = (c) => rodar(h, c, '/api/sitemap?tipo=noticias');
