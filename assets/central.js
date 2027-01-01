/* Central de notícias: manchete, destaques, Em alta, panorama, editorias e busca. */
import { $, esc, num, fold, debounce, relativo, horaBR, qtd, ESTADOS, NOME_UF, CURTO, carregarFeed, carregarAnos, anosForaDoFeed, indiceAnos, iniciarCabecalho, midia, renderMapa, ranking, urlNoticia, ICONES, ICONE, buscarDados } from './core.js';
import { iniciarLeitor, kickerHTML, metaHTML } from './leitor.js';

const POR_PAGINA = 20;
const DIA = 86400000;
const st = { ctx: null, filtro: { q: '', uf: '', cat: '', ano: '' }, lista: [], limite: POR_PAGINA };

// ---------- blocos de matéria ----------
// Linha fina curta: só o começo do resumo do veículo, cortado no fim de uma palavra.
const curto = (t, max = 180) => (t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, '') + '…');
const story = (n, { dek = false, img = true, cont = false } = {}) =>
  `<a class="story" href="${urlNoticia(n)}" data-read="${n.i}">${img ? midia(n, { contador: cont }) : ''}` +
  `${kickerHTML(n, st.ctx, st.filtro.cat || null)}<h3 class="headline">${esc(n.titulo)}</h3>${dek && n.resumo ? `<p class="dek">${esc(curto(n.resumo))}</p>` : ''}${metaHTML(n)}</a>`;
const linha = (n) => `<li><a class="story" href="${urlNoticia(n)}" data-read="${n.i}"><div>${kickerHTML(n, st.ctx, st.filtro.cat || null)}` +
  `<h3 class="headline">${esc(n.titulo)}</h3>${n.resumo ? `<p class="dek">${esc(curto(n.resumo, 120))}</p>` : ''}${metaHTML(n)}</div>${midia(n)}</a></li>`;

// ---------- filtros na URL (compatível com links antigos) ----------
function lerHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  // Busca vinda das páginas próprias (/?q=...): passa para o formato da Central.
  const busca = new URLSearchParams(location.search).get('q');
  if (busca && !p.get('q')) p.set('q', busca);
  const legado = location.hash.match(/^#estado-(.+)$/);
  let uf = (p.get('uf') || '').toUpperCase();
  if (legado) { const v = decodeURIComponent(legado[1]); uf = NOME_UF[v.toUpperCase()] ? v.toUpperCase() : (ESTADOS.find(([, n]) => n === v) || [''])[0]; }
  const cat = p.get('cat') ?? '';
  return { q: p.get('q') || '', uf: NOME_UF[uf] ? uf : '', cat: /^\d$/.test(cat) ? cat : '', ano: /^\d{4}$/.test(p.get('ano') || '') ? p.get('ano') : '' };
}
function escreverHash() {
  const p = new URLSearchParams();
  for (const k of ['q', 'uf', 'cat', 'ano']) if (st.filtro[k]) p.set(k, st.filtro[k]);
  const h = p.toString();
  history.replaceState(history.state, '', h ? '#' + h : location.pathname);
}
const temFiltro = () => Object.values(st.filtro).some(Boolean);
function definir(parcial, { rolar = true } = {}) {
  Object.assign(st.filtro, parcial);
  st.limite = POR_PAGINA;
  escreverHash();
  garantirAno().then(() => {
    render();
    if (rolar) (temFiltro() ? $('resultados') : $('conteudo')).scrollIntoView({ block: 'start' });
  });
  render();
}
// O feed.json traz os últimos 6 meses; um ano anterior é carregado quando escolhido no filtro.
async function garantirAno() {
  const ano = Number(st.filtro.ano);
  if (!ano || !st.ctx || (st.ctx.anosCarregados || new Set()).has(String(ano))) return;
  if (!(await anosForaDoFeed()).includes(ano)) return;
  $('lista').innerHTML = `<li class="empty">Carregando as notícias de ${ano}…</li>`;
  await carregarAnos(st.ctx, [ano]);
}
// Busca em todo o acervo (todos os anos), a pedido do leitor.
async function buscarTudo(botao) {
  const anos = await anosForaDoFeed();
  botao.disabled = true;
  await carregarAnos(st.ctx, anos, (feitos, total) => { botao.textContent = `Carregando o acervo… ${feitos}/${total} anos`; });
  st.tudo = true;
  render();
}

// ---------- faixa "Agora": as mais recentes, em duas linhas rolando sem parar ----------
// As linhas andam sozinhas (param quando o leitor passa o mouse ou toca nelas). A página confere
// agora.json (poucos KB) a cada minuto; se chegou notícia, busca o feed e atualiza na hora.
let agoraAssinatura = '';
function renderAgora(ns, agora) {
  // Só o que é de agora: as das últimas 3 horas (no mínimo 10 notícias; se faltar, amplia até 6, 12 e 24 horas).
  const validas = ns.filter((n) => n.data && n.data.getTime() <= agora + 3600000);
  const ate = (h) => validas.filter((n) => agora - n.data.getTime() <= h * 3600000);
  const itens = ([3, 6, 12, 24].map(ate).find((l) => l.length >= 10) || validas.slice(0, 12)).slice(0, 24);
  const assinatura = itens.map((n) => n.i).join(',');
  if (assinatura === agoraAssinatura && $('agora').childElementCount) return;  // mesmas notícias
  agoraAssinatura = assinatura;
  const li = (n, copia) => `<li${copia ? ' aria-hidden="true"' : ''}><a href="${urlNoticia(n)}" data-read="${n.i}"${copia ? ' tabindex="-1"' : ''}>` +
    `<time>${esc(agora - (n.data?.getTime() || 0) < DIA ? horaBR(n.data) : relativo(n.data))}</time>${esc(n.titulo)}</a></li>`;
  // Linha 1: 1ª, 3ª, 5ª... mais novas; linha 2: 2ª, 4ª, 6ª... (as duas começam pelas mais recentes).
  const linhas = [itens.filter((_, k) => k % 2 === 0), itens.filter((_, k) => k % 2 === 1)];
  ['agora', 'agora2'].forEach((id, k) => {
    const ol = $(id);
    if (!ol) return;
    const lista = linhas[k].length ? linhas[k] : linhas[0];
    // Duas cópias seguidas: a animação anda metade da largura e recomeça sem salto.
    ol.innerHTML = lista.map((n) => li(n, false)).join('') + lista.map((n) => li(n, true)).join('');
    ol.classList.remove('rolando');
    requestAnimationFrame(() => {
      const metade = ol.scrollWidth / 2;
      // ~55 px por segundo; a 2ª linha um pouco mais lenta, para as duas não andarem coladas.
      ol.style.setProperty('--dur', `${Math.max(30, Math.round(metade / (k ? 48 : 55)))}s`);
      ol.classList.add('rolando');
    });
  });
  $('agoraFaixa').hidden = temFiltro();
}

