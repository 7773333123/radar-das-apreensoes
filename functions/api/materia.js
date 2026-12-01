import h from '../../api/materia.js';
import { rodar } from '../../cloudflare/vercel.js';

export const onRequest = (c) => rodar(h, c);
