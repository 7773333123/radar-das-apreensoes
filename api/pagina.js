// Páginas próprias renderizadas no servidor (para o Google e para compartilhar):
//   /noticia/<i>-<titulo>    /estado/<UF>    /cidade/<UF>/<cidade>    /categoria/<tipo>
//   /relatorios              /relatorio/<AAAA-MM>
// Lê feed.json, feed_links.json e det/ publicados pelo próprio site (por HTTP, com cache).

const SITE = 'https://www.radardasapreensoes.com.br';
// ?v=<versão dos assets>, gravada na publicação (scripts/baixar-dados.js): código novo = endereço novo no navegador.
const VA = (() => { try { const v = require('./versao-assets.js'); return v ? `?v=${v}` : ''; } catch { return ''; } })();
const ESTADOS = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};
const PREP = { AC: 'no', AL: 'em', AP: 'no', AM: 'no', BA: 'na', CE: 'no', DF: 'no', ES: 'no', GO: 'em', MA: 'no', MT: 'em',
  MS: 'em', MG: 'em', PA: 'no', PB: 'na', PR: 'no', PE: 'em', PI: 'no', RJ: 'no', RN: 'no', RS: 'no', RO: 'em', RR: 'em',
  SC: 'em', SP: 'em', SE: 'em', TO: 'no' };
const SLUG_CAT = ['drogas', 'armas', 'contrabando', 'veiculos', 'dinheiro', 'ambientais', 'medicamentos', 'patrimoniais', 'outras'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MATERIAIS = [['coc', 'Cocaína', 'kg'], ['mac', 'Maconha', 'kg'], ['skh', 'Skunk e haxixe', 'kg'], ['cra', 'Crack', 'kg'], ['sin', 'Dry e ice', 'kg'],
  ['arm', 'Armas de fogo', 'un'], ['mun', 'Munições', 'un']];

// ---------- dados (em memória enquanto a função estiver aquecida) ----------
// As funções não levam cópia dos dados (limite de 250 MB da Vercel): buscam os arquivos
// estáticos já publicados pelo próprio site (/feed.json, /det/<lote>.json, /feed_links.json).
const VALIDADE = 5 * 60e3;
let cache = null;
let carregando = null;
// Dados no GitHub Pages (custo da Vercel, 25/11/2026); se o Pages falhar, a cópia publicada pelo próprio site.
const PAGES = 'https://7773333123.github.io/radar-das-apreensoes';
function base(req, local = false) {
  if (process.env.RADAR_DADOS_BASE) return process.env.RADAR_DADOS_BASE.replace(/\/$/, '');
  if (!local) return PAGES;
  const h = req && req.headers ? String(req.headers['x-forwarded-host'] || req.headers.host || '') : '';
  return /^[a-z0-9.-]+(:\d+)?$/i.test(h) && !/^localhost|^127\./.test(h) ? `https://${h}` : SITE;
}
// Arquivo local (montagem das páginas prontas em scripts/baixar-dados.js, RADAR_DADOS_BASE=<pasta>): lê do disco.
const FS = typeof process !== 'undefined' && process.getBuiltinModule ? process.getBuiltinModule('fs') : null;
async function buscarJSON(url, opcoes = {}) {
  if (url.startsWith('/') && FS) {
    try { return new Response(FS.readFileSync(url.split('?')[0]), { headers: { 'Content-Type': 'application/json' } }); } catch { return new Response('', { status: 404 }); }
  }
  const r = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(9000) });
  return r;
}
// CLOUDFLARE GRÁTIS = 10 ms de processamento por acesso (02/12/2026: "Workers CPU limit exceeded", 1.000+ vezes/dia).
// Ler o feed inteiro (dezenas de MB) estoura o limite e a página quebra. Na Cloudflare:
//  - estado, cidade, categoria, relatórios, ranking e sitemaps vêm PRONTOS do GitHub Pages (html/, montados em
//    scripts/baixar-dados.js a cada publicação dos dados): a função só repassa o arquivo;
//  - a notícia lê só o seu lote em nt/<i % NT>.json (~40 notícias, com as relacionadas já escolhidas);
//  - nada de ler a matéria original na hora (análise de HTML também estoura o limite).
const NO_WORKER = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
const NT = 2048;
const baseDados = () => (process.env.RADAR_DADOS_BASE ? process.env.RADAR_DADOS_BASE.replace(/\/$/, '') : PAGES);
const lotesNt = new Map();
async function loteNt(i, novo = false) {
  const k = i % NT;
  const g = lotesNt.get(k);
  if (g && !novo && Date.now() - g.t < VALIDADE) return g.p;
  if (lotesNt.size >= 64 && !g) lotesNt.delete(lotesNt.keys().next().value);
  // objeto = lote; null = ainda não há lotes publicados; undefined = falha (tenta o caminho antigo)
  const p = buscarJSON(`${baseDados()}/nt/${k}.json`).then((r) => (r.ok ? r.json() : r.status === 404 ? null : undefined)).catch(() => undefined);
  lotesNt.set(k, { t: Date.now(), p });
  return p;
}
async function noticiaDoLote(i, novo = false, salto = 0) {
  const s = await loteNt(i, novo);
  if (!s) return s;
  const e = s[String(i)];
  if (!e) return false;
  if (e.a && salto < 2) return noticiaDoLote(e.a, novo, salto + 1);
  const n = { ...e.n }, t = e.t || {};
  if (t.u) n.u = t.u;
  if (t.r) n.r = t.r;
  if (t.o) n.o = t.o;
  return { n, t, rel: e.rel || [], cats: s._c };
}
// As páginas prontas já foram publicadas? (marcador: html/relatorios.html; guardado por 5 min)
let prontas = null;
async function temProntas() {
  if (!prontas || Date.now() - prontas.t > VALIDADE) {
    prontas = { t: Date.now(), p: buscarJSON(`${baseDados()}/html/relatorios.html`, { method: 'HEAD' }).then((r) => r.ok).catch(() => false) };
  }
  return prontas.p;
}
// Página pronta no GitHub Pages: html/<caminho>.html (caminho = endereço canônico sem a barra inicial).
async function paginaPronta(caminho) {
  if (!/^[A-Za-z0-9][A-Za-z0-9/_.-]*$/.test(caminho) || caminho.includes('..')) return { status: 404 };
  try {
    const r = await buscarJSON(`${baseDados()}/html/${caminho}${/\.xml$/.test(caminho) ? '' : '.html'}`);
    if (r.status === 404) return { status: 404 };
    if (!r.ok) return null;
    return { status: 200, corpo: await r.text() };
  } catch { return null; }
}
async function carregar(req) {
  if (cache && Date.now() - cache.t < VALIDADE) return cache;
  if (carregando) return carregando;
  carregando = (async () => {
    let b = base(req);
    try {
      let r = await buscarJSON(`${b}/feed.json`, { headers: cache && cache.etag ? { 'If-None-Match': cache.etag } : {} }).catch(() => null);
      if (!r || (!r.ok && r.status !== 304)) {  // Pages fora do ar: cópia do próprio site
        b = base(req, true);
        r = await buscarJSON(`${b}/feed.json`);
      }
      if (r.status === 304 && cache) { cache.t = Date.now(); return cache; }
      if (!r.ok) throw new Error(`feed.json: HTTP ${r.status}`);
      const feed = await r.json();
      const porI = new Map(feed.noticias.map((n) => [n.i, n]));
      // Versões unidas a outra (duplicatas): o endereço antigo leva à notícia exibida.
      const alias = new Map();
      for (const n of feed.noticias) for (const o of n.o || []) if (o[2] && !porI.has(o[2])) alias.set(o[2], n.i);
      let indice = null;
      try { const ri = await buscarJSON(`${b}/anos/indice.json`); if (ri.ok) indice = await ri.json(); } catch { /* sem índice */ }
      cache = { t: Date.now(), etag: r.headers.get('etag'), base: b, feed, porI, alias, links: null, det: new Map(), indice, anos: new Map(), ids: null };
      return cache;
    } catch (e) {
      if (cache) { cache.t = Date.now() - VALIDADE + 60e3; return cache; }  // usa o que tem; tenta em 1 min
      throw e;
    }
  })().finally(() => { carregando = null; });
  return carregando;
}
function dados() {
  if (!cache) throw new Error('dados ainda não carregados (chame carregar)');
  return cache;
}
async function links() {
  const c = dados();
  if (!c.links) {
    c.links = buscarJSON(`${c.base}/feed_links.json`).then((r) => (r.ok ? r.json() : {})).catch(() => { c.links = null; return {}; });
  }
  return c.links;
}
async function detalhe(i) {
  const c = dados();
  const lote = i % 256; // mesmo LOTES de gerar_feed_site.py
  if (!c.det.has(lote)) {
    if (c.det.size >= 48) c.det.delete(c.det.keys().next().value);  // guarda no máximo 48 lotes
    c.det.set(lote, buscarJSON(`${c.base}/det/${lote}.json`).then((r) => (r.ok ? r.json() : {}))
      .catch(() => { c.det.delete(lote); return {}; }));
  }
  return (await c.det.get(lote))[String(i)] || {};
}
// Anos anteriores ao feed.json (anos/AAAA.json), carregados só quando uma página precisa
// (notícia antiga, relatório de mês antigo). Guarda no máximo 3 anos na memória.
async function anoArquivo(a) {
  const c = dados();
  a = String(a);
  if (!(c.indice?.arquivos || []).includes(a)) return [];
  if (!c.anos.has(a)) {
    if (c.anos.size >= 3) c.anos.delete(c.anos.keys().next().value);
    c.anos.set(a, buscarJSON(`${c.base}/anos/${a}.json`).then((r) => (r.ok ? r.json() : { noticias: [] }))
      .then((d) => { const lista = d.noticias || []; lista._porI = new Map(lista.map((n) => [n.i, n])); return lista; })
      .catch(() => { c.anos.delete(a); return []; }));
  }
  return c.anos.get(a);
}
async function anoDaNoticia(i) {
  const c = dados();
  if (!c.ids) {
    c.ids = buscarJSON(`${c.base}/anos/ids.json`).then((r) => (r.ok ? r.json() : {}))
      .then((d) => { const m = new Map(); for (const [a, lista] of Object.entries(d)) for (const x of lista) m.set(x, a); return m; })
      .catch(() => { c.ids = null; return new Map(); });
  }
  return (await c.ids).get(i);
}
async function buscarNoticia(i) {
  const n = dados().porI.get(i) || (dados().alias && dados().porI.get(dados().alias.get(i)));
  if (n) return n;
  const a = await anoDaNoticia(i);
  return a ? ((await anoArquivo(a))._porI || new Map()).get(i) || null : null;
}
// Notícia com os campos completos (link original, resumo inteiro, links das outras fontes),
// que o feed publicado deixa em det/.
async function noticiaCompleta(i, novo = false) {
  let lote = await noticiaDoLote(i, novo);
  if (lote) return lote;
  if (lote === false) return null;
  // Na Cloudflare (dono, 27/12/2026: Search Console com 69 páginas "Erro no servidor (5xx)"): lote fora do ar por um
  // instante caía no caminho antigo, que lê o feed inteiro e estoura os 10 ms de processamento. Tenta o lote de novo;
  // sem ele, responde 503 "volte em 2 min" (o Google tenta de novo) em vez de travar.
  if (NO_WORKER) {
    lote = await noticiaDoLote(i, true);
    if (lote) return lote;
    if (lote === false) return null;
    const e = new Error('lote indisponível'); e.temporario = true; throw e;
  }
  await carregar(null);  // sem lotes publicados ainda: caminho antigo (feed inteiro)
  const n = await buscarNoticia(i);
  if (!n) return null;
  const t = await detalhe(i);
  const c = { ...n };
  if (t.u) c.u = t.u;
  if (t.r) c.r = t.r;
  if (t.o) c.o = t.o;
  if (!c.u) { const l = (await links())[i]; if (l) c.u = l; }
  return { n: c, t };
}

