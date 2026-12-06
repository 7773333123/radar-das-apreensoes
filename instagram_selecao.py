#!/usr/bin/env python3
"""Seleção dos 100 melhores perfis jornalísticos do Instagram para vídeos policiais (dono, 05/12/2026: "selecione
através de algoritmos as 100 melhores fontes do Instagram jornalísticas de maiores acessos que coloquem matéria
policial com vídeos ... sem estourar orçamentos").

Algoritmo:
  1. Candidatos em instagram_candidatos.json (veículos de fontes.json + lista de TVs/portais de cada estado).
  2. Cada candidato é conferido UMA vez pela API oficial da Meta (business discovery, só leitura, grátis):
     seguidores e os últimos 30 posts.
  3. Nota = log10(seguidores) x vídeos de apreensão (legenda com "apreen", fato no Brasil, últimos 30 dias)
            + 0,5 x outros vídeos policiais (filtro largo do site).
     Mínimo para entrar (06/12/2026, o de 2 vídeos de apreensão aprovava só 1 em 10): 1 vídeo de apreensão ou 2 vídeos
     policiais, último post há até 14 dias e 5 mil seguidores. A nota é recalculada das contagens guardadas ao aplicar.
  4. Conferidos todos, os 100 de maior nota entram em instagram_contas.json como "imprensa" (crédito ao veículo).

Orçamento: só a API gratuita da Meta. Cada rodada para quando o próprio cabeçalho X-App-Usage passa de USO_MAX%
(a coleta expressa usa o mesmo limite) ou depois de POR_RODADA consultas; o resto fica para a rodada seguinte.

  RADAR_META=... python instagram_selecao.py
"""
import json
import math
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

import videos_instagram as vi
from classificar import exterior

RAIZ = Path(__file__).resolve().parent
CAND = RAIZ / 'instagram_candidatos.json'
CONTAS = RAIZ / 'instagram_contas.json'
TOTAL = 100
POR_RODADA = int(os.environ.get('IG_SEL_RODADA') or 40)
USO_MAX = 80  # a coleta para de usar a folga em 50%; a seleção usa a faixa 50-80% e nunca passa de 80%
MIN_APREENSAO, MIN_POLICIAIS, MIN_SEGUIDORES, DIAS_ATIVA, DIAS_POSTS = 1, 2, 5000, 14, 30


def consultar(usuario, token):
    campos = (f'business_discovery.username({usuario}){{name,followers_count,'
              'media.limit(30){media_type,timestamp,caption}}')
    url = vi.API + vi.NOSSA_CONTA + '?' + urllib.parse.urlencode({'fields': campos})
    req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}'})
    with urllib.request.urlopen(req, timeout=25) as r:
        vi.anotar_uso(r.headers)
        return json.loads(r.read()).get('business_discovery', {})


def avaliar(bd, agora):
    posts = bd.get('media', {}).get('data', [])
    limite = (agora - timedelta(days=DIAS_POSTS)).isoformat()[:19]
    apre = pol = 0
    for m in posts:
        if m.get('media_type') != 'VIDEO' or (m.get('timestamp') or '')[:19] < limite:
            continue
        leg = m.get('caption') or ''
        if re.search(r'\bapreen', leg, re.I) and not exterior(vi.titulo(leg)):
            apre += 1
        elif vi.APREENSAO.search(leg):
            pol += 1
    seg = int(bd.get('followers_count') or 0)
    ultimo = max((m.get('timestamp') or '')[:19] for m in posts) if posts else ''
    ativa = ultimo >= (agora - timedelta(days=DIAS_ATIVA)).isoformat()[:19]
    aval = {'nome': (bd.get('name') or '')[:80], 'seguidores': seg, 'videos_apreensao': apre, 'videos_policiais': pol,
            'ultimo_post': ultimo[:10], 'ativa': ativa}
    aval['nota'] = nota(aval)
    return aval


def nota(a):
    if 'erro' in a or 'seguidores' not in a:
        return 0
    ativa = a.get('ativa', a.get('nota', 0) > 0)
    seg, apre, pol = a['seguidores'], a['videos_apreensao'], a['videos_policiais']
    ok = ativa and seg >= MIN_SEGUIDORES and (apre >= MIN_APREENSAO or pol >= MIN_POLICIAIS)
    return round(math.log10(seg + 10) * (apre + 0.5 * pol), 2) if ok else 0


def aplicar(cand, contas_doc):
    contas = contas_doc['contas']
    for c in cand.values():
        if c.get('aval') and 'erro' not in c['aval']:
            a = c['aval']
            a.setdefault('ativa', a.get('ultimo_post', '') >= (datetime.now(timezone.utc) - timedelta(days=DIAS_ATIVA + 2)).date().isoformat())
            a['nota'] = nota(a)
    bons = sorted(((h, c) for h, c in cand.items() if (c.get('aval') or {}).get('nota', 0) > 0 and h not in contas),
                  key=lambda hc: -hc[1]['aval']['nota'])
    # 2ª leva (06/12/2026): só completa as vagas que faltam para os 100 já escolhidos
    vagas = TOTAL - sum(1 for v in contas.values() if 'selecao' in v)
    bons = bons[:max(vagas, 0)]
    for h, c in bons:
        nome = c['aval']['nome'] or c.get('nome') or h
        contas[h] = {'orgao': nome, 'nome': nome, 'uf': c.get('uf', ''), 'tipo': 'imprensa',
                     'selecao': f"nota {c['aval']['nota']} ({c['aval']['seguidores']} seguidores, "
                                f"{c['aval']['videos_apreensao']} vídeos de apreensão em {DIAS_POSTS} dias)"}
    return bons


def main():
    token = os.environ.get('RADAR_META', '').strip()
    doc = json.loads(CAND.read_text(encoding='utf-8'))
    cand = doc['candidatos']
    if doc.get('aplicado_em'):
        print('Seleção já aplicada em', doc['aplicado_em'])
        return
    if not token:
        print('Sem RADAR_META.')
        return
    agora = datetime.now(timezone.utc)
    feitas = 0
    for h, c in cand.items():
        if 'aval' in c:
            continue
        if feitas >= POR_RODADA or (vi.USO['pct'] or 0) >= USO_MAX:
            break
        feitas += 1
        try:
            c['aval'] = avaliar(consultar(h, token), agora)
        except urllib.error.HTTPError as erro:
            corpo = erro.read().decode('utf-8', 'replace')
            if any(f'"code":{k},' in corpo for k in (4, 17, 32, 613)):
                print('Limite da Meta: continua na próxima rodada.')
                break
            c['aval'] = {'nota': 0, 'erro': corpo[:120]}  # perfil inexistente ou não comercial: não entra
        except Exception as erro:  # noqa: BLE001 - rede: tenta de novo na próxima rodada
            print('falha', h, str(erro)[:80])
    falta = sum(1 for c in cand.values() if 'aval' not in c)
    print(f'Conferidos nesta rodada: {feitas}; faltam {falta}; uso do limite da Meta: {vi.USO["pct"]}%')
    if not falta:
        contas_doc = json.loads(CONTAS.read_text(encoding='utf-8'))
        bons = aplicar(cand, contas_doc)
        CONTAS.write_text(json.dumps(contas_doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        doc['aplicado_em'] = agora.isoformat(timespec='seconds')
        print(f'{len(bons)} perfis jornalísticos incluídos:')
        for h, c in bons:
            print(f"  @{h} ({c.get('uf') or 'BR'}) nota {c['aval']['nota']} | {c['aval']['seguidores']} seguidores")
    CAND.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
