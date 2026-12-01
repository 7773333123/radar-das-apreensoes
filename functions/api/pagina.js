import h from '../../api/pagina.js';
import { rodar } from '../../cloudflare/vercel.js';

export const onRequest = (c) => rodar(h, c);