// ---------- utilidades ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Vídeos publicados pelo órgão oficial na nota (25/11/2026): baixam só quando o leitor aperta play.
function videoHTML(t) {
  const arquivos = (Array.isArray(t.v) ? t.v : []).map((v) => urlOk(v)).filter((u) => u.startsWith('https://'));
  const yt = (Array.isArray(t.yt) ? t.yt : []).filter((id) => /^[\w-]{11}$/.test(id));
  const ig = (Array.isArray(t.ig) ? t.ig : []).filter((c) => /^(?:reel|p)\/[\w-]{5,40}$/.test(c));
  if (!arquivos.length && !yt.length && !ig.length) return '';
  return `<section class="reader-video" aria-label="Vídeo do órgão oficial"><h2>▶ Vídeo da ocorrência</h2>` +
    arquivos.map((u) => `<video controls preload="none" playsinline src="${esc(u)}"></video>`).join('') +
    yt.map((id) => `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="Vídeo do órgão oficial" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`).join('') +
    ig.map((c) => `<div class="ig"><iframe src="https://www.instagram.com/${c}/embed/" title="Vídeo do órgão oficial no Instagram" loading="lazy" allow="encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`).join('') +
    `<p class="reader-credit">Vídeo: ${esc(t.vf || 'órgão oficial')}. Direitos reservados ao órgão.</p></section>`;
}
const urlOk = (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 12).join('-');
const urlNoticia = (n) => `/noticia/${n.i}-${slug(n.t)}`;
const urlCidade = (uf, cid) => `/cidade/${uf}/${slug(cid)}`;
// Cidades com notícias: [[uf, cidade, quantidade], ...] da maior para a menor.
function cidades() {
  const { feed } = dados();
  if (feed._cidades) return feed._cidades;
  const m = new Map();
  for (const n of feed.noticias) if (n.cid && n.uf) { const k = `${n.uf}|${n.cid}`; m.set(k, (m.get(k) || 0) + 1); }
  feed._cidades = [...m].map(([k, v]) => [...k.split('|'), v]).sort((a, b) => b[2] - a[2]);
  return feed._cidades;
}
// Só vão para o índice do Google as notícias com conteúdo próprio relevante: o
// Google penaliza sites com milhares de páginas parecidas e pouco valor próprio.
// Notícia com texto na página = indexável (dono, 27/12/2026: Search Console com 13,3 mil "noindex", entre elas apreensões com
// trecho de ~70% da reportagem; a regra olhava só o resumo curto do feed). t = campos completos do lote (trecho tr, texto s/sx).
// COM_TEXTO: ids com trecho/texto, preenchido na publicação (scripts/baixar-dados.js) para o sitemap, que só vê o feed.
const COM_TEXTO = new Set();
const temTexto = (t) => Boolean(t && ((t.tr && t.tr.length >= 200) || t.s || (Array.isArray(t.sx) && t.sx.length)));
const indexavel = (n, t) => Boolean(n.x || n.q || (n.o && n.o.length) || (n.r && (n.r.length >= 200 || n.r.endsWith('…'))) || n.g
  || temTexto(t) || COM_TEXTO.has(n.i));
const data = (n) => (n.d ? new Date(n.d.length === 16 ? n.d + 'Z' : n.d) : null);
const fmtData = (d, hora = false) => (d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric',
  ...(hora ? { hour: '2-digit', minute: '2-digit' } : {}) }) : '');
const num = (v, casas = 0) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const qtd = (v, u) => (u === 'kg' ? (v >= 1000 ? `${num(v / 1000, 1)} t` : `${num(v, v < 10 ? 1 : 0)} kg`) : num(v));
const corta = (t, n) => (t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t);
const paragrafos = (t) => String(t || '').split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p class="reader-text">${esc(p.trim())}</p>`).join('');

// Nomes das editorias sem carregar o feed (a notícia na Cloudflare lê só o seu lote, que traz _c).
const CATS_PADRAO = ['Drogas e entorpecentes', 'Armas e munições', 'Contrabando e descaminho', 'Veículos', 'Dinheiro e valores',
  'Crimes ambientais', 'Medicamentos e produtos', 'Operações patrimoniais', 'Outras apreensões'];
const categorias = () => (cache && cache.feed.categorias) || CATS_PADRAO;
function cabecalho(atual) {
  const nav = [['/', 'Notícias'], ['/observatorio', 'Observatório'], ['/relatorios', 'Relatórios']];
  return `<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header class="masthead"><div class="wrap brandbar">
