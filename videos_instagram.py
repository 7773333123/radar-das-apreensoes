#!/usr/bin/env python3
"""Vídeos oficiais no Instagram (dono do site, 26/11/2026: "colete vídeos do Instagram").

Lê, pela API OFICIAL da Meta (Graph API, "business discovery"), os posts públicos das contas que os PRÓPRIOS
órgãos mantêm no Instagram (instagram_contas.json: PRF, PF, PMs, Polícias Civis e grupos táticos, conferidas
uma a uma) e guarda os vídeos de apreensão das últimas 72 h em videos_instagram.json. Nada é baixado: o site
mostra o vídeo na notícia do mesmo fato pelo player do próprio Instagram (gerar_feed_site.py).

Token: segredo RADAR_META do repositório (token do app "Radar Leitor", só leitura). Sem token, não faz nada.
Limite da Meta (~100 chamadas/hora para o app, medido em 26/11/2026): cada rodada lê só LOTE contas, em rodízio (instagram_cursor.json).

  RADAR_META=... python videos_instagram.py
"""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from classificar import exterior

RAIZ = Path(__file__).resolve().parent
CONTAS = RAIZ / 'instagram_contas.json'
SAIDA = RAIZ / 'videos_instagram.json'
CURSOR = RAIZ / 'instagram_cursor.json'
NOSSA_CONTA = '17841452435152748'  # Instagram do Radar (dono do app); a consulta parte dela
API = 'https://graph.facebook.com/v21.0/'
HORAS = 72
# ~4 rodadas/h x 15 = 60 consultas/h (o app tem ~100/h); instagram_agora.yml lê todas de uma vez (IG_LOTE).
LOTE = int(os.environ.get('IG_LOTE') or 15)
# Folga do limite gratuito (dono, 05/12/2026: +100 perfis jornalísticos "sem estourar orçamentos"): depois das LOTE
# contas, segue lendo até LOTE_MAX enquanto a própria Meta disser que o app usou menos de USO_MAX% do limite.
LOTE_MAX = int(os.environ.get('IG_LOTE_MAX') or 35)
USO_MAX = 50
# Filtro largo (dono, 04/12/2026: "sempre se manter atualizado de todas as fontes"; vídeos de celulares, ouro e
# presos ficavam de fora). Ligar à notícia e virar notícia têm as próprias travas (quantidade, balanço), então aqui
# só se descarta o que claramente não é ocorrência (campanha, capacitação, trânsito).
APREENSAO = re.compile(r'apreen|cocaína|cocaina|maconha|skunk|haxixe|crack|pasta base|ecstasy|droga|entorpecente|'
                       r'fuzil|fuzis|\barmas?\b|\barmad[oa]s?\b|pistola|revólver|revolver|espingarda|carabina|munição|munições|explosiv|'
                       r'contrabando|descaminho|cigarro|tráfico|trafico|flagrante|\bpres[oa]s?\b|prend|prisão|'
                       r'celulares|iphone|eletrônico|eletronico|mercadoria|ouro|dinheiro|em espécie|'
                       r'roubad|furtad|recuperad|retid|recolhid|escondid|fundo falso|ocult|carga|tonelada|\bkg\b|quilos|'
                       r'anabolizante|medicamento|agrotóxico|agrotoxico|madeira ilegal|garimpo|operação', re.I)


def consultar(usuario, token):
    campos = (f'business_discovery.username({usuario})'
              '{media.limit(12){media_type,media_product_type,timestamp,permalink,caption,thumbnail_url}}')
    url = API + NOSSA_CONTA + '?' + urllib.parse.urlencode({'fields': campos})
    req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}'})
    with urllib.request.urlopen(req, timeout=20) as r:
        anotar_uso(r.headers)
        return json.loads(r.read()).get('business_discovery', {}).get('media', {}).get('data', [])


USO = {'pct': None}  # uso do limite do app na Meta (cabeçalho X-App-Usage, 0-100%); None = desconhecido


