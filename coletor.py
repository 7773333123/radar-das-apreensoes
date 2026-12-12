"""Radar das Apreensões: coleta incremental e busca histórica opcional.

Uso:
  python coletor.py
  python coletor.py --historico --ano 2023
  python coletor.py --historico --ano 2024 --mes 6
"""
import argparse
import base64
import json
import html
import re
import unicodedata
from difflib import SequenceMatcher
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ARQUIVO = Path('noticias.json')
ANO_INICIAL = 2006  # acervo de 20 anos
BASE = 'https://news.google.com/rss/search?'
TEMAS = {
    'Drogas': 'apreensão drogas cocaína maconha tráfico',
    'Armas': 'apreensão armas munições polícia',
    'Contrabando': 'apreensão contrabando descaminho Receita Federal',
    'Lavagem de dinheiro': 'operação lavagem de dinheiro tráfico polícia',
}
# Buscas complementares para recuperar o acervo histórico sem alterar
# a rotina diária. Consultas curtas evitam que uma categoria monopolize o RSS.
TEMAS_HISTORICOS = {
    **TEMAS,
    'Veículos': 'apreensão veículos carros caminhões embarcações',
    'Dinheiro e valores': 'apreensão dinheiro espécie ouro joias',
    'Crimes ambientais': 'apreensão madeira animais silvestres pescado',
    'Medicamentos e produtos': 'apreensão medicamentos falsificados produtos irregulares',
    'Operações patrimoniais': 'bens apreendidos bloqueio patrimonial operação',
    'Outras apreensões': 'apreensão mercadorias equipamentos polícia',
}
FONTES = {
    'Polícia Federal': 'gov.br/pf',
    'Polícia Rodoviária Federal': 'gov.br/prf',
    'Receita Federal': 'gov.br/receitafederal',
}
ESTADOS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split()
# As consultas estaduais cobrem os 27 entes federativos, inclusive ocorrências
# publicadas por polícias civil, militar, penal, científica e guardas municipais.
TIPOS_ORGAOS = [
    'polícia civil', 'polícia militar', 'polícia penal',
    'polícia científica', 'guarda municipal', 'bombeiros',
    'secretaria segurança pública', 'Receita Federal',
]
TERMOS_APREENSAO = '(apreensão OR apreende OR apreendido OR contrabando OR tráfico)'
RETRO_EXTRA = [
    'apreende maconha polícia', 'apreende cocaína polícia', 'apreensão skunk haxixe', 'apreensão crack pedras',
    'apreende fuzil', 'apreensão armas munições', 'apreensão cigarros contrabandeados', 'apreensão agrotóxicos contrabando',
    'DOF apreende', 'Gefron apreende', 'BPFron apreende', 'PRF apreende BR', 'Receita Federal apreende mercadorias',
    'apreensão eletrônicos descaminho', 'apreensão medicamentos anabolizantes', 'apreensão dinheiro operação polícia',
    'apreensão embarcação droga', 'apreensão aeronave droga', 'apreensão madeira ilegal Ibama', 'apreensão ouro garimpo',
]
# Terceira passada (2006-2014, poucas notícias): cada estado x cada tipo de apreensão, mês a mês.
RETRO_TERCEIRA_TIPOS = ['apreende drogas', 'apreende arma', 'apreensão contrabando', 'polícia apreende', 'apreensão maconha cocaína']
FONTES_EXTRAS = Path('fontes.json')
META_FONTES = 10000
# Cadastro de domínios é distinto de consultas por execução.



def carregar_fontes_extras():
    """Lê até milhares de fontes cadastradas em fontes.json, sem inventar domínios.

    Formato: {"fontes": [{"nome": "...", "dominio": "exemplo.gov.br", "uf": "PR"}]}
    Domínios devem ser cadastrados e verificados antes de entrar na lista.
    """
    if not FONTES_EXTRAS.exists():
        return []
    dados = json.loads(FONTES_EXTRAS.read_text(encoding='utf-8'))
    itens = dados.get('fontes', []) if isinstance(dados, dict) else dados
    if not isinstance(itens, list):
        raise ValueError('fontes.json deve conter uma lista de fontes')
    saida = []
    vistos = set()
    for item in itens:
        if not isinstance(item, dict):
            continue
        dominio = str(item.get('dominio', '')).strip().lower()
        dominio = re.sub(r'^https?://', '', dominio).split('/')[0].split(':')[0]
        uf = str(item.get('uf', '')).strip().upper()
        if not re.fullmatch(r'[a-z0-9][a-z0-9.-]*\.[a-z]{2,}', dominio):
            continue
        if uf and uf not in ESTADOS:
            continue
        if dominio in vistos:
            continue
        vistos.add(dominio)
        saida.append({'dominio': dominio, 'uf': uf, 'nome': str(item.get('nome', dominio)), 'fronteira': str(item.get('fronteira') or '')})
    return saida


