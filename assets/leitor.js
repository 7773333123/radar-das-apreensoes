/* Leitor de notícias (janela), galeria de fotos e visualizador em tela cheia. */
import { $, esc, num, dataBR, urlSegura, debounce, imgTag, placeholder, NOME_UF, urlNoticia, buscarDados } from './core.js';
import { comOrigem } from './medir.js';

const HTML = `
<dialog class="reader" id="leitor" aria-labelledby="leitorTitulo">
  <div class="reader-bar"><span class="brand"><svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3C19 3 9 13 9 26c0 17 23 35.5 23 35.5S55 43 55 26C55 13 45 3 32 3z" fill="#b3261e"/><path d="M24.5 40V14.5h9a8 8 0 0 1 0 16h-9" fill="none" stroke="#fff" stroke-width="5.4" stroke-linejoin="round"/><path d="M31.5 30.5l9.5 9.5" stroke="#fff" stroke-width="5.4" stroke-linecap="round"/><path d="M40.5 9.6a11 11 0 0 1 7.9 7.9" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><path d="M40.6 13.8a6.6 6.6 0 0 1 3.6 3.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".9"/></svg><span class="brand-name"><b>RADAR</b><span>das Apreensões</span></span></span>
    <button type="button" class="reader-close" id="fecharLeitor">Fechar ✕</button></div>
  <article class="reader-body" id="leitorConteudo"></article>
</dialog>
<dialog class="viewer" id="visor" aria-label="Fotos da reportagem">
  <div class="viewer-bar"><span id="visorContador"></span>
    <a id="visorOriginal" href="#" target="_blank" rel="noopener noreferrer">Abrir imagem ↗</a>
    <button type="button" id="fecharVisor" aria-label="Fechar fotos">✕</button></div>
  <div class="viewer-stage">
    <button type="button" class="gal-nav prev" data-visor="-1" aria-label="Foto anterior">‹</button>
    <img id="visorImg" alt="" referrerpolicy="no-referrer">
    <button type="button" class="gal-nav next" data-visor="1" aria-label="Próxima foto">›</button>
  </div>
  <p class="viewer-credit" id="visorCredito"></p>
</dialog>`;

