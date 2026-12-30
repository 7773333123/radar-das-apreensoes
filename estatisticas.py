#!/usr/bin/env python3
"""Quantidades normalizadas e dados abertos do Radar (usado por gerar_feed_site.py).

Converte as fichas de fatos (resumo_fatos.py) em números comparáveis:
  drogas em kg (cocaína, maconha, crack, haxixe/skunk, outras), armas e
  munições em unidades, valores em reais. Tudo é calculado DEPOIS de agrupar
  duplicatas, para a mesma apreensão não ser somada duas vezes.

Os números são "apreensões noticiadas": dependem de a notícia citar a
quantidade e não equivalem a estatísticas oficiais.
"""
import csv
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from resumo_fatos import ORGAOS, VALOR as _VALOR_RS

ORGAOS_NOMES = [nome for nome, _ in ORGAOS]
MATERIAIS = {  # código -> (rótulo, unidade)
    'coc': ('Cocaína e pasta base', 'kg'),
    'mac': ('Maconha', 'kg'),
    'skh': ('Skunk e haxixe', 'kg'),
    'cra': ('Crack', 'kg'),
    'sin': ('Dry e ice (sintéticas)', 'kg'),
    'dro': ('Outras drogas', 'kg'),
    'arm': ('Armas de fogo', 'un'),
    'fuz': ('Fuzis', 'un'),
    'mun': ('Munições', 'un'),
    'val': ('Valores citados', 'R$'),
}
# Dry e ice antes da maconha ("maconha dry" é o dry), dono 09/12/2026: preço quase igual ao da cocaína.
_DROGA = [('coc', r'coca[ií]na|pasta[ -]base|cloridrato'), ('cra', r'\bcrack\b'), ('sin', r'\bdry\b|\bice\b|metanfetamina'),
          ('skh', r'sk[ua]nk|haxixe|supermaconha'), ('mac', r'maconha|cannabis|\berva\b'),
          ('dro', r'drogas?|entorpecentes?|subst[âa]ncias?|ecstasy|lsd|k9|folhas? de coca')]
_ARMA = r'^(?:armas?(?: de fogo)?|pistolas?|rev[óo]lver(?:es)?|espingardas?|carabinas?|metralhadoras?|fuzis|fuzil|submetralhadoras?)$'
# Teto por notícia: acima disso é balanço, estimativa ou erro de leitura, não uma apreensão.
LIMITES = {'kg': 8_000, 'un': 20_000, 'R$': 5e10}
TETO = {'arm': 300, 'fuz': 100, 'mun': 20_000}
# Só entram nas somas notícias de uma apreensão concreta...
APREENSAO = re.compile(r'apreend|apreens|flagra|intercept|encontr|localiz|descobr|retid|\bret[ée]m\b|\bret[êe]m\b|retiveram|retirad[oa]s? de circula|'
                       # "PMSC tira de circulação 70 kg de cocaína" e "PM retira 13 kg de drogas de circulação" (dono, 19/12/2026:
                       # ficavam sem quantidade e fora dos principais)
                       r'\b(?:re)?tira(?:m|ram|ou)?\b[^.]{0,60}?\bde circula|confisc|'
                       r'pres[oa]s? com|carregad[oa] com|escondid|recolh|incinera|'
                       # "PMPR e PF prendem motorista com 253 kg de maconha" (24/11/2026): quantidade com peso no título
                       r'\bcom (?:mais de |cerca de |quase |aproximadamente )?\d[\d.,]* ?(?:kg|quilos?|toneladas?|t)\b|'
                       # "PMPR e PF prendem casal com R$ 850 mil em dinheiro em Foz" (09/12/2026): ficava sem valor
                       r'\bcom R\$ ?[\d.,]+ ?(?:mil|milh[õo]es|milh[ãa]o|bilh[õo]es|bilh[ãa]o)? em (?:dinheiro|esp[ée]cie)', re.I)