def anotar_uso(headers):
    """Guarda o maior percentual do X-App-Usage (call_count, total_time, total_cputime) da última resposta."""
    try:
        u = json.loads(headers.get('X-App-Usage') or '{}')
        USO['pct'] = max(int(u.get(k, 0)) for k in ('call_count', 'total_time', 'total_cputime'))
    except (ValueError, TypeError):
        pass


def codigo(permalink):
    """'reel/ABC123' ou 'p/ABC123' do endereço público do post."""
    m = re.search(r'instagram\.com/(reel|p|tv)/([\w-]{5,40})', permalink or '')
    return f"{'reel' if m.group(1) == 'tv' else m.group(1)}/{m.group(2)}" if m else None


_LEET = str.maketrans({'0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't',
                       '\u041e': 'O', '\u043e': 'o', '\u0410': 'A', '\u0430': 'a', '\u0415': 'E', '\u0435': 'e'})


def sem_disfarce(texto):
    """Legenda com letras trocadas por números para driblar o filtro do Instagram (dono, 06/12/2026, @tudoemgoianiaa:
    "MAC0NH4", "CR1M3", "M0RR3", "FACC1ОNAD0" com O cirílico): devolve as palavras normais para o filtro e a ligação à
    notícia. Só mexe em palavra que mistura letras e números (2+ letras); "BR-153", "5,56" e "R$ 4" ficam como estão."""
    def troca(m):
        w = m.group(0)
        letras = sum(c.isascii() and c.isalpha() for c in w)
        if letras >= 2 and (any(c.isdigit() for c in w) or any('\u0400' <= c <= '\u04ff' for c in w)):
            n = w.translate(_LEET)
            return n.upper() if all(not c.isalpha() or c.isupper() for c in w) else n
        return w
    return re.sub(r'[^\W_]+', troca, texto or '')


def titulo(legenda):
    linha = next((x.strip() for x in (legenda or '').splitlines() if len(x.strip()) > 15), '')
    return re.sub(r'\s+', ' ', linha)[:200]


RELEASE = 'capas-ig'


def guardar_capas(novos, contas):
    """Capa dos vídeos de contas OFICIAIS (dono, 01/12/2026: vídeo oficial sem notícia vira notícia): a imagem do
    Instagram é temporária, então vai para o release "capas-ig" do GitHub (sem custo na Vercel) e o endereço fica em "img"."""
    repo = os.environ.get('GITHUB_REPOSITORY', '')
    if not repo or not os.environ.get('GH_TOKEN'):
        return
    import subprocess
    import tempfile
    pendentes = [v for v in novos.values() if v.get('capa') and not v.get('img')
                 and contas.get(v.get('conta'), {}).get('tipo') != 'imprensa']
    if not pendentes:
        return
    if subprocess.run(['gh', 'release', 'view', RELEASE, '-R', repo], capture_output=True).returncode:
        subprocess.run(['gh', 'release', 'create', RELEASE, '-R', repo, '--title', 'Capas dos vídeos do Instagram',
                        '--notes', 'Capas dos vídeos oficiais usadas nas notícias (videos_instagram.py).'], capture_output=True)
    pasta = Path(tempfile.mkdtemp())
    for v in pendentes[:40]:
        nome = v['ig'].replace('/', '-') + '.jpg'
        try:
            with urllib.request.urlopen(v['capa'], timeout=20) as r:
                (pasta / nome).write_bytes(r.read())
            ok = subprocess.run(['gh', 'release', 'upload', RELEASE, str(pasta / nome), '--clobber', '-R', repo],
                                capture_output=True).returncode == 0
        except Exception:  # noqa: BLE001 - capa expirada ou rede: tenta de novo na próxima rodada
            ok = False
        if ok:
            v['img'] = f'https://github.com/{repo}/releases/download/{RELEASE}/{nome}'


