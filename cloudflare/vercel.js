// Cloudflare Pages Functions (01/12/2026: saída da Vercel, custo zero). Roda as funções de api/ (escritas no formato
// da Vercel: req/res do Node) sem reescrevê-las: monta um req/res equivalente e devolve um Response.
// Cada rota em functions/ só chama rodar(handler, contexto, urlInterna).
// Cache da borda (02/12/2026, Search Console: "o host teve problemas" e o Google reduziu o rastreamento de ~8 mil para
// ~1,5 mil páginas/dia). Resposta de função NÃO entra sozinha no cache da Cloudflare: sem isto, cada acesso (inclusive
// do Google) remontava a página baixando o feed do GitHub Pages. Agora GET com s-maxage fica guardado na borda
// (Cache API, gratuita) e a próxima visita recebe a cópia na hora. Falha do cache nunca derruba a página.
export async function rodar(handler, contexto, urlInterna) {
  const { request } = contexto;
  const cache = request.method === 'GET' && typeof caches !== 'undefined' ? caches.default : null;
  if (cache) {
    try { const guardada = await cache.match(request); if (guardada) return guardada; } catch { /* sem cache */ }
  }
  const resposta = await montar(handler, contexto, urlInterna);
  const cc = resposta.headers.get('Cache-Control') || '';
  if (cache && resposta.status === 200 && /s-maxage=\d+/.test(cc) && !resposta.headers.has('Set-Cookie')) {
    const guardar = resposta.clone();
    const h = new Headers(guardar.headers);
    h.set('Cache-Control', `public, max-age=${cc.match(/s-maxage=(\d+)/)[1]}`);
    const tarefa = cache.put(request, new Response(guardar.body, { status: 200, headers: h })).catch(() => {});
    if (contexto.waitUntil) contexto.waitUntil(tarefa);
  }
  return resposta;
}

async function montar(handler, contexto, urlInterna) {
  const { request, env } = contexto;
  if (typeof process !== 'undefined' && process.env && env) {
    for (const [k, v] of Object.entries(env)) if (typeof v === 'string') process.env[k] = v;
  }
  const u = new URL(request.url);
  const headers = {};
  request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  headers['x-forwarded-host'] = u.host;
  // Localização aproximada (país/estado/cidade) com os nomes que api/visita.js já lê (antes vinham da Vercel).
  const cf = request.cf || {};
  if (cf.country) headers['x-vercel-ip-country'] = encodeURIComponent(cf.country);
  if (cf.regionCode) headers['x-vercel-ip-country-region'] = encodeURIComponent(cf.regionCode);
  if (cf.city) headers['x-vercel-ip-city'] = encodeURIComponent(cf.city);
  const req = {
    url: urlInterna || (u.pathname + u.search),
    method: request.method,
    headers,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text(),
  };
  return await new Promise((ok, falha) => {
    const saida = new Headers();
    const res = {
      statusCode: 200,
      setHeader: (k, v) => saida.set(k, String(v)),
      getHeader: (k) => saida.get(k),
      end: (corpo) => {
        // s-maxage da Vercel vale como cache da borda da Cloudflare.
        const cc = saida.get('Cache-Control');
        if (cc && /s-maxage=(\d+)/.test(cc) && !saida.has('CDN-Cache-Control')) {
          saida.set('CDN-Cache-Control', `max-age=${cc.match(/s-maxage=(\d+)/)[1]}`);
        }
        ok(new Response(res.statusCode === 204 || res.statusCode === 301 || corpo == null ? null : corpo,
          { status: res.statusCode, headers: saida }));
      },
    };
    Promise.resolve(handler(req, res)).catch(falha);
  });
}