<a class="brand" href="/" aria-label="Radar das Apreensões — página inicial"><svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3C19 3 9 13 9 26c0 17 23 35.5 23 35.5S55 43 55 26C55 13 45 3 32 3z" fill="#b3261e"/><path d="M24.5 40V14.5h9a8 8 0 0 1 0 16h-9" fill="none" stroke="#fff" stroke-width="5.4" stroke-linejoin="round"/><path d="M31.5 30.5l9.5 9.5" stroke="#fff" stroke-width="5.4" stroke-linecap="round"/><path d="M40.5 9.6a11 11 0 0 1 7.9 7.9" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><path d="M40.6 13.8a6.6 6.6 0 0 1 3.6 3.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".9"/></svg>
<span class="brand-name"><b>RADAR</b><span>das Apreensões</span></span></a>
<nav class="mainnav" aria-label="Seções do site">${nav.map(([h, t]) => `<a href="${h}"${t === atual ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
<a class="ig-top" href="https://www.instagram.com/radardasapreensoes/" target="_blank" rel="noopener noreferrer" aria-label="Siga o Radar das Apreensões no Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 4.7a5.1 5.1 0 1 0 0 10.2 5.1 5.1 0 0 0 0-10.2zm0 8.4a3.3 3.3 0 1 1 0-6.6 3.3 3.3 0 0 1 0 6.6zm5.3-9.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></svg><span>Siga</span></a>
<form class="searchbox" action="/" method="get" role="search" id="formBuscaPagina"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
<label class="sr" for="buscaTopo">Pesquisar notícias</label><input type="search" id="buscaTopo" name="q" placeholder="Buscar" autocomplete="off" enterkeyhint="search"></form>
</div><nav class="wrap sections" aria-label="Tipos de apreensão">${categorias().slice(0, 8).map((c, k) =>
    `<a href="/categoria/${SLUG_CAT[k]}">${esc(c)}</a>`).join('')}</nav></header>`;
}
const IG_CARD = '<a class="ig-card" href="https://www.instagram.com/radardasapreensoes/" target="_blank" rel="noopener noreferrer"><span class="ig-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 4.7a5.1 5.1 0 1 0 0 10.2 5.1 5.1 0 0 0 0-10.2zm0 8.4a3.3 3.3 0 1 1 0-6.6 3.3 3.3 0 0 1 0 6.6zm5.3-9.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></svg></span><span class="ig-tx"><b>Siga o Radar no Instagram</b><small>As maiores apreensões do dia em vídeo · @radardasapreensoes</small></span><span class="ig-btn">Seguir</span></a>';
const RODAPE = `<footer class="footer"><div class="wrap cols">
<div><h4>Radar das Apreensões</h4><p>O conteúdo das reportagens pertence aos veículos de origem; cada notícia leva à fonte original.</p></div>
<div><h4>Navegue</h4><p><a href="/observatorio">Observatório</a> · <a href="/relatorios">Relatórios mensais</a> · <a href="/maiores-apreensoes">Maiores apreensões do ano</a></p><p><a href="/sobre">Sobre e expediente</a></p><p><a href="https://www.instagram.com/radardasapreensoes/" target="_blank" rel="noopener noreferrer">Instagram @radardasapreensoes</a></p></div>
<div><h4>Transparência</h4><p><a href="/termos">Termos de uso</a> · <a href="/privacidade">Privacidade</a></p><p><a href="/remocao">Correções e pedidos de remoção</a></p>
<p><button type="button" class="theme-toggle" id="tema">Alternar tema claro/escuro</button></p></div>
</div></footer>`;

function pagina({ titulo, descricao, canonico, imagem, atual, corpo, jsonld, indexar = true }) {
  const og = urlOk(imagem) || `${SITE}/img/og.png`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title><meta name="description" content="${esc(descricao)}"><link rel="canonical" href="${SITE}${canonico}">
${indexar ? '' : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="${jsonld && jsonld['@type'] === 'NewsArticle' ? 'article' : 'website'}"><meta property="og:site_name" content="Radar das Apreensões">
<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(descricao)}"><meta property="og:url" content="${SITE}${canonico}">
<meta property="og:image" content="${esc(og)}"><meta property="og:locale" content="pt_BR"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff"><link rel="icon" href="/favicon.ico?v=3" sizes="48x48"><link rel="icon" href="/img/icone-192.png?v=3" type="image/png" sizes="192x192"><link rel="icon" href="/img/favicon.svg?v=3" type="image/svg+xml"><link rel="icon" href="/img/favicon-32.png?v=3" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="/img/apple-touch-icon.png?v=3"><link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/source-serif-4.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/radar.css${VA}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
<script type="module" src="/assets/pagina.js${VA}"></script><script src="/assets/dono.js${VA}"></script><script defer src="/assets/visita.js${VA}"></script><script defer src="/_vercel/insights/script.js"></script></head>
<body data-pagina="estatica">${cabecalho(atual)}<main id="conteudo" class="wrap" tabindex="-1">${corpo}</main>${RODAPE}</body></html>`;
}

// Texto completo (nota oficial ou licença aberta) como o órgão editou:
// "## " = intertítulo, "• " = item de lista, o resto são parágrafos.
function textoOriginalHTML(paragrafos) {
  let html = '', lista = [];
  const fechar = () => { if (lista.length) { html += `<ul class="tx-lista">${lista.join('')}</ul>`; lista = []; } };
  for (const p of paragrafos) {
    if (p.startsWith('• ')) { lista.push(`<li>${esc(p.slice(2))}</li>`); continue; }
    fechar();
    html += p.startsWith('## ') ? `<h3 class="tx-sub">${esc(p.slice(3))}</h3>` : `<p class="reader-text">${esc(p)}</p>`;
  }
  fechar();
  return html;
}

// Resumo do Radar: "O que aconteceu" em destaque; ação, envolvidos e órgãos em
// cartões; quem noticiou em etiquetas.
const ICONE_SECAO = {
  'Como foi a ação': '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  'Envolvidos e próximos passos': '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  'Quem atuou': '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
};
// Transparência (21/11/2026): todas as fontes da notícia, com data e hora de cada publicação,
// a primeira publicação marcada e a fonte primária (órgão público) identificada.
function fontesHTML(n) {
  const lista = [[n.f, n.u, n.d, true], ...(n.o || []).map((o) => [o[0], o[1], o[3] || '', false])].filter((x) => x[0]);
  if (lista.length < 2 && !n.fp) return '';
  const quando = (s) => (s ? data({ d: s }) : null);
  const primeira = lista.map((x) => x[2]).filter(Boolean).sort()[0];
  lista.sort((a, b) => String(a[2] || '9').localeCompare(String(b[2] || '9')));
  const itens = lista.map(([f, u, dd, principal]) => {
    const nome = urlOk(u) ? `<a href="${esc(urlOk(u))}" target="_blank" rel="noopener noreferrer">${esc(f)}</a>` : esc(f);
    const marcas = [principal && n.fp ? 'fonte primária (órgão público)' : '', lista.length > 1 && dd && dd === primeira ? 'primeira publicação' : '',
      principal ? 'versão exibida aqui' : ''].filter(Boolean);
    return `<li>${nome}${dd ? ` <span class="fonte-quando">${esc(fmtData(quando(dd), true))}</span>` : ''}${marcas.length ? ` <em>· ${marcas.join(' · ')}</em>` : ''}</li>`;
  }).join('');
  return `<section class="bloco fontes-lista"><header class="bloco-cab"><h2>Fontes desta notícia</h2><p>${lista.length} ${lista.length === 1 ? 'fonte' : 'fontes'}, ` +
    `da primeira à última publicação. A versão exibida segue a ordem: fonte primária (órgão público), matéria de licença livre ` +
    `(exibida na íntegra), quem publicou primeiro, veículo do estado do fato e, por fim, a reportagem mais completa.</p></header><ul>${itens}</ul></section>`;
}

function radarHTML(secoes, veiculos) {
  if (!secoes.length) return '';
  const icone = (t) => (ICONE_SECAO[t] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_SECAO[t]}</svg>` : '');
  const lead = secoes.find(([t]) => t === 'O que aconteceu' || !t);
  const cartoes = secoes.filter(([t]) => ICONE_SECAO[t]);
  const importa = secoes.find(([t]) => t === 'Por que importa');
  const entenda = secoes.find(([t]) => t === 'Entenda');
  // "Skunk: variedade... Fuzil: arma..." -> pares termo/explicação.
  const termos = entenda ? entenda[1].split(/\s(?=[A-ZÀ-Ý][\wÀ-ÿ -]{1,40}: )/).map((x) => x.split(/: (.+)/s)).filter((x) => x[1]) : [];
  return `<section class="bloco radar"><header class="bloco-cab"><h2>Resumo do Radar</h2><p>Redigido pelo Radar a partir dos fatos publicados${veiculos && veiculos.length > 1 ? ` por ${veiculos.length} fontes` : ''}</p></header>` +
    (lead ? `<p class="rs-lead">${esc(lead[1])}</p>` : '') +
    (importa ? `<div class="rs-importa"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.9L22 9.3l-5.4 4.8 1.6 7.2L12 17.6 5.8 21.3l1.6-7.2L2 9.3l7.1-.4z"/></svg>Por que importa</h3><p>${esc(importa[1])}</p></div>` : '') +
    (cartoes.length ? `<div class="rs-cards">${cartoes.map(([t, x]) => `<section class="rs-card"><h3>${icone(t)}${esc(t)}</h3><p>${esc(x)}</p></section>`).join('')}</div>` : '') +
    (termos.length ? `<div class="rs-entenda"><h3>Entenda</h3><dl>${termos.map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl></div>` : '') +
    (veiculos.length > 1 ? `<div class="rs-veiculos"><h3>Quem noticiou</h3><ul>${veiculos.map((v) => `<li>${esc(v)}</li>`).join('')}</ul></div>` : '') +
    '</section>';
}

function kicker(n, cats) {
  const c = (n.c || [])[0];
  return `<div class="kicker">${c != null ? `<a href="/categoria/${SLUG_CAT[c]}">${esc(cats[c])}</a>` : 'Em classificação'}` +
    `${n.cid && n.uf ? ` · <a class="uf" href="${urlCidade(n.uf, n.cid)}">${esc(n.cid)} (${n.uf})</a>`
      : n.uf ? ` · <a class="uf" href="/estado/${n.uf}">${esc(ESTADOS[n.uf])}</a>` : ''}</div>`;
}
function itemLista(n, cats) {
  const foto = urlOk(n.img);
  return `<li><a class="story" href="${urlNoticia(n)}"><div>${kicker({ ...n, c: n.c }, cats).replace(/<a [^>]*>|<\/a>/g, '')}` +
    `<h3 class="headline">${esc(n.t)}</h3><div class="meta">${esc(fmtData(data(n)))} · ${esc(n.f || '')}` +
    `${n.o && n.o.length ? ` · <span class="sources">+${n.o.length} ${n.o.length === 1 ? 'fonte' : 'fontes'}</span>` : ''}</div></div>` +
    `<div class="media" data-cat="${(n.c || [8])[0]}"><img src="${esc(foto || `/api/foto?i=${n.i}`)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-ph></div></a></li>`;
}
const lista = (itens, cats) => `<ol class="news">${itens.map((n) => itemLista(n, cats)).join('')}</ol>`;

function somar(itens) {
  const s = {};
  for (const n of itens) for (const [k, v] of Object.entries(n.q || {})) s[k] = (s[k] || 0) + v;
  return s;
}
function kpis(itens) {
  const s = somar(itens);
  const linhas = [['Notícias', num(itens.length)],
    ['Cocaína', '≈ ' + qtd(s.coc || 0, 'kg')], ['Maconha e skunk', '≈ ' + qtd((s.mac || 0) + (s.skh || 0), 'kg')],
    ['Armas de fogo', '≈ ' + num(s.arm || 0)], ['Munições', '≈ ' + num(s.mun || 0)],
    ['Veículos de imprensa', num(new Set(itens.flatMap((n) => [n.f, ...(n.o || []).map((o) => o[0])]).filter(Boolean)).size)]];
  return `<dl class="kpis kpis-4">${linhas.map(([k, v]) => `<div class="kpi"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}

// ---------- páginas ----------
// Notícia ainda sem trecho ou sem fotos da matéria: lê o original na hora (até 4,5 s).
async function completar(n, t) {
  if (NO_WORKER) return t;
  const falta = !(Array.isArray(t.p) && t.p.length) && !t.tr;
  const poucasFotos = !n.sf && !(Array.isArray(t.g) && t.g.length > 1);  // sf: foto da fonte tem marca d'água
  if (!falta && !poucasFotos) return t;
  try {
    const { lerNoticia } = require('./_extrair.js');
    const r = await Promise.race([lerNoticia(n, (await links())[n.i]), new Promise((ok) => setTimeout(() => ok(null), 4500))]);
    if (!r) return t;
    const novo = { ...t };
    if (falta && r.p) Object.assign(novo, { p: r.p, l: r.l });
    else if (falta && r.tr) Object.assign(novo, { tr: r.tr, tt: r.tt });
    if (poucasFotos && Array.isArray(r.g) && r.g.length > (t.g || []).length) novo.g = r.g;
    if (r.u) novo._u = r.u;
    return novo;
  } catch { return t; }
}

