// Cloudflare Pages Functions (01/12/2026: saída da Vercel, custo zero). Roda as funções de api/ (escritas no formato
// da Vercel: req/res do Node) sem reescrevê-las: monta um req/res equivalente e devolve um Response.
// Cada rota em functions/ só chama rodar(handler, contexto, urlInterna).
export async function rodar(handler, contexto, urlInterna) {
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
