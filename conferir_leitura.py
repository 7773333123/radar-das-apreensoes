"""Conferência final da leitura (dono, 09/12/2026: "na leitura das matérias não pode acontecer esses erros").

Antes de publicar, a ficha lida da página (cidade, presos, esconderijo) é confrontada com o TÍTULO e o LIDE da
matéria, que mandam. Sem custo: só regras sobre o texto já guardado.

Caso real: "Operação policial apreende cerca de 300 kg de maconha e munições em Santa Inês" (Imirante, seção
/sao-luis/ do site) saiu como São Luís, "houve prisão" (o texto diz "Ninguém foi preso") e "fundo falso do
veículo" (era numa residência).

Rodar os casos: python conferir_leitura.py
"""
import json
import re
from functools import lru_cache
from pathlib import Path

PASTA = Path(__file__).resolve().parent

# "Ninguém foi preso", "não houve prisão", "suspeito fugiu", "nenhum suspeito foi localizado".
SEM_PRESOS = re.compile(
    r'ningu[ée]m (?:foi|acabou|chegou a ser) (?:pres[oa]|detid[oa]|localizad[oa])|ningu[ée]m (?:foi )?pres[oa]|'
    r'n[ãa]o houve (?:pris[ãa]o|pris[õo]es|detidos)|sem (?:pris[õo]es|presos|detidos)\b|'
    r'nenhum[a]? (?:pessoa|suspeit[oa]|envolvid[oa]|autor)s? (?:foi|foram) (?:pres|detid|localizad)', re.I)
# Fuga: só vale como "ninguém preso" quando o lide não cita prisão nenhuma ("quatro presos" + "outros fugiram").
FUGA = re.compile(r'(?:suspeitos?|autores?|criminosos?|motorista|condutor|ocupantes?)\s+(?:conseguiu|conseguiram|fugiu|'
                  r'fugiram|escapou|escaparam)', re.I)
PRISAO = re.compile(r'\b(?:pres[oa]s?|prend\w*|pris[ãa]o|pris[õo]es|detid[oa]s?|captur\w*|flagrante|apreendid[oa] '
                    r'(?:um|uma|o|a) (?:adolescente|menor)|adolescentes? (?:foi|foram) apreendid)', re.I)
COM_PRESOS = re.compile(r'\b(?:é|são|foi|foram|acaba|acabam|acabou|acabaram)\s+(?:pres|detid|capturad)[oa]s?\b|'
                        r'\bpris[ãa]o em flagrante\b|\bprende(?:m|u|ram)?\b|\bpres[oa]s? em flagrante', re.I)
# Lugar sem veículo: o fundo falso estava num imóvel.
IMOVEL = re.compile(r'\b(?:resid[êe]ncia|casa|im[óo]vel|apartamento|ch[áa]cara|s[íi]tio|fazenda|galp[ãa]o|dep[óo]sito|'
                    r'barrac[ãa]o|cozinha|quarto|loja|estabelecimento)\b', re.I)
VEICULO = re.compile(r'\b(?:ve[íi]culo|carro|caminh[ãa]o|carreta|caminhonete|[ôo]nibus|moto(?:cicleta)?|van|'
                     r'automóvel|automovel|embarca[çc][ãa]o|barco|aeronave|avi[ãa]o|porta-malas|tanque)\b', re.I)
# "SANTA INÊS - Uma operação..." / "Santa Inês (MA) –" / "SANTA INÊS, MA –": a cidade do fato na abertura do texto.
DATELINE = re.compile(r'^\s*([A-ZÀ-Ý][A-Za-zÀ-ÿ\'’. ]{2,40}?)\s*(?:\(\s*[A-Z]{2}\s*\)|,\s*[A-Z]{2})?\s*[–—-]\s+\S')
# "em Santa Inês", "no município de Santa Inês", "na cidade de ...": o lugar do fato no título.
LOCAL = r'(?:\bem|\bno munic[íi]pio de|\bna cidade de|\bno interior de|\bperto de|\bnas proximidades de)\s+'


NAO_LOCAL = re.compile(r"(?:furtad|roubad|levad|desaparecid|encaminhad|conduzid|transferid|natural|residente|morador|"
                       r"homic[íi]dio|assassinat|crime|chefe d[oe] tr[áa]fico|tr[áa]fico|socioeducativo|julgad|condenad|"
                       r"delegacia|presídio|pres[íi]dio|cadeia|hospital|velad|sepultad|nascid)\w*\s*(?:[\wÀ-ÿ]+\s+){0,2}$", re.I)