function compartilharHTML(n) {
  const link = SITE + urlNoticia(n);
  const origem = (o) => `${link}?utm_source=${o}&utm_medium=compartilhamento`;  // medição (assets/medir.js)
  const wa = `https://wa.me/?text=${encodeURIComponent(`${n.t} — Radar das Apreensões\n${origem('whatsapp')}`)}`;
  return `<div class="share-bar" aria-label="Compartilhar"><a class="share-wa" href="${esc(wa)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>Enviar no WhatsApp</a>` +
    `<button type="button" class="share-btn" data-copiar="${esc(origem('link'))}">Copiar link</button>` +
    `<button type="button" class="share-btn" data-compartilhar="${esc(origem('celular'))}" data-titulo="${esc(n.t)}">Compartilhar</button></div>`;
}

async function paginaNoticia(i, novo = false) {
  const comp = await noticiaCompleta(i, novo);
  if (!comp) return null;
  const { n } = comp;
  const cats = comp.cats || dados().feed.categorias;
  const t = await completar(n, comp.t);
  const url = urlOk(n.u) || urlOk(t._u || '');
  const d = data(n);
  const fotos = (Array.isArray(t.g) && t.g.length ? t.g : [n.img]).map(urlOk).filter(Boolean);
  const f = t.f || {};
  const ficha = [
    ['Apreendido', (f.apreendido || []).join(', ')],
    ['Onde', [(f.cidades || []).join(', ') || ESTADOS[n.uf] || '', f.rodovia ? `rodovia ${f.rodovia}` : ''].filter(Boolean).join(' · ')],
    ['Quem atuou', (f.orgaos || []).join(', ')],
    ['Presos', (f.presos_iniciais && f.presos_iniciais.length ? f.presos_iniciais.join(', ') + (f.presos > f.presos_iniciais.length ? ` (${num(f.presos)} no total)` : '')
      : f.presos ? `${num(f.presos)} ${f.presos === 1 ? 'pessoa' : 'pessoas'}` : (f.presos_texto ? 'Sim, segundo a reportagem' : ''))],
    ['Como', (f.como || []).join(', ')],
    ['Onde estava', [(f.esconderijo || []).join(', '), f.veiculo || ''].filter(Boolean).join(' · ')],
    ['Crimes citados', (f.crimes || []).join(', ')],
    ['Mandados', f.mandados || ''], ['Operação', f.operacao || ''], ['Valores citados', f.valor || ''],
    ['Publicado em', fmtData(d, true)],
  ].filter(([, v]) => v);
  const secoes = Array.isArray(t.sx) && t.sx.length ? t.sx : (t.s ? String(t.s).split(/\n{2,}/).filter(Boolean).map((p) => ['', p]) : []);
  const radar = radarHTML(secoes, [n.f, ...(n.o || []).map((o) => o[0])].filter(Boolean));
  const botao = url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Ler a reportagem completa em ${esc(n.f)} ↗</a>` : '';
  const cab = (titulo) => `<header class="bloco-cab"><h2>${titulo}</h2><p><strong>${esc(n.f || '')}</strong> · ${esc(fmtData(d))}</p></header>`;
  let fonte = '';
  if (Array.isArray(t.p) && t.p.length) {
    fonte = `<section class="bloco fonte-card">${cab('Texto completo')}<div class="fonte-texto">${textoOriginalHTML(t.p)}</div>` +
      `<footer class="fonte-pe"><span>${t.l === 'oficial' ? `Comunicado oficial de ${esc(n.f)}, reproduzido na íntegra com crédito.`
        : `Reproduzido de ${esc(n.f)} sob a licença ${esc(t.l)}, que permite a reprodução com crédito.`}</span>${botao}</footer></section>`;
  } else {
    const trecho = t.tr && t.tr.length > (n.r || '').length ? t.tr : n.r;
    const pct = t.tr && t.tt ? Math.min(100, Math.max(1, Math.round((t.tr.length / t.tt) * 100))) : 0;
    if (trecho && t.trf && trecho === t.tr) {
      // Trecho de outra fonte da mesma notícia (a exibida ainda sem texto): crédito e link dela (gerar_feed_site).
      const lk = /^https?:\/\//.test(t.tru || '') ? t.tru : '';
      fonte = `<section class="bloco fonte-card"><header class="bloco-cab"><h2>O que diz a fonte</h2><p><strong>${esc(t.trf)}</strong></p></header>` +
        `<blockquote class="reader-quote">${paragrafos(trecho)}</blockquote><footer class="fonte-pe"><span>Trecho da reportagem de ${esc(t.trf)}, reproduzido com crédito.</span>` +
        `${lk ? `<a class="btn" href="${esc(lk)}" target="_blank" rel="noopener noreferrer">Ler a reportagem completa em ${esc(t.trf)} ↗</a>` : botao}</footer></section>`;
    } else if (trecho) {
      fonte = `<section class="bloco fonte-card">${cab('O que diz a fonte')}<blockquote class="reader-quote">${paragrafos(trecho)}</blockquote>` +
        `<footer class="fonte-pe"><span>${t.tr ? `Trecho da reportagem${pct ? `, cerca de ${pct}% do texto original` : ''}, reproduzido com crédito.` : 'Resumo publicado pelo veículo, reproduzido com crédito.'}</span>${botao}</footer></section>`;
    } else if (botao) {
      fonte = `<section class="bloco fonte-card">${cab('O que diz a fonte')}<footer class="fonte-pe"><span>O trecho da reportagem ainda está sendo preparado. O texto completo e as fotos estão no site de origem.</span>${botao}</footer></section>`;
    }
  }
  // Relacionadas: mesmo estado e tipo, mais próximas no tempo.
  const relacionadas = comp.rel || relacionadasDe(dados().feed.noticias, n);
  const descricao = corta((t.s || n.r || n.t).split('\n')[0], 160);
  const corpo = `<article class="artigo">${kicker(n, cats)}<h1 class="art-titulo">${esc(n.t)}</h1>
<div class="meta">${esc(fmtData(d, true))} · ${n.fp ? 'Fonte primária: ' : ''}${esc(n.f || '')}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">ver original ↗</a>` : ''}</div>
${compartilharHTML(n)}
${fotos.length ? `<div class="art-fotos">${fotos.map((src, k) => `<img src="${esc(src)}" alt="${k ? '' : esc(n.t)}" ${k ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" referrerpolicy="no-referrer">`).join('')}</div>
${fotos.length > 1 ? `<p class="reader-note">${fotos.length} fotos · deslize para ver todas. Imagens: ${esc(n.fc || n.f)}.</p>` : `<p class="reader-note">Imagem: ${esc(n.fc || n.f)}.</p>`}` : ''}
${videoHTML(t)}
${ficha.length ? `<section class="em-resumo" aria-label="Em resumo"><h2>Em resumo</h2><dl>${ficha.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>` : ''}
${radar}
${IG_CARD}
${fonte}
${fontesHTML(n)}
</article>
${relacionadas.length ? `<div class="section-head"><h2>Mais de ${esc(cats[(n.c || [8])[0]])} ${n.uf ? `${PREP[n.uf]} ${esc(ESTADOS[n.uf])}` : ''}</h2><a href="/estado/${n.uf}">Ver o estado →</a></div>${lista(relacionadas, cats)}` : ''}`;
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle', headline: corta(n.t, 110), datePublished: d ? d.toISOString() : undefined,
    image: fotos.slice(0, 3), description: descricao, mainEntityOfPage: `${SITE}${urlNoticia(n)}`,
    isBasedOn: url || undefined, author: { '@type': 'Organization', name: n.f || 'Radar das Apreensões' },
    publisher: { '@type': 'Organization', name: 'Radar das Apreensões', logo: { '@type': 'ImageObject', url: `${SITE}/img/icone-512.png` } },
  };
  return { html: pagina({ titulo: `${corta(n.t, 90)} | Radar das Apreensões`, descricao, canonico: urlNoticia(n), imagem: fotos[0], atual: 'Notícias', corpo, jsonld, indexar: indexavel(n, t) }), canonico: urlNoticia(n) };
}

function relacionadasDe(noticias, n) {
  const d = data(n);
  return noticias.filter((x) => x.i !== n.i && x.uf && x.uf === n.uf && (x.c || [])[0] === (n.c || [])[0])
    .sort((a, b) => Math.abs(data(a) - d) - Math.abs(data(b) - d)).slice(0, 6);
}

// Mini-painel das páginas de estado e cidade (24/11/2026): números dos últimos 30 dias, posição do
// estado no país e notícias mês a mês, em SVG leve desenhado no servidor. Sem "% vs. mês anterior":
// a variação refletiria o crescimento da cobertura do Radar (fontes novas), não das apreensões.
function painelLocal(itens, agora, posicao = '') {
  const r30 = itens.filter((n) => data(n) && agora - data(n) <= 30 * 864e5);
  const s30 = somar(r30);
  const drogas = (s) => ['coc', 'mac', 'skh', 'cra', 'sin', 'dro'].reduce((t, k) => t + (s[k] || 0), 0);
  const meses = [];
  const d0 = new Date(agora);
  for (let k = 11; k >= 0; k--) {
    const d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - k, 1));
    meses.push(d.toISOString().slice(0, 7));
  }
  let porMes = meses.map((m) => itens.filter((n) => (n.d || '').startsWith(m)).length);
  // Meses antes do início da cobertura recente ficam de fora (apareceriam zerados).
  while (porMes.length > 3 && !porMes[0]) { porMes = porMes.slice(1); meses.shift(); }
  const ultimo = porMes.length - 1;
  const max = Math.max(1, ...porMes);
  const NOMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const barras = porMes.map((v, k) => {
    const h = Math.max(2, Math.round(v / max * 90));
    const mes = NOMES[+meses[k].slice(5, 7) - 1];
    return `<g><rect x="${k * 30 + 4}" y="${100 - h}" width="22" height="${h}" rx="3"${k === ultimo ? ' class="atual"' : ''}><title>${mes}/${meses[k].slice(2, 4)}: ${num(v)} notícias${k === ultimo ? ' (mês em andamento)' : ''}</title></rect>` +
      `<text x="${k * 30 + 15}" y="114" text-anchor="middle">${mes}</text></g>`;
  }).join('');
  const card = (rot, val, extra = '') => `<div class="hp-card"><dt>${esc(rot)}</dt><dd>${val}</dd>${extra}</div>`;
  return `<section class="hoje-painel local-painel"><div class="hp-head"><h2>Últimos 30 dias</h2>${posicao ? `<span class="hp-hora">${esc(posicao)}</span>` : ''}</div>` +
    `<dl class="hp-grid">` +
    card('Apreensões noticiadas', num(r30.length)) +
    card('Drogas', '≈ ' + esc(qtd(drogas(s30), 'kg'))) +
    card('Armas de fogo', num((s30.arm || 0) + (s30.fuz || 0))) +
    card('Munições', num(s30.mun || 0)) +
    card('Veículos de imprensa', num(new Set(r30.flatMap((n) => [n.f, ...(n.o || []).map((o) => o[0])]).filter(Boolean)).size)) +
    `</dl><h3 class="lp-sub">Notícias no Radar por mês</h3><svg class="lp-meses" viewBox="0 0 ${porMes.length * 30} 118" role="img" aria-label="Notícias por mês nos últimos 12 meses">${barras}</svg>` +
    `<p class="note">Quantidades informadas pela imprensa; apreensões sem peso divulgado não entram na soma. O número de notícias por mês também acompanha a ampliação das fontes do Radar. Sem valor de estatística oficial.</p></section>`;
}