const IG_CARD = '<a class="ig-card" href="https://www.instagram.com/radardasapreensoes/" target="_blank" rel="noopener noreferrer"><span class="ig-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 4.7a5.1 5.1 0 1 0 0 10.2 5.1 5.1 0 0 0 0-10.2zm0 8.4a3.3 3.3 0 1 1 0-6.6 3.3 3.3 0 0 1 0 6.6zm5.3-9.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></svg></span><span class="ig-tx"><b>Siga o Radar no Instagram</b><small>As maiores apreensões do dia em vídeo · @radardasapreensoes</small></span><span class="ig-btn">Seguir</span></a>';
const compartilharHTML = (n) => {
  const link = `https://www.radardasapreensoes.com.br${urlNoticia(n)}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${n.titulo} — Radar das Apreensões\n${comOrigem(link, 'whatsapp')}`)}`;
  return `<div class="share-bar" aria-label="Compartilhar"><a class="share-wa" href="${esc(wa)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>Enviar no WhatsApp</a>` +
    `<button type="button" class="share-btn" data-copiar="${esc(comOrigem(link, 'link'))}">Copiar link</button>` +
    `<button type="button" class="share-btn" data-compartilhar="${esc(comOrigem(link, 'celular'))}" data-titulo="${esc(n.titulo)}">Compartilhar</button></div>`;
};
const detalhesCache = new Map();
// Lotes pequenos nt/<i % 2048>.json (02/12/2026; mesmo NT de api/pagina.js): {n, t}; t = campos completos (antes det/).
const carregarDetalhe = (i) => {
  const lote = Number(i) % 2048;
  if (!detalhesCache.has(lote)) detalhesCache.set(lote, buscarDados(`nt/${lote}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  return detalhesCache.get(lote).then((d) => (d[String(i)] || {}).t || {});
};
let linksPromise = null;
const carregarLinks = () => (linksPromise ??= buscarDados('feed_links.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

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
  'Como foi a ação': '<path d="M6 18V12.5a6 6 0 0 1 12 0V18z"/><path d="M3.5 19.3h17V22h-17z"/><path d="M11.2 1.5h1.6V5h-1.6zM3.6 4.8l1.2-1.2 2.5 2.5-1.2 1.2zM20.4 4.8l-1.2-1.2-2.5 2.5 1.2 1.2z"/>',
  'Envolvidos e próximos passos': '<circle cx="12" cy="7.5" r="4.5"/><path d="M3 22c0-5 4-8 9-8s9 3 9 8z"/>',
  'Quem atuou': '<path d="M12 2l9 3.4v6.4c0 5.6-3.8 9.1-9 10.2-5.2-1.1-9-4.6-9-10.2V5.4z"/>',
};
function radarHTML(secoes, veiculos) {
  if (!secoes.length) return '';
  const icone = (t) => (ICONE_SECAO[t] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_SECAO[t]}</svg>` : '');
  const lead = secoes.find(([t]) => t === 'O que aconteceu' || !t);
  const cartoes = secoes.filter(([t]) => ICONE_SECAO[t]);
  const importa = secoes.find(([t]) => t === 'Por que importa');
  const entenda = secoes.find(([t]) => t === 'Entenda');
  // "Skunk: variedade... Fuzil: arma..." -> pares termo/explicação.
  const termos = entenda ? entenda[1].split(/\s(?=[A-ZÀ-Ý][\wÀ-ÿ -]{1,40}: )/).map((x) => x.split(/: (.+)/s)).filter((x) => x[1]) : [];
  return `<section class="bloco radar"><header class="bloco-cab"><h2>Resumo do Radar</h2><p>Redigido pelo Radar a partir dos fatos publicados</p></header>` +
    (lead ? `<p class="rs-lead">${esc(lead[1])}</p>` : '') +
    (importa ? `<div class="rs-importa"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.9L22 9.3l-5.4 4.8 1.6 7.2L12 17.6 5.8 21.3l1.6-7.2L2 9.3l7.1-.4z"/></svg>Por que importa</h3><p>${esc(importa[1])}</p></div>` : '') +
    (cartoes.length ? `<div class="rs-cards">${cartoes.map(([t, x]) => `<section class="rs-card"><h3>${icone(t)}${esc(t)}</h3><p>${esc(x)}</p></section>`).join('')}</div>` : '') +
    (termos.length ? `<div class="rs-entenda"><h3>Entenda</h3><dl>${termos.map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl></div>` : '') +
    (veiculos.length > 1 ? `<div class="rs-veiculos"><h3>Quem noticiou</h3><ul>${veiculos.map((v) => `<li>${esc(v)}</li>`).join('')}</ul></div>` : '') +
    '</section>';
}

// Data e hora curtas de cada fonte ("20/11 23:45"), no horário de Brasília.
// Texto sem frase cortada: se não termina em pontuação, volta até o fim da última frase completa.
function fimDeFrase(t) {
  const x = String(t || '').trim().replace(/…$/, '').trim();
  if (!x || /[.!?…"”»)]$/.test(x)) return x;
  const m = x.match(/^[\s\S]*[.!?](?=\s|$)/);
  return m && m[0].length >= 80 ? m[0] : x + '…';
}

function quandoCurto(s) {
  const d = new Date(String(s).length === 16 ? s + 'Z' : s);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function kickerHTML(n, ctx, preferida = null) {
  const c = preferida != null && n.cats.includes(Number(preferida)) ? Number(preferida) : n.cats[0];
  const cat = c != null ? ctx.categorias[c] : 'Apreensões';
  const lugar = n.cidade ? `${n.cidade} (${n.uf})` : NOME_UF[n.uf];
  return `<div class="kicker">${esc(cat)}${n.uf ? ` <span class="uf">· ${esc(lugar)}</span>` : ''}` +
    `${n.texto ? ' <span class="badge">· Texto completo</span>' : ''}</div>`;
}
export function metaHTML(n) {
  const fontes = n.outras.length ? ` · <span class="sources">+${n.outras.length} ${n.outras.length === 1 ? 'fonte' : 'fontes'}</span>` : '';
  return `<div class="meta">${esc(dataBR(n.data))} · ${esc(n.fonte)}${fontes}</div>`;
}

export function iniciarLeitor(ctx, { aoFechar } = {}) {
  document.body.insertAdjacentHTML('beforeend', HTML);
  const galeria = { fotos: [], atual: 0, fonte: '' };

  function irPara(k, suave = true) {
    const t = $('galTrilho');
    if (t?.children[k]) t.scrollTo({ left: t.children[k].offsetLeft, behavior: suave ? 'smooth' : 'auto' });
  }
  function abrirVisor(k) {
    galeria.atual = (k + galeria.fotos.length) % galeria.fotos.length;
    const src = galeria.fotos[galeria.atual];
    Object.assign($('visorImg'), { src, alt: `Foto ${galeria.atual + 1} de ${galeria.fotos.length}` });
    $('visorContador').textContent = `${galeria.atual + 1} / ${galeria.fotos.length}`;
    $('visorCredito').textContent = `Imagem: ${galeria.fonte}`;
    $('visorOriginal').href = src;
    document.querySelectorAll('#visor .gal-nav').forEach((b) => { b.hidden = galeria.fotos.length < 2; });
    if (!$('visor').open) $('visor').showModal();
    irPara(galeria.atual, false);
  }
  // Vídeos publicados pelo órgão oficial na nota (25/11/2026): baixam só quando o leitor aperta play.
  function videoHTML(t) {
    const arquivos = (Array.isArray(t.v) ? t.v : []).map(urlSegura).filter((u) => u.startsWith('https://'));
    const yt = (Array.isArray(t.yt) ? t.yt : []).filter((id) => /^[\w-]{11}$/.test(id));
    const ig = (Array.isArray(t.ig) ? t.ig : []).filter((c) => /^(?:reel|p)\/[\w-]{5,40}$/.test(c));
    if (!arquivos.length && !yt.length && !ig.length) return '';
    const credito = `Vídeo: ${esc(t.vf || 'órgão oficial')}`;
    return `<section class="reader-video" aria-label="Vídeo do órgão oficial"><h2>▶ Vídeo da ocorrência</h2>` +
      arquivos.map((u) => `<video controls preload="none" playsinline src="${esc(u)}"></video>`).join('') +
      yt.map((id) => `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="Vídeo do órgão oficial" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`).join('') +
    ig.map((c) => `<div class="ig"><iframe src="https://www.instagram.com/${c}/embed/" title="Vídeo do órgão oficial no Instagram" loading="lazy" allow="encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`).join('') +
      `<p class="reader-credit">${credito}. Direitos reservados ao órgão.</p></section>`;
  }
  function montarGaleria(n, fotos) {
    Object.assign(galeria, { fotos, fonte: n.creditoFoto || n.fonte, atual: 0 });  // fc: foto do órgão oficial
    const alvo = $('leitorFotos');
    if (!alvo) return;
    if (!fotos.length) {
      alvo.innerHTML = `<div class="media">${placeholder(n)}</div>`;
      $('leitorMiniaturas').innerHTML = '';
      return;
    }
    alvo.innerHTML = `<div class="gallery"><div class="gallery-track" id="galTrilho" tabindex="0" aria-label="Fotos da reportagem">` +
      fotos.map((src, k) => `<figure class="slide"><button type="button" class="slide-btn" data-foto="${k}" aria-label="Ampliar foto ${k + 1}">${imgTag(src, `Foto ${k + 1} da reportagem`)}</button></figure>`).join('') +
      `</div>${fotos.length > 1 ? `<button type="button" class="gal-nav prev" data-gal="-1" aria-label="Foto anterior">‹</button><button type="button" class="gal-nav next" data-gal="1" aria-label="Próxima foto">›</button><span class="gal-count" id="galContador">1 / ${fotos.length}</span>` : ''}</div>` +
      `<p class="reader-credit">${fotos.length > 1 ? `${fotos.length} fotos · ` : ''}Imagens: ${esc(n.fonte)}. Direitos reservados à fonte.</p>`;
    $('leitorMiniaturas').innerHTML = fotos.length < 2 ? '' :
      `<h2>Fotos da reportagem (${fotos.length})</h2><div class="thumbs-grid">` +
      fotos.map((src, k) => `<button type="button" class="thumb-btn" data-foto="${k}" aria-label="Ver foto ${k + 1}">${imgTag(src)}</button>`).join('') + '</div>';
    const t = $('galTrilho');
    t.addEventListener('scroll', debounce(() => {
      galeria.atual = Math.min(fotos.length - 1, Math.max(0, Math.round(t.scrollLeft / Math.max(1, t.clientWidth))));
      if ($('galContador')) $('galContador').textContent = `${galeria.atual + 1} / ${fotos.length}`;
    }, 60));
  }
  // Ficha "Em resumo", Resumo do Radar em seções e a fonte em cartão próprio.
  // (A página própria da notícia, api/pagina.js, segue a mesma estrutura.)
  function fichaHTML(n, t) {
    const f = (t && t.f) || {};
    const linhas = [
      ['Apreendido', (f.apreendido || []).join(', ')],
      ['Onde', [(f.cidades || []).join(', ') || (n.uf ? NOME_UF[n.uf] : ''), f.rodovia ? `rodovia ${f.rodovia}` : ''].filter(Boolean).join(' · ')],
      ['Quem atuou', (f.orgaos || []).join(', ')],
      ['Presos', (f.presos_iniciais && f.presos_iniciais.length ? f.presos_iniciais.join(', ') + (f.presos > f.presos_iniciais.length ? ` (${num(f.presos)} no total)` : '')
      : f.presos ? `${num(f.presos)} ${f.presos === 1 ? 'pessoa' : 'pessoas'}` : (f.presos_texto ? 'Sim, segundo a reportagem' : ''))],
      ['Como', (f.como || []).join(', ')],
      ['Onde estava', [(f.esconderijo || []).join(', '), f.veiculo || ''].filter(Boolean).join(' · ')],
      ['Crimes citados', (f.crimes || []).join(', ')],
      ['Mandados', f.mandados || ''], ['Operação', f.operacao || ''], ['Valores citados', f.valor || ''],
      ['Publicado em', dataBR(n.data)],
    ].filter(([, v]) => v);
    const secoes = Array.isArray(t?.sx) && t.sx.length ? t.sx
      : (t?.s ? String(t.s).split(/\n{2,}/).filter(Boolean).map((p) => ['', p]) : []);
    return `<section class="em-resumo" aria-label="Em resumo"><h2>Em resumo</h2><dl>${linhas.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>` +
      radarHTML(secoes, [n.fonte, ...n.outras.map((o) => o[0])].filter(Boolean));
  }

  function paragrafos(texto) {
    return String(texto).split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p class="reader-text">${esc(p.trim())}</p>`).join('');
  }

  function fonteHTML(n, t) {
    const link = `<a class="btn" href="${esc(n.url || '#')}" target="_blank" rel="noopener noreferrer" data-ler-original>Ler a reportagem completa em ${esc(n.fonte)} ↗</a>`;
    const cab = (titulo) => `<header class="bloco-cab"><h2>${titulo}</h2><p><strong>${esc(n.fonte)}</strong> · ${esc(dataBR(n.data))}</p></header>`;
    if (Array.isArray(t?.p)) {
      return `<section class="bloco fonte-card">${cab('Texto completo')}<div class="fonte-texto">${textoOriginalHTML(t.p)}</div>` +
        `<footer class="fonte-pe"><span>${t.l === 'oficial' ? `Comunicado oficial de ${esc(n.fonte)}, reproduzido na íntegra com crédito.`
          : `Reproduzido de ${esc(n.fonte)} sob a licença ${esc(t.l)}, que permite a reprodução com crédito.`}</span>${link}</footer></section>`;
    }
    // Resumo COMPLETO (det/, t.r): o da listagem vem encurtado para os cartões e terminava no meio
    // da frase ("escondidas em um", 21/11/2026). E nunca termina no meio de uma frase.
    const resumo = t?.r || n.resumo || '';
    const bruto = t?.tr && t.tr.length > resumo.length ? t.tr : resumo;
    const trecho = fimDeFrase(bruto);
    // Trecho emprestado de outra fonte da mesma notícia (trf/tru, gerar_feed_site): crédito e link dela.
    if (t?.trf && bruto === t.tr) {
      const lk = urlSegura(t.tru || '');
      return `<section class="bloco fonte-card"><header class="bloco-cab"><h2>O que diz a fonte</h2><p><strong>${esc(t.trf)}</strong></p></header>` +
        `<blockquote class="reader-quote">${paragrafos(trecho)}</blockquote><footer class="fonte-pe"><span>Trecho da reportagem de ${esc(t.trf)}, reproduzido com crédito.</span>` +
        `${lk ? `<a class="btn" href="${esc(lk)}" target="_blank" rel="noopener noreferrer">Ler a reportagem completa em ${esc(t.trf)} ↗</a>` : link}</footer></section>`;
    }
    if (!trecho) return n.url ? `<section class="bloco fonte-card">${cab('O que diz a fonte')}<footer class="fonte-pe"><span>O trecho da reportagem ainda está sendo preparado. O texto completo e as fotos estão no site de origem.</span>${link}</footer></section>` : '';
    const pct = t?.tr && t?.tt ? Math.min(100, Math.max(1, Math.round((t.tr.length / t.tt) * 100))) : 0;
    return `<section class="bloco fonte-card">${cab('O que diz a fonte')}<blockquote class="reader-quote">${paragrafos(trecho)}</blockquote>` +
      `<footer class="fonte-pe"><span>${t?.tr ? `Trecho da reportagem${pct ? `, cerca de ${pct}% do texto original` : ''}, reproduzido com crédito.` : 'Resumo publicado pelo veículo, reproduzido com crédito.'}</span>${link}</footer></section>`;
  }

  function abrir(i, { atualizarUrl = true } = {}) {
    const n = ctx.porIndice.get(Number(i));
    if (!n) return;
    const cats = n.cats.map((c) => ctx.categorias[c]).join(' · ') || 'Em classificação';
    const fonte = `<div id="leitorTexto">${n.texto ? '<p class="reader-note">Carregando o texto…</p>' : fonteHTML(n, null)}</div>`;
    const c = $('leitorConteudo');
    c.innerHTML = `${kickerHTML(n, ctx)}<h1 id="leitorTitulo">${esc(n.titulo)}</h1>${metaHTML(n)}${compartilharHTML(n)}` +
      `<div id="leitorFotos" class="reader-media"></div><div id="leitorVideo"></div><div id="leitorRadar"><p class="reader-note">Carregando o resumo…</p></div>${fonte}<div id="leitorMiniaturas"></div>` +
      compartilharHTML(n) + IG_CARD + `<footer class="reader-foot"><span>Fonte: ${esc(n.fonte)}${n.uf ? ' · ' + esc(NOME_UF[n.uf]) : ''} · ${esc(cats)}</span>` +
      `<span class="links"><a class="link-sm" id="leitorLink" href="${esc(n.url || '#')}" target="_blank" rel="noopener noreferrer"${n.url ? '' : ' aria-disabled="true"'}>ver original ↗</a>` +
      `<button type="button" class="link-sm" id="compartilhar">compartilhar</button></span>` +
      (n.outras.length ? `<span class="also">também em: ${n.outras.map(([f, url, k, dd]) => `<a class="link-sm" href="${esc(urlSegura(url || '') || '#')}" target="_blank" rel="noopener noreferrer" data-outra="${Number(k)}">${esc(f)}</a>${dd ? ` <span class="fonte-quando">(${esc(quandoCurto(dd))})</span>` : ''}`).join(', ')}</span>` : '') +
      '</footer>';
    c.dataset.i = String(n.i);
    montarGaleria(n, n.img ? [n.img] : []);
    carregarDetalhe(n.i).then((t) => {
      if (c.dataset.i !== String(n.i)) return;
      // O arquivo leve do navegador não traz o link original, o resumo completo nem os links das
      // outras fontes: vêm aqui, com os detalhes da notícia.
      const u = urlSegura(t.u || '');
      if (u && !n.url) { n.url = u; $('leitorLink').href = u; $('leitorLink').removeAttribute('aria-disabled'); }
      if (t.r && t.r.length > (n.resumo || '').length) n.resumo = t.r;
      if (Array.isArray(t.o)) {
        for (const [, url, k] of t.o) {
          const a = c.querySelector(`[data-outra="${Number(k)}"]`);
          const v = urlSegura(url || '');
          if (a && v && a.getAttribute('href') === '#') a.href = v;
        }
      }
      if (Array.isArray(t.g) && t.g.length > 1) montarGaleria(n, t.g.map(urlSegura).filter(Boolean));
      $('leitorVideo').innerHTML = videoHTML(t);
      $('leitorRadar').innerHTML = fichaHTML(n, t);
      $('leitorTexto').innerHTML = fonteHTML(n, t);
      const ler = c.querySelector('[data-ler-original]');
      if (ler && n.url) ler.href = n.url;
      // Ainda sem trecho ou sem as fotos da matéria: o servidor lê o original na hora.
      const semTexto = !(Array.isArray(t.p) && t.p.length) && !t.tr;
      const poucasFotos = !n.semFoto && !(Array.isArray(t.g) && t.g.length > 1);  // sf: foto da fonte tem marca d'água
      if (!semTexto && !poucasFotos) return;
      if (semTexto) $('leitorTexto').insertAdjacentHTML('afterbegin', '<p class="reader-note" id="lendoOriginal">Buscando o texto e as fotos na reportagem original…</p>');
      fetch(`/api/materia?i=${n.i}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((r) => {
        if (c.dataset.i !== String(n.i)) return;
        $('lendoOriginal')?.remove();
        if (!r) return;
        const u = urlSegura(r.u || '');
        if (u && !n.url) { n.url = u; $('leitorLink').href = u; $('leitorLink').removeAttribute('aria-disabled'); }
        const fotos = (Array.isArray(r.g) ? r.g : []).map(urlSegura).filter(Boolean);
        if (poucasFotos && fotos.length > (Array.isArray(t.g) ? t.g.length : (n.img ? 1 : 0))) montarGaleria(n, fotos);
        if (semTexto && (r.tr || (Array.isArray(r.p) && r.p.length))) {
          $('leitorTexto').innerHTML = fonteHTML(n, { ...t, tr: r.tr, tt: r.tt, p: r.p, l: r.l });
          c.querySelectorAll('[data-ler-original]').forEach((a) => { if (n.url) a.href = n.url; });
        }
      });
    });
    // Depois dos detalhes (que já trazem os links), o que faltar vem de feed_links.json.
    carregarDetalhe(n.i).then(() => {
    if (c.dataset.i !== String(n.i)) return;
    const semLink = [...c.querySelectorAll('[data-outra]')].filter((a) => a.getAttribute('href') === '#');
    if (semLink.length || !n.url) {
      carregarLinks().then((links) => {
        semLink.forEach((a) => { const u = urlSegura(links[a.dataset.outra] || ''); if (u) a.href = u; else a.replaceWith(a.textContent); });
        if (!n.url && c.dataset.i === String(n.i)) {
          const u = urlSegura(links[n.i] || '');
          if (u) {
            n.url = u; $('leitorLink').href = u; $('leitorLink').removeAttribute('aria-disabled');
            c.querySelectorAll('[data-ler-original]').forEach((a) => { a.href = u; });
          }
        }
      });
    }
    });
    $('leitorLink').addEventListener('click', (e) => { if (e.currentTarget.getAttribute('aria-disabled') === 'true') e.preventDefault(); });
    $('compartilhar').addEventListener('click', async () => {
      const link = `${location.origin}${urlNoticia(n)}`;
      try {
        if (navigator.share) await navigator.share({ title: n.titulo, url: link });
        else { await navigator.clipboard.writeText(link); $('compartilhar').textContent = 'link copiado ✓'; }
      } catch { /* cancelado */ }
    });
    if (!$('leitor').open) $('leitor').showModal();
    $('leitor').scrollTop = 0;
    if (atualizarUrl) history.pushState({ leitor: n.i }, '', `#noticia-${n.i}`);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-read]');
    // Notícia que chegou depois da carga da página: segue o link para a página própria.
    if (a && !ctx.porIndice.has(Number(a.dataset.read)) && a.href) return;
    if (a) { e.preventDefault(); abrir(a.dataset.read); }
  });
  $('leitor').addEventListener('click', (e) => {
    if (e.target === $('leitor')) return $('leitor').close();
    const nav = e.target.closest('[data-gal]');
    if (nav) return irPara(Math.min(galeria.fotos.length - 1, Math.max(0, galeria.atual + Number(nav.dataset.gal))));
    const f = e.target.closest('[data-foto]');
    if (f) abrirVisor(Number(f.dataset.foto));
  });
  $('fecharLeitor').addEventListener('click', () => $('leitor').close());
  $('leitor').addEventListener('close', () => {
    if (history.state && history.state.leitor != null) history.back();
    else if (location.hash.startsWith('#noticia-')) history.replaceState(null, '', location.pathname + location.search);
    aoFechar?.();
  });
  $('visor').addEventListener('click', (e) => {
    const nav = e.target.closest('[data-visor]');
    if (nav) return abrirVisor(galeria.atual + Number(nav.dataset.visor));
    if (e.target === $('visor') || e.target.closest('#fecharVisor')) $('visor').close();
  });
  $('visor').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') abrirVisor(galeria.atual + 1);
    if (e.key === 'ArrowLeft') abrirVisor(galeria.atual - 1);
  });
  let x0 = null;
  $('visor').addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  $('visor').addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) abrirVisor(galeria.atual + (dx < 0 ? 1 : -1));
    x0 = null;
  });
  const deHash = () => location.hash.match(/^#noticia-(\d+)$/)?.[1];
  window.addEventListener('popstate', () => {
    const i = deHash();
    if (i != null) abrir(i, { atualizarUrl: false });
    else if ($('leitor').open) $('leitor').close();
  });
  const inicial = deHash();
  if (inicial != null) abrir(inicial, { atualizarUrl: false });
  return abrir;
}

// Barra de compartilhamento (leitor): copiar link e menu do sistema.
document.addEventListener('click', async (e) => {
  const copiar = e.target.closest('[data-copiar]');
  const comp = e.target.closest('[data-compartilhar]');
  if (!copiar && !comp) return;
  const b = copiar || comp;
  const link = b.dataset.copiar || b.dataset.compartilhar;
  try {
    if (comp && navigator.share) { await navigator.share({ title: comp.dataset.titulo || document.title, url: link }); return; }
    await navigator.clipboard.writeText(link);
    const antes = b.textContent; b.textContent = 'Link copiado ✓'; setTimeout(() => { b.textContent = antes; }, 2000);
  } catch { /* cancelado */ }
});