@lru_cache(maxsize=1)
def _municipios():
    return json.loads((PASTA / 'municipios.json').read_text(encoding='utf-8'))


def _normal(t):
    import unicodedata
    return ''.join(c for c in unicodedata.normalize('NFD', t or '') if unicodedata.category(c) != 'Mn').lower().strip()


@lru_cache(maxsize=64)
def _por_nome(uf):
    return {_normal(c): c for c in _municipios().get(uf, [])}


def cidade_do_titulo(titulo, uf):
    """Município da UF escrito no título depois de "em/no município de/na cidade de" (também os nomes que são
    palavra comum, como Santa Inês, Toledo, Bonito: no título, com "em" e na UF da notícia, são a cidade)."""
    nomes = _por_nome(uf)
    if not nomes:
        return ''
    titulo = re.sub(r"\b([Dd])[’´`]", r"\1'", titulo or '')
    for m in re.finditer(LOCAL + r"([A-ZÀ-Ý][\wÀ-ÿ'-]*(?:\s+(?:d[aeo]s?\s+|de\s+|e\s+|do\s+|d')?[A-ZÀ-Ý][\wÀ-ÿ'-]*){0,4})", titulo):
        if NAO_LOCAL.search(titulo[max(0, m.start() - 30):m.start()]):
            continue  # "furtada em Toledo", "à delegacia em Aguiar", "homicídio em Bonito": não é onde foi a apreensão
        palavras = m.group(1).split()
        for k in range(len(palavras), 0, -1):  # o nome mais longo primeiro ("Santa Inês" antes de "Santa")
            achado = nomes.get(_normal(' '.join(palavras[:k])))
            if not achado:
                continue
            if k < len(palavras):
                break  # "Barra de Pojuca" não é Barra: o nome continua
            if _normal(achado) in ESTADOS:
                break  # "em Goiás", "em São Paulo": o estado, não a cidade homônima
            return achado
    return ''


ESTADOS = {_normal(x) for x in ('Acre', 'Alagoas', 'Amapá', 'Amazonas', 'Bahia', 'Ceará', 'Distrito Federal',
                                 'Espírito Santo', 'Goiás', 'Maranhão', 'Mato Grosso', 'Mato Grosso do Sul', 'Minas Gerais',
                                 'Pará', 'Paraíba', 'Paraná', 'Pernambuco', 'Piauí', 'Rio de Janeiro', 'Rio Grande do Norte',
                                 'Rio Grande do Sul', 'Rondônia', 'Roraima', 'Santa Catarina', 'São Paulo', 'Sergipe',
                                 'Tocantins')}


def cidade_da_abertura(trecho, uf):
    """Município da UF na abertura (dateline) do texto da matéria."""
    m = DATELINE.match(trecho or '')
    if not m:
        return ''
    return _por_nome(uf).get(_normal(m.group(1).strip(' .')), '')


def conferir(titulo, resumo, trecho, fatos, uf):
    """Corrige a ficha de fatos pelo título e pelo lide. Devolve (fatos, cidade do título, cidade da abertura do texto).
    A do título manda; a da abertura ("SANTA INÊS - ...") só vale quando nada mais diz a cidade (agências abrem com
    a cidade da redação: "SÃO PAULO - ...")."""
    fatos = dict(fatos or {})
    cid_titulo = cidade_do_titulo(titulo, uf)
    cid_abertura = cidade_da_abertura(trecho, uf) or cidade_da_abertura(resumo, uf)
    cidade = cid_titulo or cid_abertura
    if cidade:
        fatos['cidades'] = [f'{cidade} ({uf})']
    lide = ' '.join(x for x in (titulo, resumo, (trecho or '')[:1500]) if x)
    # Presos: "ninguém foi preso" no título/resumo/lide anula a prisão lida em outro lugar da página,
    # salvo se o próprio título disser que alguém foi preso.
    sem = SEM_PRESOS.search(lide) or (FUGA.search(lide) and not PRISAO.search(FUGA.sub(' ', lide)))
    if sem and not COM_PRESOS.search(titulo or '') and not fatos.get('presos'):
        for k in ('presos', 'presos_iniciais', 'idades'):
            fatos.pop(k, None)
        fatos['presos_texto'] = 'ninguém foi preso'
    # Esconderijo: fundo falso/compartimento num imóvel (sem veículo no lide) não é "do veículo".
    esc = fatos.get('esconderijo') or []
    if esc and IMOVEL.search(lide) and not VEICULO.search(lide):
        fatos['esconderijo'] = [e.replace('em um fundo falso', 'em um fundo falso dentro do imóvel')
                                .replace('em um compartimento oculto', 'em um compartimento oculto dentro do imóvel')
                                for e in esc]
    return fatos, cid_titulo, cid_abertura