function paginaLista({ titulo, h1, intro, itens, canonico, atual, rodape = '', indexar = true, posicao = '' }) {
  const { feed } = dados();
  const agora = Date.now();
  const r30 = itens.filter((n) => data(n) && agora - data(n) <= 30 * 864e5);
  const r365 = itens.filter((n) => data(n) && agora - data(n) <= 365 * 864e5);
  const recentes = [...itens].sort((a, b) => (b.d || '').localeCompare(a.d || '')).slice(0, 60);
  const corpo = `<header class="pg-head"><h1 class="art-titulo">${esc(h1)}</h1><p class="dek">${esc(intro)}</p></header>
${painelLocal(itens, agora, posicao)}
<div class="duas"><section class="panel"><h3>Últimos 30 dias</h3>${kpis(r30)}</section><section class="panel"><h3>Últimos 12 meses</h3>${kpis(r365)}</section></div>
<p class="note">Valores estimados com base nas quantidades informadas pela imprensa. Apreensões sem peso divulgado não integram a soma. Dados de caráter informativo, sem valor de estatística oficial.</p>
<div class="section-head"><h2>Notícias mais recentes</h2><span class="count">${num(itens.length)} no acervo</span></div>${lista(recentes, feed.categorias)}${rodape}`;
  return pagina({ titulo: `${titulo} | Radar das Apreensões`, descricao: intro, canonico, atual, corpo, indexar });
}

function paginaEstado(uf) {
  const { feed } = dados();
  if (!ESTADOS[uf]) return null;
  const itens = feed.noticias.filter((n) => n.uf === uf);
  const nome = ESTADOS[uf];
  // Posição do estado no país em notícias dos últimos 30 dias.
  const agora = Date.now(), cont = {};
  for (const n of feed.noticias) if (n.uf && data(n) && agora - data(n) <= 30 * 864e5) cont[n.uf] = (cont[n.uf] || 0) + 1;
  const ordem = Object.keys(cont).sort((a, b) => cont[b] - cont[a]);
  const pos = ordem.indexOf(uf) + 1;
  return { html: paginaLista({
    posicao: pos ? `${pos}º estado com mais notícias no país` : '',
    titulo: `Apreensões ${PREP[uf]} ${nome}`, h1: `Apreensões ${PREP[uf]} ${nome}`, canonico: `/estado/${uf}`, atual: 'Notícias', itens,
    intro: `Notícias de apreensões de drogas, armas, contrabando e outros bens ${PREP[uf]} ${nome}, reunidas de veículos de imprensa e órgãos públicos e atualizadas o dia todo.`,
    rodape: listaCidades(uf) + `<p class="more"><a class="btn ghost" href="/maiores-apreensoes/${new Date().getUTCFullYear()}/${uf}">Maiores apreensões do ano ${PREP[uf]} ${esc(nome)}</a> <a class="btn ghost" href="/#uf=${uf}">Ver todas e filtrar</a> <a class="btn ghost" href="/observatorio#uf=${uf}">Abrir no Observatório</a></p>`,
  }), canonico: `/estado/${uf}` };
}

function listaCidades(uf) {
  const lista = cidades().filter(([u, , v]) => u === uf && v >= 2).slice(0, 60);
  if (!lista.length) return '';
  return `<div class="section-head"><h2>Cidades com mais notícias</h2></div><ul class="chips-cidades">` +
    lista.map(([u, c, v]) => `<li><a href="${urlCidade(u, c)}">${esc(c)} <span>${num(v)}</span></a></li>`).join('') + '</ul>';
}

function paginaCidade(uf, s) {
  const { feed } = dados();
  if (!ESTADOS[uf]) return null;
  const achada = cidades().find(([u, c]) => u === uf && slug(c) === s);
  if (!achada) return null;
  const nome = achada[1];
  const itens = feed.noticias.filter((n) => n.uf === uf && n.cid === nome);
  return { html: paginaLista({
    titulo: `Apreensões em ${nome} (${uf})`, h1: `Apreensões em ${nome} (${uf})`, canonico: urlCidade(uf, nome), atual: 'Notícias', itens,
    intro: `Notícias de apreensões de drogas, armas, contrabando e outros bens em ${nome}, ${ESTADOS[uf]}, reunidas de veículos de imprensa e órgãos públicos e atualizadas o dia todo. A cidade é identificada automaticamente pelo texto da notícia.`,
    rodape: `<p class="more"><a class="btn ghost" href="/estado/${uf}">Ver ${PREP[uf]} ${esc(ESTADOS[uf])}</a> <a class="btn ghost" href="/#q=${encodeURIComponent(nome)}">Buscar “${esc(nome)}”</a></p>`,
    indexar: itens.length >= 3,
  }), canonico: urlCidade(uf, nome) };
}

function paginaCategoria(s) {
  const { feed } = dados();
  const c = SLUG_CAT.indexOf(s);
  if (c < 0) return null;
  const itens = feed.noticias.filter((n) => (n.c || []).includes(c));
  const nome = feed.categorias[c];
  return { html: paginaLista({
    titulo: `${nome}: apreensões no Brasil`, h1: nome, canonico: `/categoria/${s}`, atual: 'Notícias', itens,
    intro: `Notícias de apreensões de ${nome.toLowerCase()} em todo o Brasil, por estado e período, atualizadas o dia todo.`,
    rodape: `<p class="more"><a class="btn ghost" href="/#cat=${c}">Ver todas e filtrar</a> <a class="btn ghost" href="/observatorio#cat=${c}">Abrir no Observatório</a></p>`,
  }), canonico: `/categoria/${s}` };
}

function meses() {
  const { feed, indice } = dados();
  if (indice && indice.meses) return Object.entries(indice.meses).filter(([ym]) => ym >= '2006').sort((a, b) => b[0].localeCompare(a[0]));
  const m = new Map();
  for (const n of feed.noticias) if (n.d && n.d >= '2006') m.set(n.d.slice(0, 7), (m.get(n.d.slice(0, 7)) || 0) + 1);
  return [...m].sort((a, b) => b[0].localeCompare(a[0]));
}
const nomeMes = (ym) => `${MESES[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
// Meta de cobertura por mês (mesma de metas_cobertura.py): a coleta diária começou em out/2026 e
// os meses anteriores estão sendo completados pela coleta retroativa.
const INICIO_COLETA = '2026-10';
const metaMes = (ym) => { const a = Number(ym.slice(0, 4)); return a >= 2026 ? 2500 : a >= 2020 ? 1500 : a >= 2015 ? 800 : 300; };
// Sem "em formação" (pedido do dono do site, 21/11/2026): o acervo retroativo foi coletado mês a mês.
// Nota neutra: anos antigos têm menos notícias porque havia menos publicação online.
const AVISO_COBERTURA = '<p class="note">O acervo reúne notícias publicadas desde 2006. Anos mais antigos têm menos registros porque havia menos notícias publicadas na internet; compare períodos distantes com cautela.</p>';

function paginaRelatorios() {
  const lista = meses().filter(([, v]) => v >= 20);
  const anos = new Map();
  for (const [ym, v] of lista) { const a = ym.slice(0, 4); if (!anos.has(a)) anos.set(a, []); anos.get(a).push([ym, v]); }
  const corpo = `<header class="pg-head"><h1 class="art-titulo">Relatórios mensais</h1><p class="dek">Para cada mês: total de notícias, estados e tipos mais frequentes, quantidades citadas e as maiores apreensões noticiadas. Gerados automaticamente a partir do acervo, sem duplicatas.</p><p class="more"><a class="btn" href="/maiores-apreensoes">Ranking: maiores apreensões do ano</a></p></header>