# ...e não balanços, hipóteses, acusações ou fatos no exterior.
NAO_SOMAR = re.compile(r'\bbalan[çc]o\b|\btotal\b|\b(?:n?este|no último) ano\b|acumulad|\bem (?:19|20)\d\d\b|\bno ano\b|\bdesde\b|'
                       r'\bpoderia\b|refinaria|seria(?:m)? capaz|\bcapaz de\b|estimad|acusad|suspeit[oa] de traficar|'
                       r'procurad|\bBol[ií]via\b|\bParaguai\b|\bCol[ôo]mbia\b|\bPeru\b|\bEUA\b|\bEuropa\b|'
                       r'\bmundo\b|\bONU\b|\bInterpol\b|\bem \d+ (?:anos|meses)\b|\bsemestre\b|\bmês\b|(?<!fim de )\bsemana\b|'
                       r'^em (?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|'
                       r'homenagead|incinera|incinerad|incinera[çc][ãa]o|destrui[çc][ãa]o de drogas|destr[óo]i\b|queima de drogas|'
                       # Condenação/julgamento de caso antigo e fatos no exterior não são apreensão nova no Brasil.
                       r'condenad|sentenciad|julgad|\bpreso por \d+ anos|\bpena de\b|'
                       r'\bReino Unido\b|\bInglaterra\b|\bLondres\b|\bEspanha\b|\bPortugal\b|\bIt[áa]lia\b|\bHolanda\b|\bB[ée]lgica\b|'
                       r'\bFran[çc]a\b|\bAlemanha\b|\bEstados Unidos\b|\bM[ée]xico\b|\bEquador\b|\bVenezuela\b|\bArgentina\b|\bUruguai\b|\bChile\b|'
                       r'\bem (?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|'
                       r'Pol[íi]cia Nacional|\bSenad\b|\bFELCN\b|\bTail[âa]ndia\b|\bAustr[áa]lia\b|\b[ÁA]frica\b|\bbrit[âa]nic[oa]s? (?:é |foi )?pres|simulacro', re.I)


def _numero(texto):
    # "6.8 toneladas" (ponto como vírgula decimal) vs "1.500 kg" (milhar).
    if re.fullmatch(r'\d{1,3}\.\d{1,2}', texto):
        return float(texto)
    return float(texto.replace('.', '').replace(',', '.'))


def somavel(titulo):
    """A notícia descreve uma apreensão concreta (e não balanço/hipótese/exterior)?"""
    return bool(APREENSAO.search(titulo or '')) and not NAO_SOMAR.search(titulo or '')


def quantidades(fatos):
    """{'coc': kg, 'arm': n, ...} a partir de fatos['apreendido'] e fatos['valor']."""
    q = {}

    def somar(codigo, valor):
        unidade = MATERIAIS[codigo][1]
        if 0 < valor <= min(LIMITES[unidade], TETO.get(codigo, LIMITES[unidade])):
            q[codigo] = round(q.get(codigo, 0) + valor, 3)

    vistos = set()
    armas_esp, armas_gen = [], []
    for item in (fatos or {}).get('apreendido', []):
        m = re.match(r'^([\d.,]+)\s+(.+)$', item)
        if not m:
            # Arma citada sem número ("Fuzil e 230 munições são apreendidos" vira "um fuzil"), 09/12/2026: o fuzil não contava.
            u = re.match(r'^(?:um|uma)\s+(.+)$', item, re.I)
            if u and re.match(_ARMA, u.group(1).lower()) and ('1', u.group(1).lower()) not in vistos:
                vistos.add(('1', u.group(1).lower()))
                armas_esp.append(1)
                if u.group(1).lower().startswith('fuzi'):
                    somar('fuz', 1)
            continue
        # O mesmo item no singular e no plural ("167 kg de folha de coca" e "167 kg de folhas de coca", 07/12/2026)
        # era somado duas vezes.
        chave = (m.group(1), re.sub(r'(?<=\w)s\b', '', m.group(2).lower()))
        if chave in vistos:
            continue
        vistos.add(chave)
        valor, resto = _numero(m.group(1)), m.group(2).lower()
        partes = resto.split(' de ', 1)
        unidade, material = (partes[0], partes[1]) if len(partes) == 2 else ('', resto)
        if unidade in ('kg', 'quilo', 'quilos', 'toneladas', 'tonelada', 'gramas', 'grama', 'g'):
            kg = valor * (1000 if unidade.startswith('tonelada') else 0.001 if unidade.startswith('g') else 1)
            tipos = [c for c, padrao in _DROGA if c != 'dro' and re.search(padrao, material)]
            if 'sin' in tipos and set(tipos) <= {'sin', 'mac', 'skh'}:
                tipos = ['sin']  # "maconha dry", "skunk ice": é o dry/ice (09/12/2026)
                somar('sin', kg)
                continue
            if len(tipos) > 1:
                somar('dro', kg)  # "8 t de cocaína, haxixe e maconha": total misto, não é tudo cocaína
                continue
            for codigo, padrao in _DROGA:
                if re.search(padrao, material):
                    somar(codigo, kg)
                    break
        elif re.match(_ARMA, resto):
            # "7 pistolas" e "sete armas" são as mesmas (09/12/2026, Foz contava 14): o genérico "armas" com o mesmo
            # número de um item específico não soma de novo.
            (armas_gen if re.match(r'^armas?\b', resto) else armas_esp).append(valor)
            if resto.startswith('fuzi'):
                somar('fuz', valor)
        elif re.match(r'^muni[çc][õo]es|^cartuchos', resto):
            somar('mun', valor)
    # "três armas" no título e "um fuzil e duas pistolas" no resumo (dono, 19/12/2026: Goiânia contava 6 armas e não se
    # juntava à mesma apreensão do governo de GO): o total genérico e os específicos são as mesmas armas; vale o maior.
    if armas_gen or armas_esp:
        somar('arm', max(sum(armas_gen), sum(armas_esp)))
    # "8 t de drogas, sendo 7,6 t de maconha": o total genérico repete as específicas.
    especificas = sum(q.get(c, 0) for c in ('coc', 'mac', 'skh', 'cra', 'sin'))
    if q.get('dro') and especificas:
        resto = q['dro'] - especificas
        if resto <= 0.5 * q['dro']:
            del q['dro']
    valor = (fatos or {}).get('valor', '')
    m = re.match(r'R\$ ([\d.,]+)(?: (milhões|milhão|mil|bilhões|bilhão))?\b', valor)
    if m:
        mult = {'mil': 1e3, 'milhão': 1e6, 'milhões': 1e6, 'bilhão': 1e9, 'bilhões': 1e9}.get(m.group(2), 1)
        somar('val', _numero(m.group(1)) * mult)
    return q


