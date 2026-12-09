"""Conferência automática antes do topo e auditoria diária (dono, 08/12/2026: "como você vai corrigir isso tudo e não
ter mais erros assim, lendo a matéria, buscando a cidade, a fonte, quantidades?").

1. `somas_ja_no_site(itens)`: notícia que SOMA apreensões já publicadas uma a uma ("670 kg em operações na fronteira" =
   571 kg + 100 kg da mesma semana em Foz) vira balanço (`bl`): fica no site, fora do topo e do ranking.
2. `alertas(item)`: as mesmas conferências que a pesquisa das melhores faz à mão (fato velho, estado do jornal diferente do
   lugar escrito na matéria, Justiça, exterior, balanço) — usadas pela auditoria diária.
3. `python conferencia.py <feed.json> [AAAA-MM-DD] [30]`: sorteia notícias do dia e lista os alertas (auditoria.yml).
   Todo erro achado vira caso de teste (testes/test_conferencia.py) e regra.
"""
import itertools
import json
import random
import re
import sys
from datetime import datetime, timedelta

from classificar import balanco, exterior, fato_antigo, judicial

# Título que anuncia soma de várias ações/apreensões.
_VARIAS = re.compile(r'\b(?:a[çc][õo]es|opera[çc][õo]es|apreens[õo]es|abordagens|ocorr[êe]ncias|fim de semana|'
                     r'durante a semana|nos [úu]ltimos dias)\b', re.I)
DROGAS = ('coc', 'mac', 'skh', 'cra', 'sin', 'dro', 'has')


def _quando(d):
    try:
        return datetime.fromisoformat(str(d)[:16])
    except ValueError:
        return None


def somas_ja_no_site(itens, dias=3, folga=0.05, minimo=50):
    """Marca `bl` na notícia cuja quantidade de droga é a soma (±5%) de 2 a 4 notícias do MESMO estado publicadas nos
    3 dias anteriores, quando o título fala de várias ações/apreensões. Devolve a lista das marcadas."""
    por_uf = {}
    for it in itens:
        if it.get('uf') and isinstance(it.get('q'), dict) and _quando(it.get('d')):
            por_uf.setdefault(it['uf'], []).append(it)
    marcadas = []
    for it in itens:
        q = it.get('q') if isinstance(it.get('q'), dict) else {}
        if it.get('bl') or not it.get('uf') or not _VARIAS.search(str(it.get('t') or '')):
            continue
        fim = _quando(it.get('d'))
        if not fim:
            continue
        for k in DROGAS:
            alvo = float(q.get(k) or 0)
            if alvo < minimo:
                continue
            partes = [float(o['q'][k]) for o in por_uf.get(it['uf'], [])
                      if o is not it and float(o['q'].get(k) or 0) > 0 and float(o['q'][k]) < alvo * (1 - folga)
                      and timedelta(0) <= fim - _quando(o['d']) <= timedelta(days=dias)][:25]
            achou = any(abs(sum(c) - alvo) <= alvo * folga
                        for n in (2, 3, 4) for c in itertools.combinations(partes, n))
            if achou:
                it['bl'] = 1
                marcadas.append(it)
                break
    return marcadas


def alertas(item, uf_no_texto=''):
    """Conferências da pesquisa das melhores, para a auditoria. `uf_no_texto`: estado escrito com a cidade na matéria."""
    t = str(item.get('t') or '')
    r = str(item.get('r') or '')
    saida = []
    if judicial(t):
        saida.append('Justiça')
    if exterior(t):
        saida.append('exterior')
    if not item.get('bl') and (balanco(t) or fato_antigo(r, item.get('d'))):
        saida.append('balanço/fato velho sem bl')
    if uf_no_texto and item.get('uf') and uf_no_texto != item['uf']:
        saida.append(f"estado {item['uf']} x matéria {uf_no_texto}")
    if not item.get('uf'):
        saida.append('sem estado')
    return saida


def auditar(feed, dia=None, quantas=30, semente=None):
    from localizar_uf import _cidade_com_estado
    noticias = feed['noticias'] if isinstance(feed, dict) else feed
    dia = dia or (datetime.utcnow() - timedelta(hours=27)).strftime('%Y-%m-%d')  # ontem, em Brasília
    do_dia = [n for n in noticias if str(n.get('d', ''))[:10] == dia]
    random.Random(semente or dia).shuffle(do_dia)
    # As 10 maiores do dia sempre entram (são as que vão ao topo); o resto por sorteio.
    maiores = sorted(do_dia, key=lambda n: -sum(float(v or 0) for v in (n.get('q') or {}).values()))[:10]
    amostra = maiores + [n for n in do_dia if n not in maiores][:max(0, quantas - len(maiores))]
    linhas = []
    for n in amostra:
        a = alertas(n, _cidade_com_estado(str(n.get('r') or '')[:600]))
        if a:
            linhas.append((n, a))
    return dia, len(do_dia), amostra, linhas


if __name__ == '__main__':
    feed = json.load(open(sys.argv[1], encoding='utf-8'))
    dia, total, amostra, linhas = auditar(feed, sys.argv[2] if len(sys.argv) > 2 else None,
                                          int(sys.argv[3]) if len(sys.argv) > 3 else 30)
    print(f'## Auditoria de {dia}: {len(amostra)} de {total} notícias conferidas, {len(linhas)} com alerta\n')
    for n, a in linhas:
        print(f"- {n.get('uf') or '--'} | {str(n.get('t'))[:110]} | {', '.join(a)} | {n.get('u', '')}")
    if not linhas:
        print('Nenhum alerta.')