${AVISO_COBERTURA}
${[...anos].map(([a, ms]) => `<div class="section-head"><h2>${a}</h2></div><ul class="meses">${ms.map(([ym, v]) =>
    `<li><a href="/relatorio/${ym}"><strong>${esc(nomeMes(ym))}</strong><span>${num(v)} notícias</span></a></li>`).join('')}</ul>`).join('')}`;
  return { html: pagina({ titulo: 'Relatórios mensais de apreensões | Radar das Apreensões', descricao: 'Relatórios mensais automáticos das apreensões noticiadas no Brasil: rankings por estado, tipos e maiores apreensões.', canonico: '/relatorios', atual: 'Relatórios', corpo }), canonico: '/relatorios' };
}

async function paginaRelatorio(ym) {
  const { feed, indice } = dados();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return null;
  // Mês anterior ao feed.json: junta o arquivo do ano (sem repetir as que estão nos dois).
  const doAno = indice && indice.recorte && ym < indice.recorte.slice(0, 7) + '~' ? await anoArquivo(ym.slice(0, 4)) : [];
  const vistos = new Set();
  const itens = [...doAno, ...feed.noticias].filter((n) => n.d && n.d.startsWith(ym) && !vistos.has(n.i) && vistos.add(n.i));
  if (!itens.length) return null;
  const cats = feed.categorias;
  const porUf = {}, porCat = {};
  for (const n of itens) { if (n.uf) porUf[n.uf] = (porUf[n.uf] || 0) + 1; for (const c of n.c || []) porCat[c] = (porCat[c] || 0) + 1; }
  const topUf = Object.entries(porUf).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const topCat = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const maiores = MATERIAIS.map(([k, nome, u]) => [nome, u, itens.filter((n) => n.q && n.q[k]).sort((a, b) => b.q[k] - a.q[k]).slice(0, 5).map((n) => [n, n.q[k]])])
    .filter(([, , l]) => l.length);
  const repercutidas = itens.filter((n) => n.o && n.o.length).sort((a, b) => b.o.length - a.o.length).slice(0, 8);
  const [ano, mes] = ym.split('-').map(Number);
  const ant = `${mes === 1 ? ano - 1 : ano}-${String(mes === 1 ? 12 : mes - 1).padStart(2, '0')}`;
  const prox = `${mes === 12 ? ano + 1 : ano}-${String(mes === 12 ? 1 : mes + 1).padStart(2, '0')}`;
  const existe = new Set(meses().map(([m]) => m));
  const barra = (pares, max, rotulo) => `<ol class="barras">${pares.map(([k, v]) =>
    `<li><span class="rot">${rotulo(k)}</span><span class="bar"><i style="width:${Math.max(2, (v / max) * 100).toFixed(1)}%"></i></span><span class="val">${num(v)}</span></li>`).join('')}</ol>`;
  const corpo = `<header class="pg-head"><p class="kicker">Relatório mensal</p><h1 class="art-titulo">Apreensões noticiadas em ${esc(nomeMes(ym))}</h1>
<p class="dek">${num(itens.length)} notícias de apreensões no Brasil, sem duplicatas${topUf[0] ? `; ${esc(ESTADOS[topUf[0][0]])} foi o estado com mais registros (${num(topUf[0][1])})` : ''}${topCat[0] ? ` e ${esc(cats[topCat[0][0]].toLowerCase())} o tipo mais frequente (${num(topCat[0][1])})` : ''}.</p></header>
${ym < '2015' ? AVISO_COBERTURA : ''}${kpis(itens)}<p class="note">Valores estimados com base nas quantidades informadas pela imprensa. Apreensões sem peso divulgado não integram a soma. Dados de caráter informativo, sem valor de estatística oficial.</p>
<div class="duas"><section class="panel"><h3>Estados com mais notícias</h3>${barra(topUf, topUf[0] ? topUf[0][1] : 1, (uf) => `<a href="/estado/${uf}">${esc(ESTADOS[uf])}</a>`)}</section>
<section class="panel"><h3>Tipos de apreensão</h3>${barra(topCat, topCat[0] ? topCat[0][1] : 1, (c) => `<a href="/categoria/${SLUG_CAT[c]}">${esc(cats[c])}</a>`)}</section></div>
${maiores.length ? `<div class="section-head"><h2>Maiores apreensões noticiadas</h2></div><div class="duas">${maiores.map(([nome, u, l]) =>
    `<section class="panel"><h3>${esc(nome)}</h3><ol class="top">${l.map(([n, v]) => `<li><strong>${esc(qtd(v, u))}</strong> <a href="${urlNoticia(n)}">${esc(n.t)}</a> <span class="meta">${esc(fmtData(data(n)))}${n.uf ? ' · ' + n.uf : ''}</span></li>`).join('')}</ol></section>`).join('')}</div>` : ''}
${repercutidas.length ? `<div class="section-head"><h2>Mais repercutidas</h2></div>${lista(repercutidas, cats)}` : ''}
<p class="more">${existe.has(ant) ? `<a class="btn ghost" href="/relatorio/${ant}">← ${esc(nomeMes(ant))}</a>` : ''} <a class="btn ghost" href="/relatorios">Todos os relatórios</a> ${existe.has(prox) ? `<a class="btn ghost" href="/relatorio/${prox}">${esc(nomeMes(prox))} →</a>` : ''}</p>`;
  return { html: pagina({ titulo: `Apreensões em ${nomeMes(ym)}: relatório mensal | Radar das Apreensões`,
    descricao: `${num(itens.length)} notícias de apreensões no Brasil em ${nomeMes(ym)}: estados, tipos e maiores apreensões noticiadas.`,
    canonico: `/relatorio/${ym}`, atual: 'Relatórios', corpo }), canonico: `/relatorio/${ym}` };
}

// ---------- Maiores apreensões do ano (dono, 02/12/2026: "referência de pesquisa e consulta") ----------
// Ranking por material, para responder a buscas amplas ("maior apreensão de cocaína de 2026"). Só entra
// o fato do dia com o material NO TÍTULO; balanço de período, desdobramento, morte e armas brancas ficam
// fora; o mesmo fato noticiado por vários veículos conta uma vez (quantidade ±5%: 7 dias no mesmo estado, 36 h entre estados).
const RANKING = [
  ['cocaina', 'Cocaína', (q) => q.coc || 0, 'kg', /coca[ií]na|pasta[- ]base|\bcoca\b/i],
  ['maconha', 'Maconha e skunk', (q) => (q.mac || 0) + (q.skh || 0), 'kg', /maconha|skunk|haxixe|\bmaco/i],
  ['crack', 'Crack', (q) => q.cra || 0, 'kg', /crack/i],
  ['fuzis', 'Fuzis', (q) => q.fuz || 0, 'un', /fuzi[sl]|\bar-?15\b|\bak-?47\b/i],
  ['armas', 'Armas de fogo', (q) => Math.max(q.arm || 0, q.fuz || 0), 'un', /\barmas?\b|arsenal|pistola|rev[óo]lver|espingarda|fuzi[sl]/i],
  ['municoes', 'Munições', (q) => q.mun || 0, 'un', /muni[çc][ãa]o|muni[çc][õo]es|proj[ée]te|cartucho/i],
];
// Palavra inteira com acento (\b do JavaScript não conhece "ç", "õ"...): letra antes/depois não conta.
const FORA_RANKING = new RegExp('(?<![a-zà-ü])(apreens[õo]es|balan[çc]o|aumenta|aumento|cresce|crescimento|alcan[çc]a|acumula|completa|anivers\\w*|trimestre|semestre|'
  + 'primeiros? (?:meses|dias)|em \\d+ (?:dias|meses|anos)|desde|ranking|recorde de|resultados?|metas?|armas? brancas?|encaminh\\w*|incinera\\w*|'
  + 'destr[oó]i|destrui\\w*|morre|morto|morte|solt[ao]|soltura|condena\\w*|julgamento|habeas|liberdade|den[uú]ncia|programa|'
  + 'em um ano|por ano|no ano|dispara|disparar|suspeit[oa] de (?:trocar|desviar)|desvi[ao]\\w*|aponta|diverg[êe]nc\\w*|pe[çc]as)(?![a-zà-ü])|%', 'i');
// O título tem de contar a apreensão (não análise, perfil ou investigação sobre ela).
const VERBO_RANKING = /apreen|flagr|encontr|localiz|intercept|descobr|achad|pres[oa]s? com|prend\w* .{0,60}\bcom\b|carga|carregamento/i;
// A quantidade tem de estar no título (02/12/2026: "Grande quantidade de cocaína" em Cascavel virou 4,9 t por erro de
// leitura de "4,928 kg"); e o fato tem de ser no Brasil (estado ou rodovia identificados).
const QTD_NO_TITULO = /\d|tonelad|\b(uma|um|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|cem|mil|meia)\b/i;
function entraNoRanking(n, re) {
  const t = n.t || '';
  return !n.bl && n.d && (n.uf || n.rd) && re.test(t) && VERBO_RANKING.test(t) && QTD_NO_TITULO.test(t) && !FORA_RANKING.test(t);
}
// Notícia que pode entrar em algum ranking (usado também por scripts/baixar-dados.js para anos/ranking.json).
const candidatoRanking = (n) => Boolean(n.q) && RANKING.some(([, , valor, , re]) => valor(n.q) > 0 && entraNoRanking(n, re));
const nFontes = (n) => (n.o ? n.o.length : n.no || 0);
async function candidatosDoAno(ano) {
  const c = dados();
  if (!c.ranking || Date.now() - c.ranking.t > VALIDADE) {
    const r = await buscarJSON(`${c.base}/anos/ranking.json`).then((x) => (x.ok ? x.json() : {})).catch(() => ({}));
    c.ranking = { t: Date.now(), r };
  }
  const vistos = new Set();
  return [...c.feed.noticias.filter((n) => n.d && n.d.startsWith(String(ano)) && candidatoRanking(n)), ...(c.ranking.r[String(ano)] || [])]
    .filter((n) => !vistos.has(n.i) && vistos.add(n.i));
}
function rankingMaterial(itens, [, , valor, , re], max = 10) {
  const cand = itens.filter((n) => n.q && valor(n.q) > 0 && entraNoRanking(n, re))
    .sort((a, b) => valor(b.q) - valor(a.q) || nFontes(b) - nFontes(a));
  const fica = [];
  for (const n of cand) {
    const v = valor(n.q), d = data(n);
    // Mesmo estado: até 7 dias (republicação atrasada); estados diferentes (divisa, órgão de outro estado): até 36 h.
    const igual = fica.find((m) => Math.abs(valor(m.q) - v) <= Math.max(v, valor(m.q)) * 0.05
      && Math.abs(data(m) - d) <= (!m.uf || !n.uf || m.uf === n.uf ? 7 : 1.5) * 864e5);
    if (igual) continue;
    fica.push(n);
    if (fica.length >= max) break;
  }
  return fica.map((n) => [n, valor(n.q)]);
}
async function paginaMaiores(ano, uf) {
  const { feed, indice } = dados();
  const atual = new Date().getUTCFullYear();
  if (ano && !/^\d{4}$/.test(ano)) return null;
  ano = Number(ano) || atual;
  if (ano < 2006 || ano > atual) return null;
  if (uf && !ESTADOS[uf]) return null;
  const itens = (await candidatosDoAno(ano)).filter((n) => !uf || n.uf === uf);
  const blocos = RANKING.map((r) => [r, rankingMaterial(itens, r)]).filter(([, l]) => l.length);
  const onde = uf ? ` ${PREP[uf]} ${ESTADOS[uf]}` : ' no Brasil';
  const caminho = (a, u) => `/maiores-apreensoes/${a}${u ? '/' + u : ''}`;
  const canonico = caminho(ano, uf);
  const lider = blocos.find(([r]) => r[0] === 'cocaina') || blocos[0];
  const dek = `Ranking das maiores apreensões de cocaína, maconha, crack, fuzis, armas e munições noticiadas${onde} em ${ano}, `
    + `atualizado todo dia a partir de mais de mil veículos de imprensa e órgãos públicos.`
    + (lider ? ` A maior de ${lider[0][1].toLowerCase()} até agora: ${qtd(lider[1][0][1], lider[0][3])}.` : '');
  const anos = Object.keys(indice?.anos || {}).filter((a) => a >= '2015' && a <= String(atual) && (indice.anos[a] || 0) >= 200).sort().reverse();
  const corpo = `<header class="pg-head"><p class="kicker">Ranking ${ano}</p><h1 class="art-titulo">Maiores apreensões de ${ano}${esc(onde)}</h1><p class="dek">${esc(dek)}</p></header>