_VALOR_NAO_MATERIAL = re.compile(r'(?i)R\$\s*[\d.,]+\s*(?:mil|milh\w+|bilh\w+)?\s+(?:em|de) (?:multas?|d[ée]bitos?|d[íi]vidas?|impostos?|tributos?|IPVA)\b')


def valor_do_titulo(titulo):
    """Maior valor em R$ escrito no título (0 se não houver)."""
    mult = {'mil': 1e3, 'milhão': 1e6, 'milhões': 1e6, 'mi': 1e6, 'bilhão': 1e9, 'bilhões': 1e9, 'bi': 1e9}
    vs = [_numero(m.group('v')) * mult.get((m.group('m') or '').lower(), 1) for m in _VALOR_RS.finditer(titulo or '')]
    return max(vs) if vs else 0


def enriquecer(item, fatos):
    """Acrescenta ao item do feed: q (quantidades), ag (órgãos), rd (rodovia).

    q só existe para apreensões concretas (somavel); "val" (valores em R$) mistura
    mercadorias, bens bloqueados e fraudes, então vai como vq, fora das somas.
    """
    if not fatos:
        return
    q = quantidades(fatos) if somavel(item.get('t')) else {}
    if 'val' in q:
        item['vq'] = q.pop('val')
    # Valor em R$ no TÍTULO manda (07/12/2026: "Operação em SC apreende pilhas de dinheiro e barcos de R$ 4,5 milhões"
    # contava R$ 1,3 bilhão, valor movimentado pelo grupo citado no texto, e passava à frente das apreensões reais).
    # "Mustang GT com R$ 142 mil em multas" (30/12/2026): multa, dívida ou imposto não é material apreendido.
    if item.get('vq') and _VALOR_NAO_MATERIAL.search(item.get('t') or ''):
        item.pop('vq')
    tv = valor_do_titulo(item.get('t'))
    if tv and item.get('vq') and item['vq'] > tv:
        item['vq'] = tv
    if q:
        item['q'] = q
    ag = [ORGAOS_NOMES.index(o) for o in fatos.get('orgaos', []) if o in ORGAOS_NOMES]
    if ag:
        item['ag'] = ag
    if fatos.get('rodovia'):
        item['rd'] = fatos['rodovia']


CAMPOS_CSV = ['id', 'data', 'titulo', 'fonte', 'uf', 'cidade', 'categorias', 'orgaos', 'rodovia',
              'cocaina_kg', 'maconha_kg', 'skunk_haxixe_kg', 'dry_ice_kg', 'crack_kg', 'outras_drogas_kg',
              'armas', 'fuzis', 'municoes', 'valor_rs', 'outras_fontes', 'link']