CASOS = [
    # (título, resumo, trecho, fatos lidos, uf) -> (cidade, presos_texto, esconderijo)
    (('Operação policial apreende cerca de 300 kg de maconha e munições em Santa Inês',
      'Droga estava escondida em uma residência no bairro Mutirão, onde também foram encontrados uma pistola, '
      'carregadores e aproximadamente mil munições. Ninguém foi preso.',
      'SANTA INÊS - Uma operação conjunta das Polícias Civis do Maranhão e do Ceará resultou na apreensão de '
      'aproximadamente 300 quilos de maconha na noite desta terça-feira (8), em uma residência localizada no bairro '
      'Mutirão, no município de Santa Inês, no Maranhão. A droga estava armazenada em um compartimento com fundo falso, '
      'localizado em uma estrutura que aparentava ser uma cozinha. Ninguém foi preso durante a ação.',
      {'cidades': ['São Luís (MA)'], 'presos_texto': 'houve prisão', 'esconderijo': ['em um fundo falso']}, 'MA'),
     ('Santa Inês', 'ninguém foi preso', ['em um fundo falso dentro do imóvel'])),
    (('PRF prende motorista com 2 toneladas de maconha em Toledo', '', 'TOLEDO - A PRF ...',
      {'cidades': ['Cascavel (PR)'], 'presos': 1, 'esconderijo': ['em um fundo falso']}, 'PR'),
     ('Toledo', None, ['em um fundo falso'])),
    (('Polícia apreende 50 kg de cocaína no interior do estado', '',
      'Ponta Porã (MS) – Policiais do DOF apreenderam a droga em uma carreta. O motorista fugiu.',
      {'presos_texto': 'houve prisão', 'esconderijo': ['em um fundo falso']}, 'MS'),
     ('Ponta Porã', 'ninguém foi preso', ['em um fundo falso'])),
    (('Motorista é preso com 300 kg de maconha em São Luís', '', 'O suspeito fugiu, mas foi capturado minutos depois.',
      {'presos': 1}, 'MA'),
     ('São Luís', None, [])),
    # O lugar do crime, da delegacia ou do furto não é o lugar da apreensão; nome de estado não é cidade.
    (('Chefe do tráfico em Vitória é preso em Vila Velha durante operação', '', '', {'presos': 1}, 'ES'),
     ('Vila Velha', None, [])),
    (('Adolescente suspeito de homicídio em Bonito é apreendido em Aquidauana', '', '', {'presos': 1}, 'MS'),
     ('Aquidauana', None, [])),
    (('PRF apreende 3 toneladas de maconha e recupera caminhonete furtada em Toledo (PR)', '', '', {}, 'PR'),
     ('', None, [])),
    (('PM recupera motos roubadas e conduz três suspeitos à delegacia em Aguiar', '', '', {}, 'PB'),
     ('', None, [])),
    (("Polícia apreende 20 kg de maconha em Aparecida d’Oeste", '', '', {}, 'SP'),
     ("Aparecida d'Oeste", None, [])),
    (('PRF apreende 500 kg de maconha em Goiás', '', '', {}, 'GO'),
     ('', None, [])),
]


def main():
    erros = 0
    for (t, r, tr, f, uf), (cid, pt, esc) in CASOS:
        novo, c1, c2 = conferir(t, r, tr, f, uf)
        c = c1 or c2
        obtido = (c, novo.get('presos_texto'), novo.get('esconderijo', []))
        if obtido != (cid, pt, esc):
            erros += 1
            print('FALHOU:', t, obtido)
    print(f'{len(CASOS) - erros}/{len(CASOS)} casos corretos')
    raise SystemExit(1 if erros else 0)


if __name__ == '__main__':
    main()
