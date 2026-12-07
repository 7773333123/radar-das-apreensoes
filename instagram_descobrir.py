#!/usr/bin/env python3
"""3ª leva de candidatos (dono, 07/12/2026: "fazer"): as contas citadas (@conta) nas legendas dos perfis já
selecionados e das contas oficiais/imprensa entram em instagram_candidatos.json, para a seleção conferir.
Uma consulta por perfil (API gratuita da Meta, business discovery, últimos 50 posts), parando em 80% do limite."""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone

import videos_instagram as vi
from instagram_selecao import CAND, CONTAS, USO_MAX

LIMITE = int(os.environ.get('IG_DESC_MAX') or 120)


def legendas(usuario, token):
    campos = f'business_discovery.username({usuario}){{media.limit(50){{caption}}}}'
    url = vi.API + vi.NOSSA_CONTA + '?' + urllib.parse.urlencode({'fields': campos})
    req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}'})
    with urllib.request.urlopen(req, timeout=25) as r:
        vi.anotar_uso(r.headers)
        return [m.get('caption') or '' for m in json.loads(r.read()).get('business_discovery', {}).get('media', {}).get('data', [])]


def main():
    token = os.environ.get('RADAR_META', '').strip()
    doc = json.loads(CAND.read_text(encoding='utf-8'))
    if doc.get('descoberta_em') or not token:
        return print('Descoberta já feita ou sem RADAR_META.')
    contas = json.loads(CONTAS.read_text(encoding='utf-8'))['contas']
    fila = [h for h, c in contas.items() if 'selecao' in c] + [h for h, c in contas.items() if 'selecao' not in c]
    feitos = set(doc.get('descoberta_lidos', []))
    citadas, uf_de = Counter(), {}
    citadas.update(doc.get('descoberta_citadas', {}))
    n = 0
    for h in fila:
        if h in feitos:
            continue
        if n >= LIMITE or (vi.USO['pct'] or 0) >= USO_MAX:
            break
        n += 1
        feitos.add(h)
        try:
            for leg in legendas(h, token):
                for m in re.findall(r'(?<![\w.@])@([A-Za-z0-9._]{3,30})', vi.sem_disfarce(leg)):
                    m = m.lower().rstrip('.')
                    if m != h:
                        citadas[m] += 1
                        uf_de.setdefault(m, contas[h].get('uf', ''))
        except urllib.error.HTTPError as erro:
            if any(f'"code":{k},' in erro.read().decode('utf-8', 'replace') for k in (4, 17, 32, 613)):
                break
        except Exception as erro:  # noqa: BLE001
            print('falha', h, str(erro)[:80])
    doc['descoberta_lidos'] = sorted(feitos)
    doc['descoberta_citadas'] = dict(citadas)
    falta = [h for h in fila if h not in feitos]
    print(f'Perfis lidos nesta rodada: {n}; faltam {len(falta)}; contas citadas: {len(citadas)}; uso Meta {vi.USO["pct"]}%')
    if not falta:
        novos = 0
        for m, k in citadas.most_common():
            if k >= 2 and m not in doc['candidatos'] and m not in contas:
                doc['candidatos'][m] = {'uf': uf_de.get(m, ''), 'origem': f'lote3 (citada {k}x nas legendas dos perfis, 07/12/2026)', 'nome': m}
                novos += 1
        doc['descoberta_em'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        doc.pop('aplicado_em', None)  # a seleção volta a rodar com os candidatos novos
        print('Candidatos novos (citados 2+ vezes):', novos)
    CAND.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