def main():
    token = os.environ.get('RADAR_META', '').strip()
    if not token:
        print('Sem RADAR_META: Instagram não lido.')
        return
    contas = json.loads(CONTAS.read_text(encoding='utf-8'))['contas']
    nomes = sorted(contas)
    try:
        pos = int(json.loads(CURSOR.read_text(encoding='utf-8')).get('pos', 0)) % len(nomes)
    except (OSError, ValueError):
        pos = 0
    lote = [nomes[(pos + k) % len(nomes)] for k in range(min(max(LOTE, LOTE_MAX), len(nomes)))]
    try:
        antigos = json.loads(SAIDA.read_text(encoding='utf-8')).get('videos', [])
    except (OSError, ValueError):
        antigos = []
    limite = (datetime.now(timezone.utc) - timedelta(hours=HORAS)).isoformat()[:19]
    novos, falhas, lidas = {}, [], 0
    for usuario in lote:
        if lidas >= LOTE and (USO['pct'] is None or USO['pct'] >= USO_MAX):
            break  # folga acabou (ou a Meta não informou o uso): o resto fica para a próxima rodada
        lidas += 1
        try:
            for m in consultar(usuario, token):
                quando = (m.get('timestamp') or '')[:19]
                cod = codigo(m.get('permalink'))
                if m.get('media_type') != 'VIDEO' or not cod or quando < limite:
                    continue
                if m.get('caption'):
                    m['caption'] = sem_disfarce(m['caption'])
                if not APREENSAO.search(m.get('caption') or ''):
                    continue
                # Perfil de imprensa (dono, 26/11/2026) posta de tudo (clima, futebol, exterior): só entra vídeo que fala
                # em apreensão de fato e não é do exterior (classificar.exterior, mesma regra do site).
                if contas[usuario].get('tipo') == 'imprensa':
                    leg = m.get('caption') or ''
                    if not re.search(r'\bapreen|\bapreendid', leg, re.I) or exterior(titulo(leg)):
                        continue
                novos[cod] = {'ig': cod, 't': titulo(m.get('caption')), 'd': quando, 'conta': usuario,
                              'orgao': contas[usuario]['orgao'],
                              'leg': (m.get('caption') or '')[:3000],
                              'capa': m.get('thumbnail_url', '')}  # capa do vídeo (endereço temporário da Meta)  # legenda inteira: base das matérias do Instagram
        except urllib.error.HTTPError as erro:
            corpo = erro.read().decode('utf-8', 'replace')
            if '"code":4,' in corpo or '"code":17,' in corpo or '"code":32,' in corpo:
                lidas -= 1  # limite da Meta: para e retoma desta conta na próxima rodada
                falhas.append(f'{usuario} (limite da Meta; retoma na próxima rodada)')
                break
            falhas.append(f'{usuario} ({corpo[:80]})')
        except Exception as erro:  # noqa: BLE001 - registra e segue (conta mudou de nome, rede...)
            falhas.append(f'{usuario} ({str(erro)[:60]})')
    for v in antigos:  # mantém os já vistos dentro da janela (cada conta é lida a cada ~1 h)
        if v.get('d', '') >= limite:
            if v['ig'] in novos and v.get('img'):
                novos[v['ig']]['img'] = v['img']  # capa já guardada
            novos.setdefault(v['ig'], v)
    guardar_capas(novos, contas)
    lista = sorted(novos.values(), key=lambda v: v['d'], reverse=True)
    SAIDA.write_text(json.dumps({'atualizado_em': datetime.now(timezone.utc).isoformat(timespec='seconds'),
                                 'videos': lista}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    CURSOR.write_text(json.dumps({'pos': (pos + lidas) % len(nomes)}) + '\n', encoding='utf-8')
    print(f'Instagram: {lidas} contas lidas, {len(lista)} vídeos de apreensão ({HORAS} h); falhas: {len(falhas)}; '
          f'uso do limite da Meta: {USO["pct"]}%')
    for f in falhas[:10]:
        print('  falha:', f)
    for v in lista[:10]:
        print(' ', v['d'], '@' + v['conta'], '|', v['t'][:90])


if __name__ == '__main__':
    main()
