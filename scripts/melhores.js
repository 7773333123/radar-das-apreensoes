// Melhores notícias de um período com AS MESMAS regras do site (dono, 07/12/2026: "quando for fazer a pesquisa a
// regra é clara! Ler com cuidado, monitorar com cuidado, não passar despercebido"). Usado para Reels, Stories e
// pedidos do dono: nunca montar a lista "de cabeça". As regras (peso, valor do material, celulares, relevância,
// morte, desdobramento, só pessoa) são lidas do próprio assets/central.js, então seguem o site sozinhas.
//   node scripts/melhores.js <feed.json> <desde AAAA-MM-DDTHH:MM> [quantas=15]
// Cada linha traz alertas para conferir à mão: fonte estrangeira, sem estado, balanço, sem foto, morte, repetida.
const fs = require('fs');
const path = require('path');
const [, , arqFeed, desde = '', quantas = '15'] = process.argv;
if (!arqFeed) { console.error('uso: node scripts/melhores.js <feed.json> <desde> [quantas]'); process.exit(1); }
const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'central.js'), 'utf8');
const pegar = (nome) => {
  // Função com corpo em bloco termina em "\n  };"; o resto, no primeiro ";" de fim de linha.
  const m = src.match(new RegExp(`const ${nome} = (\\([^)]*\\) => \\{[\\s\\S]*?\\n  \\})\\;\\n`)) ||
    src.match(new RegExp(`const ${nome} = ([\\s\\S]*?);\\n`));
  if (!m) throw new Error(`regra ${nome} não encontrada em assets/central.js`);
  return m[1];
};
// eslint-disable-next-line no-eval
const R = eval(`(() => {
  const VALOR_NAO_MATERIAL = ${pegar('VALOR_NAO_MATERIAL')};
  const MATERIAL_VALOR = ${pegar('MATERIAL_VALOR')};
  const DINHEIRO_DIRETO = ${pegar('DINHEIRO_DIRETO')};
  const valorMaterial = ${pegar('valorMaterial')};
  const pesoApreensao = ${pegar('pesoApreensao')};
  const kgD = ${pegar('kgD')};
  const relevante = ${pegar('relevante')};
  const MORTE = ${pegar('MORTE')};
  const SO_PESSOA = ${pegar('SO_PESSOA')};
  const soPessoa = ${pegar('soPessoa')};
  const desdobramento = ${pegar('desdobramento')};
  return { valorMaterial, pesoApreensao, relevante, MORTE, soPessoa, desdobramento };
})()`);

const feed = JSON.parse(fs.readFileSync(arqFeed, 'utf8')).noticias;
// Mesmos campos de assets/core.js (preparar).
const itens = feed.filter((r) => String(r.d || '') >= desde).map((r) => ({
  raw: r, titulo: r.t, cats: r.c || [], q: r.q || null, vq: r.vq || 0, img: r.img || '', balanco: Boolean(r.bl), video: r.vd === 1,
}));
const BR = /\.br$|\.br\//;
const EXTERIOR = /Portugal|portugu[eê]s|espanhol|PJ\b|Pol[ií]cia Judici[aá]ria|GNR|PSP|Espanha|Guarda Civil|Pol[ií]cia Nacional|Europa|EUA|Estados Unidos|M[ée]xico|Col[ôo]mbia|Equador|Bol[ií]via|Paraguai|Argentina|Venezuela|Peru\b|Chile|FBI|DEA|Interpol/i;
const BRASIL = /Receita Federal|\bPRF\b|\bPF\b|Pol[ií]cia (?:Federal|Rodovi[áa]ria|Civil|Militar)|\bPM\b|\bDOF\b|BPFron|Gefron|Ponte da Amizade|Ponte Internacional|Foz do Igua[çc]u|Gua[íi]ra|Ponta Por[ãa]|Corumb[áa]|Santa Terezinha de Itaipu|Mundo Novo|Pacaraima|Brasil[ée]ia|Tabatinga|Uruguaiana|\bBR-\d+/;
const alertas = (n) => {
  const r = n.raw, a = [];
  const dom = String(r.u || '').replace(/^https?:\/\//, '').split('/')[0];
  if (/recordeuropa|\.pt$|\.es$/.test(dom) || /\/portugal\//.test(String(r.u || ''))) a.push(`FONTE ${dom}: estrangeira`);
  // Fronteira com aduana/órgão brasileiro (Receita na Ponte da Amizade, Guaíra...) é Brasil (dono, 08/12/2026).
  if (EXTERIOR.test(`${r.t} ${r.r || ''} ${r.f}`) && !BRASIL.test(`${r.t} ${r.r || ''}`)) a.push('cita exterior: conferir onde foi');
  if (!r.uf) a.push('sem estado');
  if (n.balanco) a.push('balanço');
  if (!n.img) a.push('sem foto');
  if (R.MORTE.test(n.titulo)) a.push('morte');
  if (R.desdobramento(n)) a.push('desdobramento');
  if (R.soPessoa(n)) a.push('só pessoa');
  return a;
};
const lista = itens.filter((n) => R.relevante(n) && !n.balanco).sort((a, b) => R.pesoApreensao(b) - R.pesoApreensao(a));
// Mesmo fato em fontes diferentes: mesmo peso e 3+ palavras longas em comum.
const palavras = (t) => new Set(t.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 4));
const escolhidas = [];
for (const n of lista) {
  const w = palavras(n.titulo);
  const rep = escolhidas.find((e) => Math.abs(R.pesoApreensao(e) - R.pesoApreensao(n)) <= 0.05 * R.pesoApreensao(n) && [...palavras(e.titulo)].filter((x) => w.has(x)).length >= 3);
  if (rep) { (rep.rep = rep.rep || []).push(n.raw.f); continue; }
  escolhidas.push(n);
  if (escolhidas.length >= Number(quantas)) break;
}
console.log(`${itens.length} notícias desde ${desde || 'o início'}; ${lista.length} relevantes pelas regras do site\n`);
escolhidas.forEach((n, k) => {
  const r = n.raw, p = R.pesoApreensao(n);
  const peso = p >= 1e6 ? `R$ ${(p / 1e6).toFixed(1)} mi` : `R$ ${Math.round(p / 1e3)} mil`;
  const a = alertas(n);
  console.log(`${String(k + 1).padStart(2)}. ${peso.padEnd(12)} ${r.uf || '--'} ${r.d.slice(5, 16)} ${n.video ? '[vídeo] ' : ''}${r.t}`);
  console.log(`    fonte: ${r.f} | ${JSON.stringify(r.q || {})}${r.vq ? ' vq=' + r.vq : ''}${n.rep ? ' | também: ' + n.rep.join(', ') : ''}`);
  if (a.length) console.log(`    ⚠ ${a.join(' · ')}`);
});
