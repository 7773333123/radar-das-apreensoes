import h from '../../api/pagina.js';
import { rodar } from '../../cloudflare/vercel.js';

// /maiores-apreensoes, /maiores-apreensoes/AAAA e /maiores-apreensoes/AAAA/UF (ranking do ano).
export const onRequest = (c) => {
  const [ano = '', uf = ''] = [].concat(c.params.caminho || []);
  return rodar(h, c, `/api/pagina?tipo=maiores&id=${encodeURIComponent(ano)}&uf=${encodeURIComponent(uf)}`);
};