# UF é atribuída apenas por evidência explícita; não pela consulta que encontrou a notícia.
NOMES_ESTADOS = {
    'AC': 'Acre', 'AL': 'Alagoas', 'AP': 'Amapá', 'AM': 'Amazonas',
    'BA': 'Bahia', 'CE': 'Ceará', 'DF': 'Distrito Federal', 'ES': 'Espírito Santo',
    'GO': 'Goiás', 'MA': 'Maranhão', 'MT': 'Mato Grosso',
    'MS': 'Mato Grosso do Sul', 'MG': 'Minas Gerais', 'PA': 'Pará',
    'PB': 'Paraíba', 'PR': 'Paraná', 'PE': 'Pernambuco', 'PI': 'Piauí',
    'RJ': 'Rio de Janeiro', 'RN': 'Rio Grande do Norte',
    'RS': 'Rio Grande do Sul', 'RO': 'Rondônia', 'RR': 'Roraima',
    'SC': 'Santa Catarina', 'SP': 'São Paulo', 'SE': 'Sergipe',
    'TO': 'Tocantins',
}


from localizar_uf import inferir_uf as _inferir_uf_novo


def inferir_uf(noticia, fontes=None):
    # Substituída por localizar_uf.py: a versão antiga removia acentos e lia
    # a preposição "para" como o estado do Pará.
    atual = str(noticia.get('uf') or '').strip().upper()
    return atual if atual in ESTADOS else _inferir_uf_novo(noticia, fontes)


def _inferir_uf_antigo(noticia, fontes=None):
    """Identifica a UF somente quando há evidência geográfica inequívoca.

    Não usa a UF da consulta RSS: notícias nacionais podem surgir em buscas locais.
    """
    atual = str(noticia.get('uf') or '').strip().upper()
    if atual in ESTADOS:
        return atual
    titulo = texto_normalizado(noticia.get('titulo') or noticia.get('t') or '')
    fonte = texto_normalizado(noticia.get('fonte') or '')
    candidatos = set()
    # O nome por extenso no título é evidência mais forte que siglas isoladas.
    for uf, nome in NOMES_ESTADOS.items():
        nome_normal = texto_normalizado(nome)
        if re.search(r'(?<!\w)' + re.escape(nome_normal) + r'(?!\w)', titulo):
            candidatos.add(uf)
    # Padrão explícito de localidade: 'em Curitiba (PR)', 'Maringá/PR'.
    for match in re.finditer(r'(?<![a-zA-Z])(?:\(|/| - )([A-Z]{2})\)?(?![a-zA-Z])',
                             str(noticia.get('titulo') or '')):
        if match.group(1) in ESTADOS:
            candidatos.add(match.group(1))
    # Nome institucional estadual também identifica o estado de atuação.
    for uf, nome in NOMES_ESTADOS.items():
        if re.search(r'\b(?:policia civil|policia militar|policia cientifica|policia penal|'
                     r'policia rodoviaria estadual|secretaria de seguranca publica) (?:do|da|de) '
                     + re.escape(texto_normalizado(nome)) + r'\b', titulo + ' ' + fonte):
            candidatos.add(uf)
    # Fontes oficiais estaduais cadastradas: domínio de origem do RSS (source url).
    dominio_fonte = (noticia.get('dominio_fonte') or '').lower()
    if dominio_fonte:
        for item in (fontes or []):
            dominio = item['dominio'].lower()
            if item.get('uf') and (dominio_fonte == dominio or dominio_fonte.endswith('.' + dominio)):
                candidatos.add(item['uf'])
    return next(iter(candidatos)) if len(candidatos) == 1 else ''