DICIONARIO = {
    'id': 'Identificador estável da notícia no acervo do Radar',
    'data': 'Data e hora de publicação (UTC), conferida na página original quando possível',
    'titulo': 'Título da notícia, sem o nome do veículo',
    'fonte': 'Veículo ou órgão que publicou a versão exibida',
    'uf': 'Estado identificado por evidência explícita (vazio quando incerto)',
    'cidade': 'Município do fato identificado no texto (vazio quando incerto)',
    'categorias': 'Tipos de apreensão separados por "|"',
    'orgaos': 'Órgãos citados (PF, PRF, PM, PC...) separados por "|"',
    'rodovia': 'Rodovia citada (BR-xxx ou estadual)',
    'cocaina_kg': 'Cocaína e pasta base apreendidas, em kg, quando a notícia informa',
    'maconha_kg': 'Maconha apreendida, em kg',
    'skunk_haxixe_kg': 'Skunk e haxixe, em kg',
    'dry_ice_kg': 'Dry e ice (drogas sintéticas, metanfetamina), em kg',
    'crack_kg': 'Crack, em kg',
    'outras_drogas_kg': 'Drogas não especificadas ou outras, em kg',
    'armas': 'Armas de fogo (inclui fuzis), em unidades',
    'fuzis': 'Fuzis, em unidades',
    'municoes': 'Munições, em unidades',
    'valor_rs': 'Maior valor em reais citado na notícia (mercadorias, bens ou dinheiro)',
    'outras_fontes': 'Outros veículos que publicaram a mesma matéria (duplicatas agrupadas)',
    'link': 'Endereço da reportagem original (ou do Google Notícias quando o original não foi resolvido)',
}


def exportar(itens, categorias, links, pasta):
    """Grava os dados abertos: CSV, JSON, dicionário e agregados mensais."""
    pasta.mkdir(exist_ok=True)
    linhas = []
    mensal = {}
    for x in sorted(itens, key=lambda y: y.get('d', '')):
        q = x.get('q', {})
        linhas.append({
            'id': x['i'], 'data': x.get('d', ''), 'titulo': x['t'], 'fonte': x.get('f', ''), 'uf': x.get('uf', ''), 'cidade': x.get('cid', ''),
            'categorias': '|'.join(categorias[c] for c in x.get('c', [])),
            'orgaos': '|'.join(ORGAOS_NOMES[a] for a in x.get('ag', [])), 'rodovia': x.get('rd', ''),
            'cocaina_kg': q.get('coc', ''), 'maconha_kg': q.get('mac', ''), 'skunk_haxixe_kg': q.get('skh', ''), 'dry_ice_kg': q.get('sin', ''),
            'crack_kg': q.get('cra', ''), 'outras_drogas_kg': q.get('dro', ''), 'armas': q.get('arm', ''),
            'fuzis': q.get('fuz', ''), 'municoes': q.get('mun', ''), 'valor_rs': x.get('vq', ''),
            'outras_fontes': '|'.join(o[0] for o in x.get('o', [])),
            'link': x.get('u') or links.get(x['i'], ''),
        })
        mes = x.get('d', '')[:7]
        if mes:
            chave = (mes, x.get('uf', ''))
            m = mensal.setdefault(chave, {'noticias': 0, **{k: 0 for k in MATERIAIS}})
            m['noticias'] += 1
            for k, v in q.items():
                m[k] += v
            m['val'] += x.get('vq', 0)
    with open(pasta / 'noticias.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS_CSV)
        w.writeheader()
        w.writerows(linhas)
    with open(pasta / 'mensal_por_uf.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['mes', 'uf', 'noticias'] + [f'{MATERIAIS[k][0]} ({MATERIAIS[k][1]})' for k in MATERIAIS])
        for (mes, uf), m in sorted(mensal.items()):
            w.writerow([mes, uf, m['noticias']] + [round(m[k], 3) for k in MATERIAIS])
    (pasta / 'dicionario.json').write_text(json.dumps({
        'atualizado_em': datetime.now(timezone.utc).isoformat(),
        'licenca': 'Dados do Radar das Apreensões sob CC BY 4.0 (cite a fonte). Títulos e links pertencem aos veículos.',
        'campos': DICIONARIO,
        'materiais': {k: {'rotulo': r, 'unidade': u} for k, (r, u) in MATERIAIS.items()},
        'aviso': 'Contagens de notícias e quantidades citadas em notícias; não são estatísticas oficiais.',
    }, ensure_ascii=False, indent=1), encoding='utf-8')
    return len(linhas)