<nav class="filtros-ranking" aria-label="Filtrar"><p><strong>Estado:</strong> <a href="${caminho(ano)}"${uf ? '' : ' aria-current="page"'}>Brasil</a> ${Object.keys(ESTADOS).map((u) =>
    `<a href="${caminho(ano, u)}"${u === uf ? ' aria-current="page"' : ''}>${u}</a>`).join(' ')}</p>
${anos.length > 1 ? `<p><strong>Ano:</strong> ${anos.map((a) => `<a href="${caminho(a, uf)}"${a === String(ano) ? ' aria-current="page"' : ''}>${a}</a>`).join(' ')}</p>` : ''}</nav>
${blocos.length ? `<div class="duas">${blocos.map(([[slugR, nome, , u], l]) =>
    `<section class="panel" id="${slugR}"><h2 class="h3">${esc(nome)}</h2><ol class="top">${l.map(([n, v]) =>
      `<li><strong>${esc(qtd(v, u))}</strong> <a href="${urlNoticia(n)}">${esc(n.t)}</a> <span class="meta">${esc(fmtData(data(n)))}${n.uf && !uf ? ' · ' + n.uf : ''}</span></li>`).join('')}</ol></section>`).join('')}</div>`
    : '<p class="dek">Ainda não há apreensões com quantidade divulgada neste recorte.</p>'}
<section class="panel"><h2 class="h3">Como o ranking é feito</h2>
<p class="reader-text">Entram as apreensões noticiadas no ano com a quantidade informada pela imprensa ou pelo órgão público. O mesmo fato publicado por vários veículos conta uma vez. Balanços de período (“apreensões do semestre”), destruição de material já apreendido e desdobramentos judiciais ficam de fora. Os números são os divulgados na data e podem ter sido revistos depois; não são estatística oficial.</p>
<p class="reader-text">Para citar: <em>“Radar das Apreensões, ranking das maiores apreensões de ${ano}${esc(onde)}, consultado em ${esc(fmtData(new Date()))}”</em>, com o link desta página.</p></section>
<p class="more"><a class="btn ghost" href="/relatorios">Relatórios mensais</a> ${uf ? `<a class="btn ghost" href="/estado/${uf}">Notícias ${PREP[uf]} ${esc(ESTADOS[uf])}</a>` : ''} <a class="btn ghost" href="/observatorio">Observatório</a></p>`;
  const jsonld = { '@context': 'https://schema.org', '@type': 'ItemList', name: `Maiores apreensões de ${ano}${onde}`,
    itemListElement: (lider ? lider[1] : []).map(([n], k) => ({ '@type': 'ListItem', position: k + 1, url: SITE + urlNoticia(n), name: n.t })) };
  return { html: pagina({ titulo: `Maiores apreensões de ${ano}${onde}: ranking de drogas e armas | Radar das Apreensões`,
    descricao: dek, canonico, atual: 'Relatórios', corpo, jsonld, indexar: blocos.length >= 2 }), canonico };
}


// ---------- páginas institucionais ----------
const CONTATO = 'contato@radardasapreensoes.com.br';
const INSTITUCIONAIS = {
  sobre: ['Sobre o Radar e expediente', 'O que é o Radar das Apreensões, como funciona, quem responde pelo site e como entrar em contato.', `
<p class="reader-text">O <strong>Radar das Apreensões</strong> é uma central de notícias e um observatório de dados sobre apreensões no Brasil: drogas, armas e munições, contrabando, veículos, dinheiro, crimes ambientais, medicamentos e bloqueios de bens. Reunimos o que é publicado por mais de mil veículos de imprensa e órgãos públicos, sem duplicatas, organizado por estado, tipo e período.</p>
<h2>Como funciona</h2>
<p class="reader-text">A coleta é automática e roda o dia todo: as notícias novas entram em poucos minutos. Cada notícia passa por regras próprias que decidem se ela trata de uma apreensão e de qual tipo, identificam o estado, agrupam as versões da mesma notícia publicadas por veículos diferentes e extraem os fatos principais (o que foi apreendido, quanto, onde, quem atuou).</p>
<h2>Fontes e duplicatas</h2>
<p class="reader-text">Quando vários veículos noticiam o mesmo fato, o Radar publica uma única notícia. Comparamos cidade, local, pessoas, quantidades e o que foi apreendido; pequenas diferenças entre as reportagens (um número arredondado, um detalhe a mais) são ajustes da mesma informação, não fatos diferentes. A união é feita por regras automáticas e por um juiz de inteligência artificial, com conferência humana diária por amostragem.</p>
<p class="reader-text">A versão exibida segue esta ordem: a fonte primária (o órgão público que produziu a informação, como PF, PRF, polícias, Receita e Ministério Público); depois, a matéria de licença livre, que exibimos na íntegra com crédito; depois, o veículo que publicou primeiro; depois, o veículo do estado onde o fato aconteceu; e, por fim, a reportagem mais completa. Na página de cada notícia, a seção “Fontes desta notícia” lista todos os veículos que a publicaram, com data e hora, e indica a primeira publicação.</p>
<h2>O que publicamos</h2>
<p class="reader-text">Para cada notícia: título, data, fonte, foto com crédito, um resumo redigido pelo Radar a partir dos fatos, a ficha de informações e um trecho de abertura da reportagem, sempre com link para a íntegra no site de origem. Comunicados oficiais de órgãos públicos e textos com licença aberta são reproduzidos na íntegra, com crédito. O conteúdo das reportagens pertence aos veículos que as publicaram.</p>
<h2>O que não somos</h2>
<p class="reader-text">Não somos órgão público nem fonte oficial de estatísticas. Os números do site são quantidades citadas nas notícias; servem para acompanhar tendências, não substituem os dados oficiais das secretarias de segurança e das polícias.</p>
<h2>Expediente</h2>
<p class="reader-text">Radar das Apreensões · radardasapreensoes.com.br<br>Contato, correções e parcerias: <a href="mailto:${CONTATO}">${CONTATO}</a></p>
<p class="reader-text">Veículos que desejem autorizar a reprodução integral das suas reportagens, com crédito e link, podem escrever para o mesmo endereço.</p>`],
  termos: ['Termos de uso', 'Condições de uso do Radar das Apreensões, dos seus dados e do conteúdo de terceiros.', `
<p class="reader-note">Última atualização: novembro de 2026.</p>
<h2>1. O serviço</h2><p class="reader-text">O Radar das Apreensões reúne e organiza notícias públicas sobre apreensões no Brasil e produz indicadores a partir delas. O uso do site é gratuito e não exige cadastro.</p>
<h2>2. Conteúdo de terceiros</h2><p class="reader-text">Títulos, fotos, trechos e textos das reportagens pertencem aos veículos e órgãos que os publicaram e são exibidos com crédito e link para a fonte, nos limites da Lei 9.610/1998 (citação com indicação de autoria) ou da licença do próprio conteúdo. Para reutilizar esse material, procure o titular dos direitos.</p>
<h2>3. Conteúdo do Radar</h2><p class="reader-text">Os resumos, fichas e indicadores redigidos pelo Radar podem ser citados, desde que indicada a fonte: "Radar das Apreensões".</p>
<h2>4. Precisão das informações</h2><p class="reader-text">A coleta e a classificação são automáticas e podem conter erros. As notícias refletem o que foi publicado na data, e pessoas citadas como suspeitas são presumidas inocentes até decisão judicial definitiva. Encontrou um erro? Use a página de <a href="/remocao">correções e pedidos de remoção</a>.</p>
<h2>5. Uso proibido</h2><p class="reader-text">É proibido usar o site para assediar, expor ou ameaçar pessoas citadas nas notícias, sobrecarregar os servidores com acessos automatizados abusivos ou apresentar os dados como estatística oficial.</p>
<h2>6. Responsabilidade</h2><p class="reader-text">O Radar não se responsabiliza pelo conteúdo dos sites de origem nem por decisões tomadas apenas com base nas informações aqui reunidas.</p>
<h2>7. Contato</h2><p class="reader-text"><a href="mailto:${CONTATO}">${CONTATO}</a></p>`],
  privacidade: ['Política de privacidade', 'Como o Radar das Apreensões trata dados pessoais, conforme a LGPD.', `