def preencher_ufs(itens, fontes):
    alteradas = 0
    for noticia in itens:
        if not isinstance(noticia, dict):
            continue
        if str(noticia.get('uf') or '').upper() in ESTADOS:
            continue
        uf = inferir_uf(noticia, fontes)
        if uf:
            noticia['uf'] = uf
            alteradas += 1
    return alteradas


# Buscas fixas da fronteira em toda rodada (01/12/2026).
FRONTEIRA_PRIORIDADE = [
    '(apreensão OR apreende OR apreendido OR contrabando OR descaminho) ("Foz do Iguaçu" OR "Ponte da Amizade" OR "Santa Terezinha de Itaipu")',
    '(PRF OR "Receita Federal" OR "Polícia Federal") (apreende OR apreensão OR apreendidos) ("Foz do Iguaçu" OR "Guaíra" OR "Medianeira" OR "Cascavel")',
    '(PRF OR "Receita Federal" OR DOF OR "Polícia Federal") (apreende OR apreensão) ("Ponta Porã" OR "Dourados" OR "Corumbá" OR "Mundo Novo" OR "Naviraí")',
    '(cigarros OR eletrônicos OR celulares OR mercadorias OR pneus) (apreende OR apreensão OR apreendidos) (Paraguai OR fronteira OR "BR-277" OR "BR-163")',
    '(maconha OR cocaína OR "pasta base" OR skunk) (toneladas OR "kg") (Paraguai OR Bolívia OR fronteira) apreensão',
]

# Itens diferentes em toda rodada (dono, 05/12/2026: "canetas emagrecedoras, celulares, cigarros... eletrônicos etc,
# deixe sempre em sua coleta"): últimos 3 dias (dono, 05/12/2026), antes dos temas gerais.
ITENS_DIVERSOS = [
    '("canetas emagrecedoras" OR emagrecedores OR tirzepatida OR mounjaro OR ozempic OR semaglutida) (apreende OR apreensão OR apreendidas OR PRF OR Receita OR "fábrica clandestina" OR "laboratório clandestino" OR presos)',
    '(celulares OR iPhones OR smartphones) (apreende OR apreensão OR apreendidos OR retidos OR recupera)',
    '(cigarros OR "cigarros eletrônicos" OR vapes OR pods) (apreende OR apreensão OR apreendidos OR carga)',
    '(eletrônicos OR notebooks OR drones OR perfumes OR relógios) (apreende OR apreensão OR apreendidos OR contrabando)',
    '(pneus OR agrotóxicos OR whisky OR bebidas OR brinquedos OR "mercadorias") (apreende OR apreensão OR contrabando OR descaminho)',
    '(medicamentos OR anabolizantes OR "produtos falsificados" OR pirataria) (apreende OR apreensão OR apreendidos)',
    '(ouro OR joias OR "animais silvestres" OR "madeira ilegal") (apreende OR apreensão OR apreendidos)',
    # Jogos ilegais e lavagem (dono, 05/12/2026: influenciadora presa pelo DRACO/PB por jogos ilegais "e todas similares").
    '("jogo do tigrinho" OR "bets ilegais" OR "apostas ilegais" OR "jogos de azar" OR "jogos ilegais") (presa OR preso OR operação OR apreende OR bloqueio)',
    '(influenciadora OR influenciador OR influencers) (presa OR preso OR operação) ("lavagem de dinheiro" OR apostas OR rifas OR tigrinho)',
    '("caça-níqueis" OR "jogo do bicho" OR "cassino clandestino") (apreende OR apreensão OR apreendidas OR operação)',
]


def carregar_polos():
    arquivo = Path(__file__).resolve().parent / 'polos_fronteira.json'
    try:
        return json.loads(arquivo.read_text(encoding='utf-8')).get('polos', [])
    except (OSError, ValueError):
        return []


def termos_polo(polo):
    """("Ponta Porã" OR "Pedro Juan Caballero" OR ...) para a busca do Google Notícias."""
    return '(' + ' OR '.join(f'"{t}"' for t in polo.get('termos', [])[:9]) + ')'


def selecionar_rodizio(itens, limite, cursor):
    """Percorre a lista continuamente, sem pular blocos entre execuções."""
    if not itens or limite <= 0:
        return [], 0
    inicio = int(cursor) % len(itens)
    quantidade = min(limite, len(itens))
    selecionados = [itens[(inicio + i) % len(itens)] for i in range(quantidade)]
    proximo = (inicio + quantidade) % len(itens)
    return selecionados, proximo


