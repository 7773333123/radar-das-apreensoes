import h from '../api/sitemap.js';
import { rodar } from '../cloudflare/vercel.js';

// Cloudflare grátis (10 ms por acesso, 02/12/2026): o sitemap vem pronto do GitHub Pages (scripts/baixar-dados.js) e
// passa direto, sem ser lido (ler o arquivo de MB estouraria o limite). Pages fora do ar: monta na hora.
const PRONTO = 'https://7773333123.github.io/radar-das-apreensoes/html/sitemap-noticias.xml';
export const onRequest = async (c) => {
  try {
    const r = await fetch(PRONTO, { signal: AbortSignal.timeout(9000) });
    if (r.ok) return new Response(r.body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
  } catch { /* monta na hora */ }
  return rodar(h, c, '/api/sitemap?tipo=noticias');
};
