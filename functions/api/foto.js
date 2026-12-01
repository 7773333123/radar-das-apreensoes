import h from '../../api/foto.js';
import { rodar } from '../../cloudflare/vercel.js';

export const onRequest = (c) => rodar(h, c);