def carregar_estado():
    """Recupera cursores sem modificar as notícias existentes."""
    if not ARQUIVO.exists():
        return {}
    dados = json.loads(ARQUIVO.read_text(encoding='utf-8'))
    return dados if isinstance(dados, dict) else {}


def ler_existentes():
    if not ARQUIVO.exists():
        return []
    try:
        dados = json.loads(ARQUIVO.read_text(encoding='utf-8'))
        if isinstance(dados, dict):
            return dados.get('noticias', []) if isinstance(dados.get('noticias'), list) else []
        return dados if isinstance(dados, list) else []
    except (ValueError, OSError) as exc:
        raise RuntimeError('Arquivo noticias.json existente inválido; não será sobrescrito') from exc


def data_iso(valor):
    try:
        return parsedate_to_datetime(valor).astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError, IndexError):
        return ''


def extrair_url_original_descricao(descricao, dominio_fonte):
    """Obtém URL original somente quando explicitamente presente no RSS."""
    dominio = (dominio_fonte or '').lower().removeprefix('www.')
    if not dominio:
        return ''
    for url in re.findall(r"href\s*=\s*['\"]([^'\"]+)['\"]", html.unescape(descricao or ''), re.I):
        url = html.unescape(url)
        try:
            p = urllib.parse.urlsplit(url)
            host = (p.hostname or '').lower().removeprefix('www.')
            if p.scheme in ('http', 'https') and (host == dominio or host.endswith('.' + dominio)):
                return url
        except ValueError:
            continue
    return ''


def extrair_url_codigo_google(url, dominio_fonte=''):
    """Decodifica apenas URLs explícitas presentes em identificadores antigos.

    Identificadores recentes podem não conter URL; não inventar destino.
    """
    try:
        codigo = urllib.parse.urlsplit(url).path.rstrip('/').split('/')[-1]
        bruto = base64.urlsafe_b64decode(codigo + '=' * (-len(codigo) % 4))
        dominio = (dominio_fonte or '').lower().removeprefix('www.')
        for encontrado in re.findall(rb"https?://[^\x00-\x20\x7f\"<>]+", bruto):
            candidato = encontrado.decode('utf-8', 'ignore')
            host = (urllib.parse.urlsplit(candidato).hostname or '').lower().removeprefix('www.')
            if host and host not in ('news.google.com', 'google.com') and (
                not dominio or host == dominio or host.endswith('.' + dominio)
            ):
                return candidato
    except (ValueError, UnicodeError, TypeError):
        pass
    return ''


def coletar(query, categoria=None):
    parametros = urllib.parse.urlencode({'q': query, 'hl': 'pt-BR', 'gl': 'BR', 'ceid': 'BR:pt-419'})
    requisicao = urllib.request.Request(BASE + parametros, headers={'User-Agent': 'Mozilla/5.0 RadarDasApreensoes/2.0'})
    with urllib.request.urlopen(requisicao, timeout=35) as resposta:
        raiz = ET.fromstring(resposta.read())
    saida = []
    for item in raiz.findall('./channel/item'):
        titulo = (item.findtext('title') or '').strip()
        url = (item.findtext('link') or '').strip()
        data = (item.findtext('pubDate') or '').strip()
        fonte_elemento = item.find('source')
        fonte = ((fonte_elemento.text if fonte_elemento is not None else None) or 'Google Notícias').strip()
        if not titulo or not url:
            continue
        noticia = {'titulo': titulo, 'url': url, 'data_publicacao': data, 'fonte': fonte}
        if fonte_elemento is not None and fonte_elemento.get('url'):
            noticia['dominio_fonte'] = urllib.parse.urlsplit(fonte_elemento.get('url')).hostname or ''
            noticia['pagina_fonte'] = fonte_elemento.get('url')
        if urllib.parse.urlsplit(url).hostname == 'news.google.com':
            noticia['url_google_noticias'] = url
            original = (extrair_url_original_descricao(item.findtext('description'), noticia.get('dominio_fonte'))
                        or extrair_url_codigo_google(url, noticia.get('dominio_fonte')))
            noticia['url_original_status'] = 'identificada_na_coleta' if original else 'aguardando_resolucao'
            if original:
                noticia['url_original'] = original
        else:
            noticia['url_original'] = url
            noticia['url_original_status'] = 'direta'
        if categoria:
            noticia['categoria'] = categoria
        # Só armazena imagens quando a própria fonte RSS informa um endereço.
        imagem = ''
        for filho in item:
            if filho.tag.rsplit('}', 1)[-1] in ('content', 'thumbnail'):
                candidato = filho.get('url', '')
                if candidato.startswith('https://') or candidato.startswith('http://'):
                    imagem = candidato
                    break
        if not imagem:
            # Algumas fontes fornecem imagem em enclosure ou HTML do RSS.
            enclosure = item.find('enclosure')
            if enclosure is not None and (enclosure.get('type') or '').startswith('image/'):
                imagem = enclosure.get('url', '')
        if not imagem:
            descricao = html.unescape(item.findtext('description') or '')
            match = re.search(r"<img\b[^>]*\bsrc\s*=\s*['\"](https?://[^'\"]+)", descricao, re.I)
            if match:
                imagem = html.unescape(match.group(1))
        if imagem and urllib.parse.urlsplit(imagem).scheme in ('http', 'https'):
            noticia['imagem_url'] = imagem
        iso = data_iso(data)
        if iso:
            noticia['data_iso'] = iso
        saida.append(noticia)
    return saida


