import h from '../../api/sitemap.js';
import { rodar } from '../../cloudflare/vercel.js';

export const onRequest = (c) => rodar(h, c);
