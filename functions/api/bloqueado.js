import h from '../../api/bloqueado.js';
import { rodar } from '../../cloudflare/vercel.js';

export const onRequest = (c) => rodar(h, c);