def texto_normalizado(valor):
    valor = unicodedata.normalize('NFKD', str(valor or '').casefold())
    valor = ''.join(c for c in valor if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', ' ', valor).strip()


def titulo_base(n):
    titulo = str(n.get('titulo') or n.get('t') or '')
    fonte = str(n.get('fonte') or '')
    # O Google News costuma acrescentar o nome do veículo ao título.
    if fonte and titulo.casefold().endswith(' - ' + fonte.casefold()):
        titulo = titulo[:-(len(fonte) + 3)]
    return texto_normalizado(titulo)


def url_base(n):
    url = str(n.get('url') or '').strip()
    try:
        p = urllib.parse.urlsplit(url)
        dominio = (p.hostname or '').lower().removeprefix('www.')
        caminho = p.path.rstrip('/')
        # Evitar parâmetros de rastreamento na identidade da notícia.
        params = urllib.parse.parse_qsl(p.query, keep_blank_values=True)
        params = [(k, v) for k, v in params if not k.lower().startswith('utm_') and k.lower() not in {'fbclid','gclid','oc'}]
        return dominio + caminho + ('?' + urllib.parse.urlencode(sorted(params)) if params else '')
    except ValueError:
        return url


def dia_publicacao(n):
    data = str(n.get('data_iso') or '')
    if not data:
        data = data_iso(n.get('data_publicacao', ''))
    return data[:10]


def mesma_materia(a, b):
    if url_base(a) and url_base(a) == url_base(b):
        return True
    ta, tb = titulo_base(a), titulo_base(b)
    if not ta or not tb:
        return False
    da, db = dia_publicacao(a), dia_publicacao(b)
    # Não misturar ocorrências diferentes apenas porque têm manchetes parecidas.
    if da and db:
        try:
            if abs((datetime.fromisoformat(da) - datetime.fromisoformat(db)).days) > 2:
                return False
        except ValueError:
            pass
    if ta == tb:
        return True
    # Semelhança muito alta: retira republicações com pequenas variações.
    return len(ta) >= 55 and len(tb) >= 55 and SequenceMatcher(None, ta, tb).ratio() >= 0.96


def deduplicar(itens):
    # Primeiro por URL e manchete exata; depois compara apenas candidatos
    # com início de título semelhante, evitando comparação global quadrática.
    unicos = []
    urls = set()
    indices = {}
    descartadas = 0
    for n in itens:
        if not isinstance(n, dict):
            continue
        u = url_base(n)
        t = titulo_base(n)
        dia = dia_publicacao(n)
        if u and u in urls:
            # Preserva imagens e URLs originais descobertas em coletas posteriores.
            for anterior in unicos:
                if url_base(anterior) == u:
                    for campo in ('imagem_url', 'imagem', 'url_original', 'resumo', 'descricao'):
                        if not anterior.get(campo) and n.get(campo):
                            anterior[campo] = n[campo]
                    break
            descartadas += 1
            continue
        prefixo = ' '.join(t.split()[:4])
        candidatos = indices.get(prefixo, [])
        iguais = [i for i in candidatos if mesma_materia(n, unicos[i])]
        if iguais:
            anterior = unicos[iguais[0]]
            for campo in ('imagem_url', 'imagem', 'url_original', 'resumo', 'descricao'):
                if not anterior.get(campo) and n.get(campo):
                    anterior[campo] = n[campo]
            descartadas += 1
            continue
        unicos.append(n)
        if u:
            urls.add(u)
        indices.setdefault(prefixo, []).append(len(unicos)-1)
    return unicos, descartadas


def executar():
    parser = argparse.ArgumentParser()
    parser.add_argument('--historico', action='store_true', help='Busca mês a mês em um ano específico')
    parser.add_argument('--ano', type=int, help='Ano histórico de 2006 até o atual')
    parser.add_argument('--mes', type=int, choices=range(1, 13), metavar='1-12', help='Mês específico da busca histórica (opcional)')
    parser.add_argument('--retroativo', metavar='AAAA-MM',
                        help='Busca retroativa ampla de um mês: semana a semana, por tema, estado e polo de fronteira')
    parser.add_argument('--pular', type=int, default=0, help='Retroativo: consultas já feitas em execução anterior')
    parser.add_argument('--extra', action='store_true', help='Retroativo, segunda passada: termos específicos por semana')
    parser.add_argument('--terceira', action='store_true', help='Retroativo, terceira passada (anos com poucas notícias): estado x tipo, mês inteiro')
    parser.add_argument('--limite-fontes', type=int, default=24, help='Fontes extras consultadas por execução (padrão: 24)')
    parser.add_argument('--limite-estados', type=int, default=9, help='Estados consultados por execução (padrão: 9)')
    parser.add_argument('--limite-fronteira', type=int, default=5, help='Polos de fronteira consultados por execução (padrão: 5)')
    parser.add_argument('--limite-sites-fronteira', type=int, default=10,
                        help='Sites de fronteira (fontes.json com "fronteira") consultados por execução, em rodízio próprio')
    args = parser.parse_args()
    hoje = datetime.now(timezone.utc)
    ano_atual = hoje.year
    if args.limite_fontes < 0 or args.limite_estados < 0:
        parser.error('Os limites de consultas não podem ser negativos')
    if args.historico and (args.ano is None or not ANO_INICIAL <= args.ano <= ano_atual):
        parser.error(f'Informe --ano entre {ANO_INICIAL} e o ano atual')
    if args.mes is not None and not args.historico:
        parser.error('--mes exige --historico e --ano')
    if args.historico and args.ano == ano_atual and args.mes and args.mes > hoje.month:
        parser.error('Não é possível consultar mês futuro')
    estado_anterior = carregar_estado()
    existentes = ler_existentes()
    proximo_estado = estado_anterior.get('rodizio_estados_proximo', 0)
    proxima_fonte = estado_anterior.get('rodizio_fontes_proximo', 0)
    proximo_polo = estado_anterior.get('rodizio_fronteira_proximo', 0)
    proximo_site_fronteira = estado_anterior.get('rodizio_sites_fronteira_proximo', 0)
    polos = carregar_polos()
    registros, duplicadas_anteriores = deduplicar(existentes)
    extras = carregar_fontes_extras()
    print(f'Duplicatas já existentes descartadas: {duplicadas_anteriores}')
    consultas = []
    if args.retroativo:
        # Semana a semana (o Google devolve até ~100 por consulta): temas nacionais, cada
        # estado e cada polo de fronteira. Para quando o Google bloquear (ver abaixo).
        from datetime import date, timedelta
        a, m = map(int, args.retroativo.split('-'))
        dia = date(a, m, 1)
        fim_mes = date(a + (m == 12), 1 if m == 12 else m + 1, 1)
        janelas = []
        while dia < fim_mes:
            prox = min(dia + timedelta(days=7), fim_mes)
            janelas.append((dia.isoformat(), prox.isoformat()))
            dia = prox
        if args.terceira:
            # Mês inteiro por consulta: em 2006-2014 há poucas notícias por semana.
            inicio, seguinte = date(a, m, 1).isoformat(), fim_mes.isoformat()
            for uf in ESTADOS:
                for tipo in RETRO_TERCEIRA_TIPOS:
                    consultas.append((f'{tipo} "{NOMES_ESTADOS.get(uf, uf)}" after:{inicio} before:{seguinte}', None))
            for termos in RETRO_EXTRA:
                consultas.append((f'{termos} after:{inicio} before:{seguinte}', None))
            janelas = []
        for inicio, seguinte in janelas:
            if args.extra:
                # Segunda passada (mês abaixo da meta): o que a busca geral perde.
                for termos in RETRO_EXTRA:
                    consultas.append((f'{termos} after:{inicio} before:{seguinte}', None))
                continue
            for polo in polos:  # fronteira primeiro
                consultas.append((f'{TERMOS_APREENSAO} {termos_polo(polo)} after:{inicio} before:{seguinte}', None))
            for categoria, termos in TEMAS_HISTORICOS.items():
                consultas.append((f'{termos} after:{inicio} before:{seguinte}', categoria))
            for nome, dominio in FONTES.items():
                consultas.append((f'{TERMOS_APREENSAO} site:{dominio} after:{inicio} before:{seguinte}', None))
            for uf in ESTADOS:
                consultas.append((f'{TERMOS_APREENSAO} polícia "{NOMES_ESTADOS.get(uf, uf)}" after:{inicio} before:{seguinte}', None))
        pulo = max(0, min(args.pular, len(consultas)))
        consultas = consultas[pulo:]
        args.historico = True  # mesmo filtro de data e pausa da busca histórica
    elif args.historico:
        # Uma execução por ano, para não sobrecarregar a fonte.
        for mes in ([args.mes] if args.mes else range(1, 13)):
            if args.ano == ano_atual and mes > datetime.now(timezone.utc).month:
                break
            seguinte = f'{args.ano + 1}-01-01' if mes == 12 else f'{args.ano}-{mes + 1:02d}-01'
            inicio = f'{args.ano}-{mes:02d}-01'
            for categoria, termos in TEMAS_HISTORICOS.items():
                consultas.append((f'{termos} after:{inicio} before:{seguinte}', categoria))
            for nome, dominio in FONTES.items():
                consultas.append((f'{TERMOS_APREENSAO} site:{dominio} after:{inicio} before:{seguinte}', None))
        # Polos de fronteira: por semestre (a busca devolve até ~100 resultados por consulta).
        if not args.mes:
            for inicio, fim in ((f'{args.ano}-01-01', f'{args.ano}-07-01'), (f'{args.ano}-07-01', f'{args.ano + 1}-01-01')):
                if inicio > hoje.strftime('%Y-%m-%d'):
                    continue
                for polo in polos:
                    consultas.append((f'{TERMOS_APREENSAO} {termos_polo(polo)} after:{inicio} before:{fim}', None))
    else:
        # FRONTEIRA PRIMEIRO (dono, 01/12/2026: "a fronteira tem as melhores notícias"): buscas fixas das últimas 24 h
        # em toda rodada, antes de tudo, para Foz/Ponte da Amizade e os polos com mais apreensões.
        for termos in FRONTEIRA_PRIORIDADE:
            consultas.append((f'{termos} when:1d', None))
        for termos in ITENS_DIVERSOS:
            consultas.append((f'{termos} when:3d', None))
        for categoria, termos in TEMAS.items():
            consultas.append((termos + ' Brasil when:7d', categoria))
        for nome, dominio in FONTES.items():
            consultas.append((f'{TERMOS_APREENSAO} site:{dominio} when:7d', None))
        # Três blocos rotativos de nove estados cobrem os 27 estados/DF
        # ao longo de três execuções diárias, sem gerar centenas de buscas.
        estados_selecionados, proximo_estado = selecionar_rodizio(ESTADOS, args.limite_estados, proximo_estado)
        for uf in estados_selecionados:
            consultas.append((f'{TERMOS_APREENSAO} "{uf}" polícia when:7d', None))
        # Fronteiras e corredores do tráfico: onde ocorre a maior parte das apreensões.
        polos_selecionados, proximo_polo = selecionar_rodizio(polos, args.limite_fronteira, proximo_polo)
        for polo in polos_selecionados:
            consultas.append((f'{TERMOS_APREENSAO} {termos_polo(polo)} when:7d', None))
        # Sites das regiões de fronteira: muitas matérias, sempre atuais. Rodízio próprio e mais
        # frequente (124 sites / 10 por rodada = cada um a cada ~4 h), além do rodízio geral.
        de_fronteira = [f for f in extras if f.get('fronteira')]
        sites_fronteira, proximo_site_fronteira = selecionar_rodizio(de_fronteira, args.limite_sites_fronteira, proximo_site_fronteira)
        for fonte in sites_fronteira:
            consultas.append((f'{TERMOS_APREENSAO} site:{fonte["dominio"]} when:3d', None))
        fontes_selecionadas, proxima_fonte = selecionar_rodizio(extras, args.limite_fontes, proxima_fonte)
        for fonte in fontes_selecionadas:
            if fonte in sites_fronteira:
                continue
            consultas.append((f'{TERMOS_APREENSAO} site:{fonte["dominio"]} when:7d', None))
        print(f'Meta: {META_FONTES} fontes; extras cadastradas: {len(extras)}; consultadas nesta execução: {min(len(extras), args.limite_fontes)}')
    novos = 0
    erros = 0
    recebidas = []
    seguidas = 0
    completo = True
    for i, (consulta, categoria) in enumerate(consultas, 1):
        try:
            itens = coletar(consulta, categoria)
            if args.historico:
                # Algumas buscas do Google devolvem matérias fora da janela.
                limites = re.search(r'after:(\d{4}-\d{2}-\d{2}) before:(\d{4}-\d{2}-\d{2})', consulta)
                if limites:
                    itens = [n for n in itens if limites.group(1) <= (n.get('data_iso') or '')[:10] < limites.group(2)]
            recebidas.extend(itens)
            print(f'Consulta {i}/{len(consultas)}: {len(itens)} resultados, {novos} novos acumulados')
        except (OSError, ET.ParseError, ValueError) as exc:
            erros += 1
            seguidas += 1
            print(f'AVISO: consulta {i} falhou: {exc}')
            if args.retroativo and seguidas >= 5:
                # Google bloqueou este servidor: grava o que veio; o resto fica para a próxima.
                print(f'Google bloqueou após {i} consultas; {len(consultas) - i} ficam para a próxima execução.')
                consultas = consultas[:i]
                completo = False
                break
            time.sleep(30 if '429' in str(exc) or 'Too Many' in str(exc) else 4)  # recusa por excesso: espera mais
            continue
        seguidas = 0
        time.sleep(1.5 if args.historico else 1.0)
    if args.retroativo:
        # O workflow retroativo só passa ao mês anterior quando a busca do mês terminou.
        Path('retroativo_google.json').write_text(json.dumps({'mes': args.retroativo, 'completo': completo,
                                                               'feitas': pulo + len(consultas) - (0 if completo else 5),
                                                               'falhas': erros}), encoding='utf-8')
    if erros == len(consultas) and not args.retroativo:
        raise RuntimeError('Todas as consultas falharam; arquivo preservado')
    noticias, descartadas = deduplicar(registros + recebidas)
    novos = len(noticias) - len(registros)
    ufs_preenchidas = preencher_ufs(noticias, extras)
    print(f'UF identificada com segurança em {ufs_preenchidas} notícias sem UF.')
    print(f'Duplicatas detectadas nesta execução: {descartadas}')
    noticias.sort(key=lambda n: n.get('data_iso') or data_iso(n.get('data_publicacao', '')), reverse=True)
    resultado = {
        'atualizado_em': datetime.now(timezone.utc).isoformat(),
        'total': len(noticias), 'noticias': noticias,
        'rodizio_estados_proximo': proximo_estado,
        'rodizio_fontes_proximo': proxima_fonte,
        'rodizio_fronteira_proximo': proximo_polo,
        'rodizio_sites_fronteira_proximo': proximo_site_fronteira,
    }
    temporario = ARQUIVO.with_suffix('.json.tmp')
    temporario.write_text(json.dumps(resultado, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    temporario.replace(ARQUIVO)
    print(f'Rodízio: próximo estado {proximo_estado}; próxima fonte {proxima_fonte}.')
    print(f'Concluído: {novos} novas; {len(noticias)} no acervo; {erros} consultas falharam.')


if __name__ == '__main__':
    executar()
