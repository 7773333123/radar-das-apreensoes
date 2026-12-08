/* Visitantes: avisa o servidor (api/visita.js), nunca no navegador do dono (marca de assets/dono.js).
   Só país, estado e cidade aproximados; nada aparece no site.
   - 1ª visita do dia do navegador = uma PESSOA;
   - volta depois de 10 min ou mais sem abrir o site = nova VISITA da mesma pessoa ("retorno", 24/11/2026).
   Uso por visita (dono do site, 26/11/2026: "quantos acessos cada um faz, quantas notícias, tempo e quando
   retornam"): um código ANÔNIMO sorteado e guardado só neste navegador (não é IP nem dado pessoal; some ao limpar
   os dados do navegador) junta as visitas da mesma pessoa. Conta quantas páginas e notícias foram abertas e, desde
   08/12/2026 (dono: "rastrear os conteúdos de maior acesso"), QUAIS: só o endereço da página do site e o filtro
   (#uf=, #cat=), até 20 por visita; e o tempo com o site na tela. O resumo vai num aviso ao sair da página (no
   máximo a cada 2 min). Nada disso aparece no site. */
(function () {
  var ls;
  try { ls = window.localStorage; if (ls.getItem('radar_dono') === '1') return; } catch (e) { return; }
  var ler = function (k, d) { try { var v = JSON.parse(ls.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var gravar = function (k, v) { try { ls.setItem(k, JSON.stringify(v)); } catch (e) { /* sem registro */ } };
  var agora = Date.now();
  var hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

  // Código anônimo do navegador (sorteado; não identifica ninguém).
  var id = ler('radar_id', '');
  if (!/^[a-z0-9]{12}$/.test(id)) {
    var b = new Uint8Array(12);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.random() * 256; });
    id = Array.prototype.map.call(b, function (x) { return 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]; }).join('');
    gravar('radar_id', id);
  }

  // Visita: nova no primeiro acesso do dia ou depois de 10 min sem abrir o site.
  var ultima = Number(ls.getItem('radar_visita_ultima') || 0);
  var novoDia = ls.getItem('radar_visita_dia') !== hoje;
  var novaVisita = novoDia || agora - ultima >= 10 * 60 * 1000;
  ls.setItem('radar_visita_ultima', String(agora));
  var dias = ler('radar_dias', []);
  var sessao = ler('radar_sessao', null);
  if (novaVisita || !sessao) {
    var anterior = dias.filter(function (d) { return d !== hoje; }).slice(-1)[0] || '';
    if (dias[dias.length - 1] !== hoje) { dias.push(hoje); gravar('radar_dias', dias.slice(-90)); }
    var nDia = novoDia ? 1 : (ler('radar_visitas_hoje', 0) + 1);
    gravar('radar_visitas_hoje', nDia);
    sessao = { v: nDia, ini: agora, pags: 0, nots: 0, ms: 0, env: '', lis: [] };
    ls.setItem('radar_visita_dia', hoje);
    var desde = anterior ? Math.round((Date.parse(hoje) - Date.parse(anterior)) / 864e5) : -1;
    var q = '?id=' + id + '&v=' + nDia + '&dias=' + dias.length + '&desde=' + desde + (novoDia ? '' : '&retorno=1') +
      '&de=' + origem() + '&ent=' + entrada() + '&pg=' + encodeURIComponent(pagina());
    try { fetch('/api/visita' + q, { method: 'POST', keepalive: true }).catch(function () {}); } catch (e) { /* sem registro */ }
  }
  // De onde veio a visita (dono, 07/12/2026: estudo dos 500 acessos/dia). Só o TIPO de origem (google, instagram,
  // whatsapp, direto...) e o tipo de página de entrada (inicio, noticia, estado...): nunca o endereço completo.
  function origem() {
    var u = navigator.userAgent || '', utm = '';
    try { utm = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 30); } catch (e) { /* sem utm */ }
    if (utm) return 'utm-' + utm;
    if (/Instagram/.test(u)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB/.test(u)) return 'facebook';
    var r = '';
    try { r = new URL(document.referrer).hostname.toLowerCase(); } catch (e) { r = ''; }
    if (!r) return 'direto';
    if (/(^|\.)radardasapreensoes\.com\.br$/.test(r)) return 'interno';
    var mapa = [[/news\.google/, 'google-noticias'], [/discover\.google/, 'google-discover'], [/google\./, 'google'], [/bing\.com$/, 'bing'], [/(^|\.)(instagram\.com|l\.instagram\.com)$/, 'instagram'],
      [/(facebook\.com|fb\.com|fb\.me)$/, 'facebook'], [/whatsapp|wa\.me$/, 'whatsapp'], [/(t\.co|twitter\.com|x\.com)$/, 'x'],
      [/threads\.net$/, 'threads'], [/(youtube\.com|youtu\.be)$/, 'youtube'], [/(t\.me|telegram)/, 'telegram'],
      [/duckduckgo/, 'duckduckgo'], [/yahoo/, 'yahoo'], [/(chatgpt\.com|openai\.com)$/, 'chatgpt'], [/perplexity/, 'perplexity'],
      [/msn\.com/, 'msn']];
    for (var k = 0; k < mapa.length; k++) if (mapa[k][0].test(r)) return mapa[k][1];
    return 'site-' + r.replace(/^www\./, '').replace(/[^a-z0-9.-]/g, '').slice(0, 40);
  }
  // Endereço da página do site (sem domínio nem parâmetros), com a notícia aberta no leitor (#noticia-ID) ou o filtro.
  function pagina(h) {
    var p = location.pathname + (h === undefined ? (/^#(noticia-\d+|uf=|cat=)/.test(location.hash) ? location.hash : '') : h);
    return p.replace(/[^A-Za-z0-9\/_.#=%-]/g, '').slice(0, 140);
  }
  function anotar(p) {
    if (!sessao.lis) sessao.lis = [];
    if (p && sessao.lis.length < 20 && sessao.lis[sessao.lis.length - 1] !== p) sessao.lis.push(p);
  }
  function entrada() {
    var c = location.pathname.split('/')[1] || '';
    if (!c || c === 'index.html') return /^#noticia-/.test(location.hash) ? 'noticia' : 'inicio';
    return c.replace(/\.html$/, '').replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'outra';
  }
  var salvar = function () { gravar('radar_sessao', sessao); };
  sessao.pags += 1;
  anotar(pagina());
  if (/^\/noticia\//.test(location.pathname) || /^#noticia-/.test(location.hash)) sessao.nots += 1;
  salvar();

  // Notícia aberta no leitor da página inicial (#noticia-ID) e filtros (#cat=..., #uf=...) = página vista.
  var hashAnterior = location.hash;
  window.addEventListener('hashchange', function () {
    if (location.hash === hashAnterior) return;
    hashAnterior = location.hash;
    if (/^#noticia-\d+$/.test(location.hash)) sessao.nots += 1; else if (location.hash) sessao.pags += 1;
    anotar(pagina());
    ls.setItem('radar_visita_ultima', String(Date.now()));
    salvar();
  });
  // O leitor abre a notícia com history.pushState (não dispara hashchange).
  var push = history.pushState;
  history.pushState = function (estado, t, url) {
    var r = push.apply(this, arguments);
    if (/#noticia-\d+$/.test(String(url || ''))) { hashAnterior = location.hash; sessao.nots += 1; anotar(pagina()); salvar(); }
    return r;
  };

  // Tempo com o site na tela.
  var visivelDesde = document.visibilityState === 'visible' ? Date.now() : 0;
  var ultimoEnvio = 0;
  document.addEventListener('visibilitychange', function () {
    var t = Date.now();
    if (document.visibilityState === 'visible') { visivelDesde = t; ls.setItem('radar_visita_ultima', String(t)); return; }
    if (visivelDesde) { sessao.ms += t - visivelDesde; visivelDesde = 0; }
    salvar();
    var resumo = [sessao.pags, sessao.nots, Math.round(sessao.ms / 1000), (sessao.lis || []).length].join(',');
    if (resumo === sessao.env || t - ultimoEnvio < 120000) return;
    ultimoEnvio = t;
    sessao.env = resumo;
    salvar();
    var dados = JSON.stringify({ id: id, v: sessao.v, pags: sessao.pags, nots: sessao.nots, seg: Math.round(sessao.ms / 1000),
      ini: new Date(sessao.ini).toISOString().slice(0, 16) + 'Z', lis: sessao.lis || [] });
    try {
      if (!navigator.sendBeacon || !navigator.sendBeacon('/api/visita?ev=uso', new Blob([dados], { type: 'text/plain' }))) {
        fetch('/api/visita?ev=uso', { method: 'POST', body: dados, keepalive: true }).catch(function () {});
      }
    } catch (e) { /* sem registro */ }
  });
})();