// Confere a cada minuto se chegou notícia nova (agora.json, poucos KB); só então baixa o feed.
let agoraVistos = '';
async function conferirAgora() {
  if (document.hidden || !st.ctx) return;
  let r;
  try { r = await buscarDados(`agora.json?t=${Date.now()}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)); } catch { return; }
  const ids = (r?.noticias || []).map((n) => n.i);
  if (!ids.length) return;
  const assinatura = ids.join(',');
  if (assinatura === agoraVistos) return renderAgora(st.ctx.noticias, Date.now());
  agoraVistos = assinatura;
  if (ids.some((i) => !st.ctx.porIndice.has(i))) await atualizarAoVivo();
}

async function atualizarAoVivo() {
  if (document.hidden || !st.ctx) return;
  let novo;
  try { novo = await carregarFeed('feed-recente.json', { novo: true }); } catch { return; }
  const ctx = st.ctx;
  const chegaram = novo.noticias.filter((n) => !ctx.porIndice.has(n.i));
  // Período coberto pelo feed novo (31 dias): o que não está mais nele foi juntado como
  // duplicata ou retirado do site; sai também da página aberta.
  const ids = new Set(novo.noticias.map((n) => n.i));
  const desde = Math.min(...novo.noticias.map((n) => n.data?.getTime() || Infinity));
  const sairam = ctx.noticias.filter((n) => n.data && n.data.getTime() >= desde && !ids.has(n.i));
  // Versões atualizadas (outras fontes, foto, resumo) das que continuam.
  const mudaram = novo.noticias.filter((n) => ctx.porIndice.has(n.i));
  if (chegaram.length || sairam.length || mudaram.length) {
    for (const n of sairam) ctx.porIndice.delete(n.i);
    for (const n of [...chegaram, ...mudaram]) ctx.porIndice.set(n.i, n);
    const fora = new Set(sairam.map((n) => n.i));
    ctx.noticias = [...chegaram, ...ctx.noticias.filter((n) => !fora.has(n.i)).map((n) => ctx.porIndice.get(n.i) || n)]
      .sort((a, b) => (b.data?.getTime() || 0) - (a.data?.getTime() || 0));
  }
  if (novo.atualizado) {
    ctx.atualizado = novo.atualizado;
    if ($('atualizado')) $('atualizado').textContent = `Atualizado ${relativo(novo.atualizado)} · ${num(ctx.noticias.length)} notícias`;
  }
  if (!chegaram.length && !sairam.length) return renderAgora(ctx.noticias, Date.now());  // as antigas saem da faixa
  // No topo da página, sem leitor aberto e sem filtro: atualiza a página inicial inteira.
  if (!temFiltro() && window.scrollY < 400 && !$('leitor')?.open) { renderInicio(); render(); }
  else renderAgora(ctx.noticias, Date.now());
}

// ---------- página inicial ----------
function renderInicio() {
  const ns = st.ctx.noticias, agora = Date.now();
  const recentes = (dias) => ns.filter((n) => n.data && agora - n.data.getTime() <= dias * DIA && n.data.getTime() <= agora + 3600000);

  renderAgora(ns, agora);

  // Importância da notícia (manchete e "Em alta"):
  // - tamanho da apreensão (escala logarítmica: 1 t de droga pesa mais que 10 kg);
  // - repercussão (quantos veículos publicaram);
  // - apreensão concreta no título; notícias de soltura, julgamento ou
  //   desdobramento judicial perdem peso;
  // - prazo de validade: a nota cai pela metade a cada 12 horas, então a
  //   manchete é sempre do dia, mas a mais importante do dia fica no topo.
  const horas = (n) => Math.max(0, (agora - (n.data?.getTime() || 0)) / 3600000);
  const log = (v) => Math.log10(1 + (v || 0));
  const importancia = (n) => {
    const q = n.q || {};
    const drogas = (q.coc || 0) + (q.mac || 0) + (q.skh || 0) + (q.cra || 0) + (q.sin || 0) + (q.dro || 0);
    let p = 1;
    p += log(drogas) * 1.6;                       // 100 kg ≈ 3,2; 1 t ≈ 4,8
    p += log(q.arm) * 2 + log(q.fuz) * 2.5;       // armas e, sobretudo, fuzis
    p += log(q.mun) * 0.8;
    p += Math.min(n.outras.length, 10) * 0.25;    // repercussão (desempata; a quantidade manda)
    if (n.texto) p += 0.3;                        // nota oficial ou texto completo disponível
    if (/apreen|apreend|confisc/i.test(n.titulo)) p += 1;
    if (/\b(PF|PRF|Receita Federal|Pol[ií]cia Federal|FICCO|Gaeco)\b|opera[çc][ãa]o/i.test(n.titulo)) p += 0.5;
    if (/\b(solta|soltura|liberad[oa]|absolvid|julgament|condenad|habeas|(?<!ap[óo]s\s)den[uú]ncia(?!\s+an[ôo]nima)|audi[êe]ncia|foragid|incinera|destr[oó]i|queima|nega\s+liberdade|mant[ée]m\s+pris|Justi[çc]a\s+(?:Federal\s+)?(?:nega|mant[ée]m|manda|decreta))/i.test(n.titulo)) p -= 2;
    return Math.max(0.2, p);
  };
  // "Adolescente apreendido": apreensão de pessoa (ato infracional), não de material. Fica no site,
  // mas não disputa manchete, destaques nem as principais da Fronteira.
  const SO_PESSOA = /\b(?:adolescentes?|menor(?:es)?(?: de idade)?|jove[mn]s? de 1[0-7] anos|crian[çc]as?)\b[^.]{0,60}?\bapreendid[oa]s?\b|\bapreendid[oa]s?\b[^.]{0,25}?\b(?:adolescentes?|menor(?:es)?)\b|\bapreend(?:e|em|eu|eram)\s+(?:(?:um|uma|dois|duas|tr[êe]s|\d+)\s+)?(?:adolescentes?|menor(?:es)?)\b|ato infracional/i;
  const soPessoa = (n) => SO_PESSOA.test(n.titulo) && !(n.q && Object.keys(n.q).length);
  const nota = (n) => importancia(n) * Math.pow(0.5, horas(n) / 12) * (soPessoa(n) ? 0.3 : 1);
  const tipo = (n) => n.cats[0] ?? 8;
  const tamanho = (n) => {
    const q = n.q || {};
    switch (tipo(n)) {
      case 0: return (q.coc || 0) + (q.mac || 0) + (q.skh || 0) + (q.cra || 0) + (q.sin || 0) + (q.dro || 0);   // kg de droga
      case 1: return (q.fuz || 0) * 10 + (q.arm || 0) + (q.mun || 0) / 100;                       // fuzis pesam mais
      default: return n.vq || 0;                                                                   // valor em R$
    }
  };
  const tamanhoNo = (n, c) => tamanho({ ...n, cats: [c] });
  const desdobramento = (n) => /\b(solta|soltura|liberad[oa]|absolvid|julgament|condenad|habeas|(?<!ap[óo]s\s)den[uú]ncia(?!\s+an[ôo]nima)|audi[êe]ncia|foragid|incinera|destr[oó]i|queima|nega\s+liberdade|mant[ée]m\s+pris|Justi[çc]a\s+(?:Federal\s+)?(?:nega|mant[ée]m|manda|decreta))/i.test(n.titulo);
  const ordemPorTipo = (a, b) => (soPessoa(a) - soPessoa(b)) || (desdobramento(a) - desdobramento(b)) || (tipo(a) - tipo(b)) ||
    (tamanho(b) - tamanho(a)) || (importancia(b) - importancia(a)) || (b.data - a.data);
  const comFoto = ns.filter((n) => n.img && n.data && n.data.getTime() <= agora + 3600000);
  // Destaques = notícias DO DIA (horário de Brasília), da mais relevante para a
  // menos relevante: maior quantidade apreendida primeiro, depois repercussão.
  // Só se o dia ainda tiver menos de 5 com foto (de madrugada), entra a véspera.
  // Dia em Brasília (UTC-3 o ano todo, sem horário de verão desde 2019). Conta direta: toLocaleDateString
  // com fuso, chamado dezenas de milhares de vezes, levava ~7 s no celular (24/11/2026).
  const diaBR = (d) => new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
  const hoje = diaBR(new Date(agora));
  const ontem = diaBR(new Date(agora - DIA));
  // PADRÃO (dono do site, 21/11/2026): a página inicial mostra SÓ notícias com a data do dia.
  // A véspera entra apenas enquanto o dia ainda não tem nenhuma notícia (logo após a meia-noite).
  const ehHoje = (n) => n.data && diaBR(n.data) === hoje;
  const doDia = comFoto.filter(ehHoje);
  // REGRA DEFINITIVA DOS DESTAQUES (dono do site, 25/11/2026): destaque principal só com foto do material
  // apreendido (capas_ia), sem notícia de morte e sem desdobramento. Enquanto o dia não tiver 3 notícias assim,
  // os destaques vêm das MAIORES de ontem inteiro (não das últimas da noite): depois da meia-noite a capa
  // continua com as apreensões mais relevantes até o novo dia ter as suas.
  const MORTE = /\b(morre|morreu|morrem|mort[oa]s?|[óo]bito|assassinad|executad|homic[íi]dio|cad[áa]ver|corpos?\s+(?:[ée]|s[ãa]o|foi|foram)\s+encontrad|carbonizad|latroc[íi]nio)/i;
  const desdobra0 = (n) => /\b(solta|soltura|liberad[oa]|absolvid|julgament|condenad|habeas|(?<!ap[óo]s\s)den[uú]ncia(?!\s+an[ôo]nima)|audi[êe]ncia|foragid|incinera|destr[oó]i|queima|nega\s+liberdade|mant[ée]m\s+pris|Justi[çc]a\s+(?:Federal\s+)?(?:nega|mant[ée]m|manda|decreta))/i.test(n.titulo);
  // Balanço de período (bl, classificar.balanco, 01/12/2026) nunca vai ao topo.
  const elegivel = (n) => Boolean(n.img) && !n.balanco && !desdobra0(n) && !MORTE.test(n.titulo);
  // RELEVÂNCIA MÍNIMA para o topo (dono, 27/11/2026: medicamentos na PRC-280 e tráfico pequeno em Cascavel "têm pouca
  // relevância para estar no principal"): 10 kg+ de droga (cocaína/crack: 2 kg+), fuzil, 3+ armas, 100+ munições ou R$ 100 mil+. Enquanto o dia
  // não tiver 2 assim, os destaques continuam com as maiores de ontem.
  const kgD = (n) => ['coc', 'mac', 'skh', 'cra', 'sin', 'dro'].reduce((t, k) => t + (n.q?.[k] || 0), 0);
  // PESO DA APREENSÃO em R$ aproximados (dono, 01/12/2026: "maiores apreensões, cocaína em grande escala, depois outras
  // drogas; valem também apreensões milionárias: celulares, cigarros e mercadorias que movimentam muito dinheiro").
  // Cocaína/crack ~R$ 50 mil/kg, outras drogas ~R$ 2 mil/kg, fuzil R$ 60 mil, arma R$ 6 mil, munição R$ 15.
  // Valor em R$ (vq) só conta quando é do MATERIAL apreendido (contrabando, mercadorias, dinheiro, veículos),
  // nunca fraude, lavagem, bloqueio de bens ou prejuízo; "N celulares" sem valor = R$ 2 mil cada.
  const VALOR_NAO_MATERIAL = /confer[êe]ncia|semin[áa]rio|palestra|curso|evento|balan[çc]o|fraude|lavagem|bloquei|sequestr|desvi|golpe|preju[íi]zo|movimenta|cripto|sonega|INSS|esquema|faturamento|lucro|rombo|multas?\b|d[ée]bitos?\b|d[íi]vidas?\b|IPVA/i;
  // "Nova aduana ... tem primeira apreensão" (dono, 09/12/2026): contrabando de R$ 1 milhão ficava fora das relevantes.
  const MATERIAL_VALOR = /\b(?:apreend\w*|encontr\w*|flagr\w*|intercept\w*|retid\w*)\b[^.]*\b(?:R\$|celulares|smartphones|cigarros?|mercadorias?|eletr[ôo]nicos|carga|dinheiro|esp[ée]cie|joias|ouro|pneus|bebidas|perfumes|produtos)|\b(?:R\$|celulares|cigarros?|mercadorias?|carga|dinheiro)\b[^.]*\b(?:apreendid\w*|encontrad\w*|retid\w*)|\b(?:primeira|grande|maior)\s+apreens[ãa]o\b/i;
  const DINHEIRO_DIRETO = /\b(?:apreend\w*|encontr\w*|ret[ée]m|retêm|flagrad\w*)\s+(?:(?:cerca|mais|perto)\s+de\s+|quase\s+)?R\$\s*\d/i;
  const valorMaterial = (n) => {
    const t = n.titulo || '';
    // "apreende R$ 394 mil, fuzil e submetralhadora" (dono, 10/12/2026): o verbo seguido do R$ é o dinheiro apreendido,
    // em qualquer editoria (antes só contava em contrabando/mercadorias e a notícia de MT valia R$ 66 mil).
    const direto = DINHEIRO_DIRETO.test(t) && !VALOR_NAO_MATERIAL.test(t);
    // "Fuga com prejuízo milionário: PM Rodoviária apreende R$ 1 milhão em cigarros" (dono, 19/12/2026: ficava fora dos
    // principais pela palavra "prejuízo"): o verbo seguido de "R$ N em <material>" é o valor do que foi apreendido.
    const emMaterial = /\b(?:apreend\w*|ret[ée]m|retêm|intercept\w*)\s+(?:(?:cerca|mais|perto)\s+de\s+|quase\s+)?R\$\s*[\d.,]+\s*(?:mil|milh[õoã]\w*)?\s+em\s+(?:cigarros|mercadorias|eletr[ôo]nicos|celulares|produtos|perfumes|bebidas|pneus|joias|ouro|medicamentos|contrabando)/i.test(t);
    // "CPE apreende drogas avaliadas em cerca de R$ 102 mil" (dono, 01/01/2027: ficava fora das relevantes): valor das drogas.
    const drogaAvaliada = /\b(?:drogas?|entorpecentes|maconha|coca[íi]na|crack|skunk|haxixe)\s+avaliad[oa]s?\s+em\b/i.test(t);
    let v = (n.vq && n.vq < 2e9 && (emMaterial || drogaAvaliada || (((MATERIAL_VALOR.test(t) && [2, 3, 4, 6, 8].includes(n.cats[0] ?? 8)) || direto) && !VALOR_NAO_MATERIAL.test(t)))) ? n.vq : 0;
    // "18,7 mil celulares" (07/12/2026: era lido como 7 mil): vírgula decimal faz parte do número.
    const cel = t.match(/(\d[\d.]*(?:,\d+)?)\s*(mil\s+)?(?:aparelhos\s+)?(?:celulares|smartphones|iPhones)/i);
    if (cel) v = Math.max(v, parseFloat(cel[1].replace(/\./g, '').replace(',', '.')) * (cel[2] ? 1000 : 1) * 2000);
    return v;
  };
  const pesoApreensao = (n) => {
    const q = n.q || {};
    // Dry e ice (sintéticas) quase pelo preço da cocaína (dono, 09/12/2026): R$ 40 mil/kg, entre as prioridades.
    return ((q.coc || 0) + (q.cra || 0)) * 50000 + (q.sin || 0) * 40000 + ((q.mac || 0) + (q.skh || 0) + (q.dro || 0)) * 2000 +
      (q.fuz || 0) * 60000 + (q.arm || 0) * 6000 + (q.mun || 0) * 15 + valorMaterial(n);
  };
  const relevante = (n) => pesoApreensao(n) >= 100000 || kgD(n) >= 10 || (n.q?.coc || 0) + (n.q?.cra || 0) + (n.q?.sin || 0) >= 2 || (n.q?.fuz || 0) >= 1 || (n.q?.arm || 0) >= 3 || (n.q?.mun || 0) >= 100;
  const elegivelHoje = doDia.filter((n) => elegivel(n) && n.fotoMaterial && relevante(n));
  const pool = elegivelHoje.length >= 2 ? doDia : [...doDia, ...comFoto.filter((n) => diaBR(n.data) === ontem)];
  // Ordem dos destaques: por TIPO (drogas, armas, contrabando, veículos,
  // dinheiro, ambientais, medicamentos, patrimoniais, outras) e, dentro de cada
  // tipo, da maior apreensão para a menor. Desdobramentos (soltura, condenação,
  // incineração) vão para o fim.
  const destaques = [...pool].sort(ordemPorTipo);
  // Manchete (dono do site, 21/11/2026): a notícia MAIS RELEVANTE do dia, partindo das instituições
  // policiais: fonte oficial (PF, PRF, polícias, Receita) pesa mais; depois o tamanho da apreensão e a
  // repercussão (importância). Desdobramentos (soltura, condenação) e apreensão só de pessoa ficam de fora.
  const INSTITUICAO = /\b(PF|PRF|Pol[ií]cia (?:Federal|Rodovi[áa]ria|Civil|Militar|Penal)|PM|PC|Receita Federal|Gaeco|FICCO|BOPE|DOF|Gefron|BPFron|Rotam|Denarc|Ibama|Marinha|Ex[ée]rcito|For[çc]a Nacional)\b/i;
  const pontosManchete = (n) => importancia(n) + (n.oficial ? 3 : 0) + (INSTITUICAO.test(n.titulo) ? 1 : 0)
    - (desdobramento(n) || soPessoa(n) ? 5 : 0);
  // TRÊS PRINCIPAIS (dono do site, 24/11/2026): 1ª e 2ª = maiores apreensões do dia COM FOTO, pelo volume
  // de droga; depois os critérios já estabelecidos (pontosManchete). 3ª = Fronteira (abaixo).
  const kgDroga = (n) => ['coc', 'mac', 'skh', 'cra', 'sin', 'dro'].reduce((t, k) => t + (n.q?.[k] || 0), 0);
  const fora = (n) => desdobramento(n) || soPessoa(n);
  // Vídeo de apreensão grande dá mais engajamento (dono, 01/12/2026): entre as relevantes, com vídeo vem antes.
  const comVideoRelev = (n) => Boolean(n.video) && relevante(n);
  const porVolume = (a, b) => (fora(a) - fora(b)) || (Boolean(b.img) - Boolean(a.img)) || (pesoApreensao(b) - pesoApreensao(a)) || (comVideoRelev(b) - comVideoRelev(a)) ||
    (pontosManchete(b) - pontosManchete(a)) || (b.data - a.data);
  const candPrinc = pool.filter((n) => elegivel(n) && !fora(n));
  const comMaterial = candPrinc.filter((n) => n.fotoMaterial);
  const basePrinc = comMaterial.length >= 2 ? comMaterial : candPrinc.length ? candPrinc : pool;
  // RODÍZIO DOS DESTAQUES (dono do site, 26/11/2026: "está muito tempo as mesmas fotos"): a cada 2 horas
  // os 2 primeiros destaques giram, em pares, entre as 6 maiores do dia (mesmas regras: foto do material,
  // sem morte, sem desdobramento); a maior volta ao topo a cada ciclo. A Fronteira gira entre as 3 primeiras.
  const ordPrinc = [...basePrinc].sort(porVolume);
  const ordRelev = ordPrinc.filter(relevante);
  // Mesmo fato duas vezes no topo (01/12/2026: "Receita apreende mais de R$ 1 mi em mercadorias na BR-277" às 7h e às 14h,
  // ainda não unidas pelo juiz de duplicatas): mesmo peso e 3+ palavras em comum = a mesma apreensão; fica uma só.
  const palavrasT = (n) => new Set(fold(n.titulo || '').split(/[^a-z0-9$]+/).filter((w) => w.length > 3));
  const mesmoFato = (a, b) => {
    if (!a || !b || a === b) return a === b;
    if (pesoApreensao(a) !== pesoApreensao(b) || !pesoApreensao(a) || (a.uf && b.uf && a.uf !== b.uf)) return false;
    const pb = palavrasT(b);
    return [...palavrasT(a)].filter((w) => pb.has(w)).length >= 3;
  };
  // RODÍZIO VOLTA (dono, 02/12/2026, substitui o "sem rodízio" de 01/12): a cada 2 h a 1ª e a 2ª giram, em pares,
  // entre as 6 maiores relevantes do dia (sem repetir a mesma apreensão); a Fronteira gira entre as 3 primeiras
  // do nível mais alto. Cocaína em grande escala continua garantida na 2ª.
  const top6 = [];
  for (const n of (ordRelev.length >= 2 ? ordRelev : ordPrinc)) {
    if (!top6.some((t) => mesmoFato(t, n))) top6.push(n);
    if (top6.length === 6) break;
  }
  // Rodízio só entre apreensões de porte parecido (dono, 02/12/2026: "R$ 5 milhões em ouro" e "670 kg de maconha" saíram
  // do topo para dar vez a 143 kg e 60 kg): entra na vaga quem tem ao menos METADE do peso da 2ª maior do dia.
  // As muito maiores ficam fixas no topo; as parecidas giram.
  const corteRod = top6.length > 1 ? pesoApreensao(top6[1]) / 2 : 0;
  for (let k = top6.length - 1; k >= 2; k--) if (pesoApreensao(top6[k]) < corteRod) top6.splice(k, 1);
  const RODIZIO = Math.floor(agora / (2 * 3600e3));
  // A MUITO maior do dia fica FIXA na 1ª (dono, 31/12/2026: "1,1 tonelada de cocaína" em SC, R$ 55 mi, saía do topo no
  // rodízio para dar vez a 50 kg): 3x ou mais o peso da 2ª maior não gira; a 2ª vaga gira entre as demais.
  const fixa = top6.length > 2 && pesoApreensao(top6[0]) >= 3 * pesoApreensao(top6[1]);
  const parRod = fixa ? 0 : top6.length > 2 ? (RODIZIO % Math.ceil(top6.length / 2)) * 2 : 0;
  const manchete = top6[parRod];
  const segunda0 = (fixa ? top6[1 + RODIZIO % (top6.length - 1)] : top6[parRod + 1]) || top6.find((n) => n !== manchete) || ordPrinc.find((n) => !mesmoFato(n, manchete));
  // Cocaína sempre entre as principais (dono do site, 24/11/2026): vale muito mais por quilo que a
  // maconha. Se nenhuma das duas é de cocaína/pasta base/crack, a 2ª vira a maior de cocaína do dia (com foto).
  // Dry e ice também (dono, 09/12/2026: preço quase igual ao da cocaína).
  const kgCoca = (n) => (n.q?.coc || 0) + (n.q?.cra || 0) + (n.q?.sin || 0);
  const coca = [...basePrinc].filter((n) => n.img && !fora(n) && kgCoca(n) > 0)
    .sort((a, b) => kgCoca(b) - kgCoca(a) || pontosManchete(b) - pontosManchete(a) || b.data - a.data)[0];
  // Só cocaína em GRANDE escala (5 kg+, dono 01/12/2026): "pacotes de cocaína" de 1 kg tirava da 2ª uma apreensão maior.
  const segunda = coca && kgCoca(coca) >= 5 && manchete && !kgCoca(manchete) && !(segunda0 && kgCoca(segunda0) >= 5) ? coca : segunda0;
  const principais = [manchete || ns[0], segunda].filter(Boolean);
  const usados = new Set(principais);
  // 3ª principal, da Fronteira: 1) PRF em Foz do Iguaçu ou Santa Terezinha de Itaipu; 2) Ponte da Amizade;
  // 3) Foz e Santa Terezinha por outros órgãos; 4) demais, na ordem regional (prioridadeFr). Dentro de cada
  // nível, a maior apreensão de droga. Com foto; SEMPRE do dia (sem nenhuma hoje, das últimas 48 h).
  const FOZ_ST = /Foz do Igua[çc]u|Santa Terezinha de Itaipu/i;
  const PRF = /\bPRF\b|Pol[ií]cia Rodovi[áa]ria Federal/i;
  const PONTE = /Ponte da Amizade/i;
  const textoFr = (n) => `${n.titulo} ${n.resumo || ''} ${n.cidade || ''}`;
  const nivelFr = (n) => {
    const t = textoFr(n);
    if (FOZ_ST.test(t) && (PRF.test(t) || PRF.test(n.fonte) || n.orgao === 'Polícia Rodoviária Federal')) return 0;
    if (PONTE.test(t)) return 1;
    if (FOZ_ST.test(t)) return 2;
    return 3 + (n.prioridadeFr || 9);
  };
  const candFr = (h) => ns.filter((n) => n.polo && elegivel(n) && !usados.has(n) && !fora(n) && n.data && horas(n) <= h && n.data.getTime() <= agora + 3600000)
    .sort((a, b) => Boolean(b.fotoMaterial) - Boolean(a.fotoMaterial));
  // REGRA DEFINITIVA (dono, 02/12/2026: "a da fronteira está desatualizada"): a 3ª é SEMPRE de HOJE quando houver
  // alguma notícia de fronteira elegível do dia; relevância mínima só escolhe DENTRO do dia (antes, sem relevante
  // hoje, uma relevante de ontem ficava no topo). Só sem nenhuma de hoje vale a das últimas 48 h.
  const frHoje = candFr(24).filter(ehHoje);
  const frHojeRel = frHoje.filter(relevante);
  // Sem relevante hoje (dono, 19/12/2026: "nove porções de crack" em Cascavel ficou na 3ª com 919 kg e R$ 160 mil da fronteira
  // já na 1ª e na 2ª: "não tem a relevância para estar aqui"): vale a relevante das últimas 24 h antes da pequena de hoje.
  const fr24Rel = candFr(24).filter(relevante);
  const poolFr = frHojeRel.length ? frHojeRel : fr24Rel.length ? fr24Rel : (frHoje.length ? frHoje : candFr(48).filter((n) => diaBR(n.data) === ontem));
  const ordFr = [...poolFr].sort((a, b) => nivelFr(a) - nivelFr(b) || (Boolean(b.fotoMaterial) - Boolean(a.fotoMaterial)) || pesoApreensao(b) - pesoApreensao(a) || nota(b) - nota(a) || b.data - a.data);
  // Fronteira: gira a cada 2 h entre as 3 primeiras do nível mais alto (dono, 02/12/2026).
  const livresFr = ordFr.filter((n) => !principais.some((p) => mesmoFato(n, p)));
  const topFr = livresFr.filter((n) => nivelFr(n) === nivelFr(livresFr[0] || {})).slice(0, 3);
  const terceira = topFr.length ? topFr[RODIZIO % topFr.length] : livresFr[0];
  if (terceira) { principais.push(terceira); usados.add(terceira); }
  // Faixa abaixo das principais (24/11/2026): maior quantidade de droga primeiro, depois as de mais
  // repercussão (importância: tamanho da apreensão + veículos que publicaram).
  // Com foto antes de sem foto em toda lista (26/11/2026: notícia sem foto abria a Fronteira).
  const porPrioridade = (a, b) => (fora(a) - fora(b)) || (Boolean(b.img) - Boolean(a.img)) || (comVideoRelev(b) - comVideoRelev(a)) || (pesoApreensao(b) - pesoApreensao(a)) || (importancia(b) - importancia(a)) || (b.data - a.data);
  const lado = destaques.filter((n) => !usados.has(n)).sort(porPrioridade).slice(0, 4);
  lado.forEach((n) => usados.add(n));

  // Fronteira: 2 principais (com foto) e até 6 menores, das últimas 24 h (amplia para 48 h e 7 dias
  // se houver poucas), sem repetir a manchete e os destaques. Ordem: importância com prazo de validade.
  const daFronteira = (h) => ns.filter((n) => n.polo && !usados.has(n) && n.data && horas(n) <= h && n.data.getTime() <= agora + 3600000);
  // Ordem pedida pelo responsável: Foz do Iguaçu, Guaíra, Toledo, Santa Helena, Medianeira, São Miguel
  // do Iguaçu, Itaipulândia, demais lindeiras de Itaipu e, por fim, as outras fronteiras. A região de
  // Foz e do Lago de Itaipu entra sempre que tiver notícia nas últimas 48 h.
  const janelaFr = daFronteira(24).filter(ehHoje);
  // Dia com pouca notícia de fronteira (fim de semana): completa com as dos dias anteriores, as mais
  // recentes primeiro, para a seção não ficar vazia (dono do site, 22/11/2026). As de hoje vêm antes.
  const itaipu48 = [];
  if (janelaFr.length < 3) {
    for (const h of [48, 72, 168]) {
      for (const n of daFronteira(h)) if (!janelaFr.includes(n) && !itaipu48.includes(n)) itaipu48.push(n);
      if (janelaFr.length + itaipu48.length >= 8) break;
    }
  }
  // Primeiro o dia (hoje antes de ontem); dentro do dia, a ordem regional (Foz primeiro) e a relevância.
  const ordemFr = [...janelaFr, ...itaipu48].sort((a, b) => diaBR(b.data).localeCompare(diaBR(a.data)) ||
    (soPessoa(a) - soPessoa(b)) || a.prioridadeFr - b.prioridadeFr || nota(b) - nota(a) || b.data - a.data);
  // Destaque só com foto do próprio item (26/11/2026: ter link não é ter foto; o site não busca a foto no
  // link original, e a notícia sem foto abria a Fronteira com o brasão). Sem nenhuma com foto, vale a ordem pura.
  const temFoto = (n) => Boolean(n.img);
  const frPrincipais = [...ordemFr.filter(temFoto), ...ordemFr.filter((n) => !temFoto(n))].slice(0, 2);
  // Menores: apreensão de adolescente sem material (moto roubada etc.) só entra se faltar notícia.
  const restoFr = ordemFr.filter((n) => !frPrincipais.includes(n));
  // Até 6 visíveis; mais até 8 aparecem no botão "Ver mais notícias" (24/11/2026).
  const frTodas = [...restoFr.filter((n) => !soPessoa(n) && n.img), ...restoFr.filter((n) => !soPessoa(n) && !n.img),
    ...restoFr.filter(soPessoa)].slice(0, 14);
  const frMenores = frTodas.slice(0, 6).sort(porPrioridade);
  const frExtras = frTodas.slice(6).sort(porPrioridade);
  [...frPrincipais, ...frMenores, ...frExtras].forEach((n) => usados.add(n));
  const lugarFr = (n) => `${n.cidade ? `${n.cidade} (${n.uf})` : (NOME_UF[n.uf] || '')}`;
  const blocoFronteira = frPrincipais.length ? `<section class="fronteira" aria-label="Fronteira">` +
    `<div class="section-head ed-head"><span class="ed-ic">${ICONE.mapa}</span><h2>Fronteira</h2>` +
    `<a class="ed-qtd" href="#resultados" ${frExtras.length ? 'data-fr-mais' : 'data-ir-lista'}>${frPrincipais.length + frMenores.length + frExtras.length} notícias</a></div>` +
    `<div class="fr-principais">${frPrincipais.map((n) => `<a class="story" href="${urlNoticia(n)}" data-read="${n.i}">${midia(n)}` +
      `<div><div class="kicker">${esc(n.polo)}</div><h3 class="headline">${esc(n.titulo)}</h3>` +
      `${n.resumo ? `<p class="dek">${esc(curto(n.resumo, 160))}</p>` : ''}${metaHTML(n)}</div></a>`).join('')}</div>` +
    (frMenores.length ? `<ul class="fr-menores">${[...frMenores, ...frExtras].map((n, k) => `<li${k >= frMenores.length ? ' class="fr-extra" hidden' : ''}><a class="story com-foto" href="${urlNoticia(n)}" data-read="${n.i}">` +
      `<div><span class="fr-lugar">${esc(lugarFr(n))}</span><h4 class="headline">${esc(n.titulo)}</h4>${metaHTML(n)}</div>${midia(n)}</a></li>`).join('')}</ul>` : '') +
    `<div class="ver-mais">${frExtras.length ? '<button type="button" data-fr-mais>Ver mais notícias</button>' : '<a href="#resultados" data-ir-lista>Ver mais notícias</a>'}</div>` +
    `</section>` : '';

  // Em alta: publicadas por mais veículos nas últimas 24 h (ou 48 h, se houver poucas).
  const repercutidas = (h) => recentes(h / 24).filter((n) => n.outras.length && !usados.has(n));
  // Sem repercutida livre hoje, valem as que já estão nos destaques; sem nenhuma, o quadro não
  // aparece (nunca um quadro vazio na página inicial, 22/11/2026).
  const porNota = (a, b) => nota(b) - nota(a) || b.data - a.data;
  let alta = repercutidas(24).filter(ehHoje).sort(porNota).slice(0, 5);
  if (!alta.length) alta = recentes(1).filter((n) => n.outras.length && ehHoje(n)).sort(porNota).slice(0, 5);

  // Panorama de 30 dias (apreensões noticiadas).
  const r30 = recentes(30);
  const soma = (k) => r30.reduce((s, n) => s + (n.q?.[k] || 0), 0);
  // Série diária dos 30 dias para o mini-gráfico de cada número (24/11/2026).
  const dias30 = Array.from({ length: 30 }, (_, k) => diaBR(new Date(agora - (29 - k) * DIA)));
  const serie = (f) => { const m = new Map(dias30.map((d) => [d, 0])); r30.forEach((n) => { const d = diaBR(n.data); if (m.has(d)) m.set(d, m.get(d) + f(n)); }); return [...m.values()]; };
  const mini = (vals, rotulo) => {
    const max = Math.max(...vals, 1), w = 4, gap = 1.6;
    const barras = vals.map((v, k) => { const h = Math.max(1.5, (v / max) * 30); return `<rect x="${(k * (w + gap)).toFixed(1)}" y="${(32 - h).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" rx="1"${k === vals.length - 1 ? ' class="hoje"' : ''}/>`; }).join('');
    return `<svg class="k30-spark" viewBox="0 0 ${(30 * (w + gap)).toFixed(0)} 32" preserveAspectRatio="none" role="img" aria-label="${esc(rotulo)} por dia nos últimos 30 dias">${barras}</svg>`;
  };
  const kpi30 = (rotulo, valor, vals, icone) => `<div class="k30"><div class="k30-top"><span class="k30-ic">${icone}</span><dt>${rotulo}</dt></div>` +
    `<dd>${valor}</dd>${mini(vals, rotulo)}</div>`;
  const porUf = {};
  r30.forEach((n) => { if (n.uf) porUf[n.uf] = (porUf[n.uf] || 0) + 1; });

  // Editorias: os tipos mais noticiados em 30 dias.
  const porCat = new Map();
  r30.forEach((n) => n.cats.forEach((c) => { if (c !== 8) porCat.set(c, (porCat.get(c) || []).concat(n)); }));
  // Editorias na mesma ordem dos tipos (drogas primeiro), as 4 primeiras com notícias.
  const editorias = [...porCat].filter(([, l]) => l.some(ehHoje)).sort((a, b) => a[0] - b[0]).slice(0, 4);

  // Painel "Hoje no Brasil" (24/11/2026): números do dia até agora e, como referência, o total de ONTEM
  // no dia inteiro. Sem porcentagem: de manhã o dia sempre parece menor (muita notícia da madrugada só
  // chega horas depois), e "▼ 67%" às 8h enganaria o leitor.
  const deHoje = ns.filter((n) => ehHoje(n) && n.data.getTime() <= agora);
  const deOntem = ns.filter((n) => n.data && diaBR(n.data) === ontem);
  const drogasDe = (l) => l.reduce((s, n) => s + ['coc', 'mac', 'skh', 'cra', 'sin', 'dro'].reduce((t, k) => t + (n.q?.[k] || 0), 0), 0);
  const armasDe = (l) => l.reduce((s, n) => s + (n.q?.arm || 0) + (n.q?.fuz || 0), 0);
  const municoesDe = (l) => l.reduce((s, n) => s + (n.q?.mun || 0), 0);
  const ref = (txt) => `<span class="var">ontem: ${txt}</span>`;
  const semana = [...Array(7)].map((_, k) => diaBR(new Date(agora - (6 - k) * DIA)));
  const porDia = semana.map((d) => ns.filter((n) => n.data && diaBR(n.data) === d).length);
  const maxDia = Math.max(1, ...porDia);
  const barras = porDia.map((v, k) => {
    const h = Math.max(2, Math.round(v / maxDia * 34));
    return `<rect x="${k * 14}" y="${36 - h}" width="10" height="${h}" rx="2"${k === 6 ? ' class="hoje"' : ''}><title>${semana[k].split('-').reverse().slice(0, 2).join('/')}: ${num(v)} notícias${k === 6 ? ' (até agora)' : ''}</title></rect>`;
  }).join('');
  const ufsHoje = new Set(deHoje.map((n) => n.uf).filter(Boolean)).size;
  const cartao = (rotulo, valor, extra = '', icone = '') => `<div class="hp-card">${icone ? `<span class="hp-ic">${icone}</span>` : ''}<dt>${rotulo}</dt><dd>${valor}</dd>${extra}</div>`;
  const painelDia = deHoje.length ? `<section class="hoje-painel" aria-label="Hoje no Brasil">` +
    `<div class="hp-head"><h2><span class="hp-ic hp-ic-tit">${ICONE.relogio}</span>Hoje no Brasil</h2><span class="hp-hora">até ${esc(horaBR(new Date(agora)))}</span></div><dl class="hp-grid">` +
    cartao('Apreensões noticiadas', num(deHoje.length), ref(num(deOntem.length)) +
      `<svg class="hp-spark" viewBox="0 0 94 36" role="img" aria-label="Notícias por dia nos últimos 7 dias">${barras}</svg>`,
      ICONE.jornal) +
    cartao('Drogas', `≈ ${qtd(drogasDe(deHoje), 'kg')}`, ref(`≈ ${qtd(drogasDe(deOntem), 'kg')}`), ICONES[0]) +
    cartao('Armas de fogo', num(armasDe(deHoje)), ref(num(armasDe(deOntem))), ICONES[1]) +
    cartao('Munições', num(municoesDe(deHoje)), ref(num(municoesDe(deOntem))), ICONE.municao) +
    cartao('Estados', `${ufsHoje}<small>/27</small>`, ref(`${new Set(deOntem.map((n) => n.uf).filter(Boolean)).size}/27`), ICONE.mapa) +
    `</dl><p class="note">Hoje até agora; ontem, o dia inteiro. As notícias da madrugada e da manhã continuam chegando ao longo do dia. Quantidades informadas pela imprensa; sem valor de estatística oficial.</p></section>` : '';

  $('inicio').innerHTML = painelDia +
    `<div class="section-head ed-head ed-principais"><span class="ed-ic">${ICONE.sirene}</span><h2>Destaques do dia</h2>` +
    `<span class="ed-qtd">${new Date(agora).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'America/Sao_Paulo' }).replace('.', '')}</span></div>` +
    `<section class="lead" aria-label="Destaques do dia">` +
      `<div class="lead-tres">${principais.map((n, k) => (k === 2 ? '<div class="principal-fr">' : '<div>') +
        (k === 2 ? `<span class="tag-fr">Fronteira${n.polo ? ' · ' + esc(n.polo) : ''}</span>` : '') +
        story(n, { dek: true, cont: k === 0 }).replace('<h3 class="headline">', '<h2 class="headline">').replace('</h3>', '</h2>') + '</div>').join('')}</div>` +
      (lado.length ? `<div class="lead-side lead-faixa">${lado.map((n) => `<a class="story" href="${urlNoticia(n)}" data-read="${n.i}"><div>${kickerHTML(n, st.ctx)}<h3 class="headline">${esc(n.titulo)}</h3>${metaHTML(n)}</div>${midia(n)}</a>`).join('')}</div>` +
        `<div class="ver-mais"><a href="#resultados" data-ir-lista>Ver mais notícias</a></div>` : '') +
    `</section>` +
    blocoFronteira +
    `<div class="section-head ed-head"><span class="ed-ic">${ICONE.grafico}</span><h2>${alta.length ? 'Em alta e em números' : 'Em números'}</h2><a class="ed-link" href="observatorio">Observatório →</a></div>` +
    `<section class="band${alta.length ? '' : ' sem-alta'}">` +
      (alta.length ? `<div class="panel panel-alta"><h3><span class="alta-ponto" aria-hidden="true"></span>Em alta</h3><ol class="trend">${alta.map((n) =>
        `<li><a class="story com-foto" href="${urlNoticia(n)}" data-read="${n.i}"><div><h4 class="headline">${esc(n.titulo)}</h4><div class="meta"><span class="sources">${n.outras.length + 1} veículos</span> · ${esc(relativo(n.data))}</div></div>${midia(n)}</a></li>`).join('')}</ol>` +
        `<p class="note">Matérias de hoje publicadas por mais veículos.</p></div>` : '') +
      `<div class="panel panel-30"><h3>Últimos 30 dias</h3><dl class="k30s">` +
        kpi30('Notícias', num(r30.length), serie(() => 1), ICONE.jornal) +
        kpi30('Cocaína', `≈ ${qtd(soma('coc'), 'kg')}`, serie((n) => n.q?.coc || 0), ICONE.tablete) +
        kpi30('Maconha e skunk', `≈ ${qtd(soma('mac') + soma('skh'), 'kg')}`, serie((n) => (n.q?.mac || 0) + (n.q?.skh || 0)), ICONES[0]) +
        kpi30('Armas de fogo', `≈ ${qtd(soma('arm'), 'un')}`, serie((n) => n.q?.arm || 0), ICONES[1]) +
      `</dl><p class="note">Valores estimados com base nas quantidades informadas pela imprensa. Apreensões sem peso divulgado não integram a soma. Dados de caráter informativo, sem valor de estatística oficial.</p></div>` +
      `<div class="panel"><h3>Notícias por estado · 30 dias</h3><div class="map" id="mapaInicio"></div></div>` +
    `</section>` +
    `<div class="editorias">${editorias.map(([c, itens]) => {
      // Cada matéria aparece em uma só editoria da página inicial.
      // Na editoria: sempre o mais recente. Janela = últimas 24 h (amplia para
      // 48 h, 72 h ou 7 dias só se o tipo tiver menos de 4 matérias). Abre com a
      // maior apreensão DO DIA (com foto); só sem notícia de hoje vale a de ontem.
      // A lista ao lado vem por data.
      const porTamanho = (a, b) => (desdobramento(a) - desdobramento(b)) || (tamanhoNo(b, c) - tamanhoNo(a, c)) || (b.data - a.data);
      const janela = itens.filter((n) => !usados.has(n) && ehHoje(n) && n.data.getTime() <= agora + 3600000);
      if (!janela.length) return '';
      // Notícia de HOJE (horário de Brasília) sempre antes da de ontem; dentro do dia, a maior
      // apreensão (antes, a janela de 24 h deixava a maior de ontem abrir a editoria pela manhã).
      const livres = [...janela].sort((a, b) => diaBR(b.data).localeCompare(diaBR(a.data)) || porTamanho(a, b));
      const primeira = livres.find((n) => n.img) || livres[0];
      usados.add(primeira);
      const resto = janela.filter((n) => n !== primeira && !usados.has(n)).sort(porPrioridade).slice(0, 3);
      resto.forEach((n) => usados.add(n));
      // Título da editoria em destaque (24/11/2026): ícone vermelho, nome forte e quantas notícias hoje.
      // Dentro da editoria o tipo não se repete na primeira notícia: só o lugar.
      const lugarEd = (x) => x.cidade ? `${x.cidade} (${x.uf})` : (NOME_UF[x.uf] || '');
      return `<section class="editoria"><div class="section-head ed-head"><span class="ed-ic">${ICONES[c] || ''}</span>` +
        `<h2>${esc(st.ctx.categorias[c])}</h2><a class="ed-qtd" href="#cat=${c}" data-cat="${c}" data-mais="1" title="Ver todas as notícias de ${esc(st.ctx.categorias[c])}">${janela.length} hoje</a></div>` +
        `<div class="first"><a class="story" href="${urlNoticia(primeira)}" data-read="${primeira.i}">${midia(primeira)}<div>${lugarEd(primeira) ? `<div class="kicker">${esc(lugarEd(primeira))}</div>` : ''}<h3 class="headline">${esc(primeira.titulo)}</h3>${metaHTML(primeira)}</div></a></div>` +
        `<ul>${resto.map((n) => `<li><a class="story com-foto" href="${urlNoticia(n)}" data-read="${n.i}"><div><h3 class="headline">${esc(n.titulo)}</h3>${metaHTML(n)}</div>${midia(n)}</a></li>`).join('')}</ul>` +
        `<div class="ver-mais"><a href="#cat=${c}" data-cat="${c}" data-mais="1">Ver mais notícias</a></div></section>`;
    }).join('')}</div>`;
  renderMapa($('mapaInicio'), porUf, { rotulo: 'Notícias por estado nos últimos 30 dias', formato: (v) => `${num(v)} notícias`, aoClicar: (uf) => definir({ uf }) });
}

// ---------- lista e filtros ----------
function filtrar() {
  const { q, uf, cat, ano } = st.filtro;
  // Palavras curtas de ligação ("do", "de", "em") não filtram nada; cada termo precisa
  // ser começo de palavra; com 2+ termos, a frase inteira também é aceita.
  const LIGACAO = new Set(['a', 'o', 'as', 'os', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'nas', 'nos']);
  const palavras = fold(q).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const termos = palavras.filter((t) => !LIGACAO.has(t) || palavras.length === 1).map((t) => ' ' + t);
  const c = cat === '' ? -1 : Number(cat);
  return st.ctx.noticias.filter((n) => (!uf || n.uf === uf) && (c < 0 || n.cats.includes(c)) &&
    (!ano || String(n.ano) === ano) && termos.every((t) => n.busca.includes(t)));
}
function render() {
  const f = st.filtro, filtrado = temFiltro();
  $('inicio').hidden = filtrado;
  $('agoraFaixa').hidden = filtrado;  // renderAgora respeita o mesmo filtro
  st.lista = filtrar();
  const partes = [f.cat !== '' ? st.ctx.categorias[f.cat] : '', f.uf ? NOME_UF[f.uf] : '', f.ano, f.q ? `“${f.q}”` : ''].filter(Boolean);
  $('resTitulo').textContent = filtrado ? partes.join(' · ') : 'Últimas notícias';
  $('contagem').innerHTML = `<b>${num(st.lista.length)}</b> ${st.lista.length === 1 ? 'notícia' : 'notícias'}`;
  $('lista').innerHTML = st.lista.length ? st.lista.slice(0, st.limite).map(linha).join('')
    : '<li class="empty">Nenhuma notícia encontrada. Tente outro termo ou remova um filtro.</li>';
  $('mais').hidden = st.limite >= st.lista.length;
  // Busca sem ano escolhido: procura nos últimos 6 meses e oferece o acervo inteiro.
  if (f.q && !f.ano && !st.tudo && st.ctx.recorte) {
    $('lista').insertAdjacentHTML('beforeend', `<li class="empty busca-tudo">Resultados dos últimos 6 meses. ` +
      `<button type="button" class="btn ghost" id="buscarTudo">Buscar em todo o acervo (desde 2006)</button></li>`);
    $('buscarTudo').addEventListener('click', (e) => buscarTudo(e.currentTarget));
  }
  $('limpar').hidden = !filtrado;
  $('fEstado').value = f.uf; $('fCategoria').value = f.cat; $('fAno').value = f.ano;
  if ($('buscaTopo').value.trim() !== f.q) $('buscaTopo').value = f.q;  // não apaga o espaço que a pessoa acabou de digitar
  document.querySelectorAll('#editorias a').forEach((a) => a.setAttribute('aria-current', String((a.dataset.cat ?? '') === f.cat && !f.q)));
  const sel = $('selEstado'); if (sel) sel.value = f.uf;
  // Painel lateral: refinar dentro do resultado atual.
  const porUf = {}, porCat = new Map();
  st.lista.forEach((n) => { if (n.uf) porUf[n.uf] = (porUf[n.uf] || 0) + 1; n.cats.forEach((c) => porCat.set(c, (porCat.get(c) || 0) + 1)); });
  renderMapa($('mapaLado'), porUf, { sel: f.uf, rotulo: 'Notícias do resultado por estado', formato: (v) => `${num(v)} notícias`, aoClicar: (uf) => definir({ uf: f.uf === uf ? '' : uf }) });
  ranking($('rankTipos'), [...porCat].sort((a, b) => b[1] - a[1]).map(([c, v]) => [String(c), v, st.ctx.categorias[c]]), { attr: 'data-cat', sel: f.cat });
}

function montarControles() {
  $('editorias').innerHTML = `<a href="./" data-cat="">Todas</a>` +
    st.ctx.categorias.map((c, k) => `<a href="#cat=${k}" data-cat="${k}">${esc(CURTO[k] || c)}</a>`).join('') +
    `<span class="sep" aria-hidden="true"></span><label class="sr" for="selEstado">Estado</label><select id="selEstado"><option value="">Todos os estados</option>${ESTADOS.map(([uf, n]) => `<option value="${uf}">${esc(n)}</option>`).join('')}</select>`;
  $('fEstado').insertAdjacentHTML('beforeend', ESTADOS.map(([uf, n]) => `<option value="${uf}">${esc(n)}</option>`).join(''));
  $('fCategoria').insertAdjacentHTML('beforeend', st.ctx.categorias.map((c, k) => `<option value="${k}">${esc(c)}</option>`).join(''));
  // Anos do acervo inteiro (anos/indice.json); os anteriores aos 6 meses do feed carregam ao escolher.
  indiceAnos().then((ind) => {
    const anos = [...new Set([...Object.keys(ind?.anos || {}).map(Number), ...st.ctx.noticias.map((n) => n.ano)])]
      .filter((a) => a >= 2006).sort((a, b) => b - a);
    $('fAno').insertAdjacentHTML('beforeend', anos.map((a) => `<option value="${a}">${a}</option>`).join(''));
    $('fAno').value = st.filtro.ano;
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-cat]');
    if (!a || e.target.closest('[data-read]')) return;
    e.preventDefault();
    const c = a.dataset.cat;
    definir(a.closest('#editorias') || a.dataset.mais ? { cat: c, q: '' } : { cat: st.filtro.cat === c ? '' : c });
  });
  $('selEstado').addEventListener('change', (e) => definir({ uf: e.target.value }));
  $('fEstado').addEventListener('change', (e) => definir({ uf: e.target.value }, { rolar: false }));
  $('fCategoria').addEventListener('change', (e) => definir({ cat: e.target.value }, { rolar: false }));
  $('fAno').addEventListener('change', (e) => definir({ ano: e.target.value }, { rolar: false }));
  $('limpar').addEventListener('click', () => definir({ q: '', uf: '', cat: '', ano: '' }));
  $('mais').addEventListener('click', () => { st.limite += POR_PAGINA; render(); });
  // "Ver mais notícias" (24/11/2026): na Fronteira mostra as demais; nos destaques leva à lista completa.
  document.addEventListener('click', (e) => {
    const fr = e.target.closest('[data-fr-mais]');
    if (fr) {
      e.preventDefault();
      const sec = fr.closest('section');
      sec.querySelectorAll('.fr-extra').forEach((li) => { li.hidden = false; });
      sec.querySelectorAll('[data-fr-mais]').forEach((b) => { b.removeAttribute('data-fr-mais'); b.setAttribute('data-ir-lista', ''); });
      const bt = sec.querySelector('.ver-mais button');
      if (bt) bt.outerHTML = '<a href="#resultados" data-ir-lista>Ver mais notícias</a>';
      return;
    }
    const ir = e.target.closest('[data-ir-lista]');
    if (ir) {
      e.preventDefault();
      $('resultados').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  $('formBusca').addEventListener('submit', (e) => { e.preventDefault(); definir({ q: $('buscaTopo').value.trim() }); });
  $('buscaTopo').addEventListener('input', debounce((e) => { if (e.target.value.trim().length !== 1) definir({ q: e.target.value.trim() }, { rolar: false }); }, 250));
  window.addEventListener('hashchange', () => {
    if (/^#noticia-/.test(location.hash)) return;
    const h = lerHash();
    if (['q', 'uf', 'cat', 'ano'].some((k) => h[k] !== st.filtro[k])) definir(h, { rolar: false });
  });
}

async function iniciar() {
  // Celular (24/11/2026): abre SÓ com os últimos 31 dias (feed-recente.json) e monta tudo com eles; o
  // acervo de 6 meses (feed.json, ~20 MB) vem depois, quando o navegador está livre, sem disputar a rede
  // nem o processador com a primeira tela. Com busca/filtro na URL, o acervo completo vem direto.
  $('lista').innerHTML = '<li><div class="sk" style="height:120px;margin:18px 0"></div></li>'.repeat(4);
  const h0 = lerHash();
  const comFiltro = h0.q || h0.uf || h0.cat || h0.ano;
  let ctx = null;
  if (!comFiltro) ctx = await carregarFeed('feed-recente.json').catch(() => null);
  const completo = !ctx;
  if (!ctx) {
    try { ctx = await carregarFeed(); } catch (err) {
      console.error(err);
      $('lista').innerHTML = '<li class="empty">Não foi possível carregar as notícias. Verifique a conexão e recarregue a página.</li>';
      return;
    }
  }
  st.ctx = ctx;
  iniciarCabecalho(Promise.resolve(ctx));
  montarControles();
  Object.assign(st.filtro, lerHash());
  renderInicio();
  render();
  if (st.filtro.ano) garantirAno().then(render);
  iniciarLeitor(st.ctx);
  setInterval(atualizarAoVivo, 5 * 60000);
  setInterval(conferirAgora, 30000);  // notícia nova aparece na faixa Agora em até 30 s depois de publicada
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirAgora(); });
  if (completo) return;
  // Acervo de 6 meses em segundo plano: entra no MESMO objeto (o leitor e os filtros já o usam).
  const trazerTudo = () => carregarFeed().then((tudo) => {
    Object.assign(st.ctx, tudo);
    iniciarCabecalho(Promise.resolve(st.ctx));
    render();
  }).catch((err) => console.error(err));
  if ('requestIdleCallback' in window) requestIdleCallback(trazerTudo, { timeout: 5000 });
  else setTimeout(trazerTudo, 3000);
}
iniciar();