<p class="reader-note">Última atualização: novembro de 2026. Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
<h2>Dados de quem visita o site</h2><p class="reader-text">O site não tem cadastro, não usa cookies de publicidade nem ferramentas de rastreamento. A preferência de tema (claro ou escuro) fica guardada só no seu navegador. A hospedagem (Vercel) registra dados técnicos de acesso, como endereço IP e navegador, por segurança e prevenção de abusos, pelo prazo definido pelo provedor.</p><p class="reader-text">Para estatística de audiência, o site usa a medição da própria hospedagem (Vercel Web Analytics), sem cookies e sem identificar quem visita, e pode registrar a localização aproximada de uma visita (país, estado e cidade, deduzidos pela hospedagem), sem guardar o endereço IP nem qualquer dado que identifique a pessoa.</p><p class="reader-text">Para saber como o site é usado, o navegador guarda um código anônimo sorteado ao acaso (não é o endereço IP nem dado pessoal) e envia, ao fim de cada visita, só números: quantas páginas e quantas notícias foram abertas (não quais), quanto tempo o site ficou na tela e há quantos dias foi a visita anterior. Esses números servem apenas para estatística de audiência, não são compartilhados e não aparecem no site. O código some quando você limpa os dados do site no navegador.</p>
<h2>Dados pessoais nas notícias</h2><p class="reader-text">As notícias podem citar nomes de pessoas presas, suspeitas ou investigadas, tal como publicados pela imprensa e por órgãos públicos. Esses dados são tratados com base no interesse público e na liberdade de informação jornalística (art. 4º, II, "a", da LGPD), e o Radar não os enriquece, cruza nem os usa para outra finalidade.</p>
<h2>Seus direitos</h2><p class="reader-text">Se você é citado em uma notícia, pode pedir correção, atualização (por exemplo, absolvição ou arquivamento) ou a desindexação do seu nome. Veja a página de <a href="/remocao">correções e pedidos de remoção</a>.</p>
<h2>Contato do controlador</h2><p class="reader-text"><a href="mailto:${CONTATO}">${CONTATO}</a></p>`],
  remocao: ['Correções e pedidos de remoção', 'Como pedir correção, atualização ou remoção de uma notícia do Radar das Apreensões.', `
<p class="reader-text">O Radar reúne notícias publicadas por terceiros, mas responde pelo que exibe. Atendemos pedidos de:</p>
<ul class="lista-texto"><li><strong>Correção</strong>: dado errado no resumo, na ficha, no estado ou no tipo da notícia.</li>
<li><strong>Atualização</strong>: a pessoa citada foi absolvida, o caso foi arquivado ou a notícia original foi corrigida.</li>
<li><strong>Remoção ou desindexação</strong>: dados pessoais expostos sem interesse público, pedido do titular com base na LGPD ou ordem judicial.</li>
<li><strong>Direitos autorais</strong>: o titular de uma reportagem ou foto que prefira não ser exibido.</li></ul>
<h2>Como pedir</h2><p class="reader-text">Envie um e-mail para <a href="mailto:${CONTATO}?subject=Pedido%20de%20corre%C3%A7%C3%A3o%20ou%20remo%C3%A7%C3%A3o">${CONTATO}</a> com o endereço da notícia no Radar, o que deve ser corrigido ou removido e, se for o caso, o documento que comprova (decisão judicial, certidão, matéria corrigida). Respondemos em até 5 dias úteis; pedidos de direitos autorais e ordens judiciais são atendidos com prioridade.</p>`],
};
function paginaInstitucional(nome) {
  const p = INSTITUCIONAIS[nome];
  if (!p) return null;
  const [titulo, descricao, corpo] = p;
  return { html: pagina({ titulo: `${titulo} | Radar das Apreensões`, descricao, canonico: `/${nome}`, atual: '',
    corpo: `<article class="artigo"><h1 class="art-titulo">${titulo}</h1>${corpo}</article>` }), canonico: `/${nome}` };
}

function naoEncontrada() {
  return pagina({ titulo: 'Página não encontrada | Radar das Apreensões', descricao: 'Página não encontrada.', canonico: '/', atual: '', indexar: false,
    corpo: '<header class="pg-head"><h1 class="art-titulo">Página não encontrada</h1><p class="dek">O endereço pode ter mudado. <a href="/">Voltar às notícias</a>.</p></header>' });
}

async function paginaAoVivo(tipo, id, u) {
  if (tipo === 'estado') return paginaEstado(id.toUpperCase());
  if (tipo === 'cidade') return paginaCidade(id.toUpperCase(), (u.searchParams.get('cidade') || '').toLowerCase());
  if (tipo === 'categoria') return paginaCategoria(id.toLowerCase());
  if (tipo === 'relatorios') return paginaRelatorios();
  if (tipo === 'relatorio') return paginaRelatorio(id);
  if (tipo === 'maiores') return paginaMaiores(id, (u.searchParams.get('uf') || '').toUpperCase());
  return null;
}

// Endereços das páginas prontas (scripts/baixar-dados.js monta cada uma com o handler abaixo).
function rotasProntas() {
  const { indice } = dados();
  const ano = new Date().getUTCFullYear();
  const anos = Object.keys(indice?.anos || {}).filter((a) => a >= '2015' && a <= String(ano) && (indice.anos[a] || 0) >= 200);
  if (!anos.includes(String(ano))) anos.push(String(ano));
  return [
    ...Object.keys(ESTADOS).map((uf) => `/api/pagina?tipo=estado&id=${uf}`),
    ...cidades().map(([uf, c]) => `/api/pagina?tipo=cidade&id=${uf}&cidade=${slug(c)}`),
    ...SLUG_CAT.map((c) => `/api/pagina?tipo=categoria&id=${c}`),
    '/api/pagina?tipo=relatorios',
    ...meses().map(([ym]) => `/api/pagina?tipo=relatorio&id=${ym}`),
    ...anos.flatMap((a) => ['', ...Object.keys(ESTADOS)].map((uf) => `/api/pagina?tipo=maiores&id=${a}${uf ? '&uf=' + uf : ''}`)),
  ];
}

module.exports = async (req, res) => {
  const u = new URL(req.url, SITE);
  const tipo = u.searchParams.get('tipo');
  const id = u.searchParams.get('id') || '';
  let r = null;
  try {
    if (tipo === 'institucional') r = paginaInstitucional(id);
    else if (tipo === 'noticia') {
      const i = Number((id.match(/^\d+/) || [''])[0]);
      r = await paginaNoticia(i);
      // Notícia nova (já na faixa Agora) que o lote guardado nesta instância ainda não tem: relê uma vez.
      if (!r) r = await paginaNoticia(i, true);
    } else if (NO_WORKER && !process.env.RADAR_PAGINAS_AO_VIVO) {
      const ano = new Date().getUTCFullYear();
      const uf = (u.searchParams.get('uf') || '').toUpperCase();
      const caminho = tipo === 'estado' ? `estado/${id.toUpperCase()}`
        : tipo === 'cidade' ? `cidade/${id.toUpperCase()}/${(u.searchParams.get('cidade') || '').toLowerCase()}`
          : tipo === 'categoria' ? `categoria/${id.toLowerCase()}` : tipo === 'relatorios' ? 'relatorios'
            : tipo === 'relatorio' ? `relatorio/${id}` : tipo === 'maiores' ? `maiores-apreensoes/${id || ano}${uf ? '/' + uf : ''}` : '';
      const p = caminho ? await paginaPronta(caminho) : { status: 404 };
      if (p && p.status === 200) r = { html: p.corpo, canonico: '/' + caminho };
      // Pages fora do ar, ou páginas prontas ainda não publicadas (transição): monta na hora.
      else if (!p || !(await temProntas())) { await carregar(req); r = await paginaAoVivo(tipo, id, u); }
    } else {
      await carregar(req);
      r = await paginaAoVivo(tipo, id, u);
    }
  } catch (e) {
    console.error(e);
    if (e && e.temporario) res.setHeader('Retry-After', '120');
    res.statusCode = e && e.temporario ? 503 : 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Erro ao montar a página.');
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // 404 de notícia fica pouco no cache: a página de uma notícia recém-publicada aparece em seguida.
  if (!r) { res.statusCode = 404; res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${tipo === 'noticia' ? 30 : 300}`); return res.end(naoEncontrada()); }
  // Endereço sem o título (ou com título antigo): redireciona para o canônico.
  if (tipo === 'noticia' && u.searchParams.get('caminho') !== r.canonico.slice('/noticia/'.length)) {
    res.statusCode = 301; res.setHeader('Location', r.canonico); return res.end();
  }
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600');
  res.end(r.html);
};
module.exports.dados = dados;
module.exports.links = links;
module.exports.carregar = carregar;
module.exports.noticiaCompleta = noticiaCompleta;
module.exports.urlNoticia = urlNoticia;
module.exports.indexavel = indexavel;
module.exports.COM_TEXTO = COM_TEXTO;
module.exports.temTexto = temTexto;
module.exports.rotasProntas = rotasProntas;
module.exports.relacionadasDe = relacionadasDe;
module.exports.paginaPronta = paginaPronta;
module.exports.NO_WORKER = NO_WORKER;
module.exports.NT = NT;
module.exports.meses = meses;
module.exports.SLUG_CAT = SLUG_CAT;
module.exports.ESTADOS = ESTADOS;
module.exports.cidades = cidades;
module.exports.urlCidade = urlCidade;
module.exports.rankingMaterial = rankingMaterial;
module.exports.RANKING = RANKING;
module.exports.candidatoRanking = candidatoRanking;
