"""Cache em disco das funções puras mais lentas da geração do site (01/12/2026).

A coleta expressa regenera o site a cada rodada com as ~80 mil notícias da parte quente; quase todas
são iguais às da rodada anterior, mas os números (resumo_fatos.extrair) e os municípios/estados
(localizar_uf) eram recalculados do zero: ~12 min por rodada, e a rodada que devia durar 8 min durava
16-17. Com este cache só a notícia nova ou alterada é calculada.

- O resultado fica num arquivo fora do repositório (RADAR_CACHE, padrão /tmp/radar_cache), que dura
  enquanto dura a execução do GitHub Actions (as rodadas seguintes aproveitam) e nunca é gravado no Git.
- A chave inclui a "versão do código" (soma de todos os .py e de municipios.json): qualquer mudança de
  regra apaga o cache sozinha, então o resultado é sempre o mesmo de calcular na hora.
- Quem recebe o resultado recebe uma cópia (pode alterar à vontade).
- Só as entradas usadas na execução são regravadas: o arquivo não cresce sem limite.
"""
import atexit
import copy
import functools
import hashlib
import os
import pickle
from pathlib import Path

PASTA = Path(__file__).resolve().parent
DIR = Path(os.environ.get('RADAR_CACHE') or '/tmp/radar_cache')
DESLIGADO = os.environ.get('RADAR_CACHE') == '0'


@functools.lru_cache(maxsize=1)
def versao():
    h = hashlib.sha1()
    for p in sorted(PASTA.glob('*.py')) + [PASTA / 'municipios.json']:
        try:
            h.update(p.name.encode())
            h.update(p.read_bytes())
        except OSError:
            pass
    return h.hexdigest()[:16]


_tabelas = {}  # nome -> [carregado(dict), usado(dict)]


def _tabela(nome):
    t = _tabelas.get(nome)
    if t is None:
        carregado = {}
        try:
            with open(DIR / f'{nome}-{versao()}.pkl', 'rb') as f:
                carregado = pickle.load(f)
        except Exception:
            carregado = {}
        t = _tabelas[nome] = [carregado, {}]
    return t


def _gravar():
    if DESLIGADO:
        return
    for nome, (carregado, usado) in _tabelas.items():
        if not usado:
            continue
        try:
            DIR.mkdir(parents=True, exist_ok=True)
            for velho in DIR.glob(f'{nome}-*.pkl'):  # versões antigas do código
                if velho.name != f'{nome}-{versao()}.pkl':
                    velho.unlink(missing_ok=True)
            tmp = DIR / f'{nome}-{versao()}.tmp{os.getpid()}'
            with open(tmp, 'wb') as f:
                pickle.dump(usado, f, protocol=pickle.HIGHEST_PROTOCOL)
            os.replace(tmp, DIR / f'{nome}-{versao()}.pkl')
        except Exception as e:  # cache é só atalho: falha nunca para a geração
            print(f'Cache {nome}: não gravado ({e.__class__.__name__})')


atexit.register(_gravar)


def persistente(nome):
    """Decorador: guarda em disco o resultado de uma função pura de argumentos simples (texto, bool)."""
    def deco(func):
        if DESLIGADO:
            return func

        @functools.wraps(func)
        def envolto(*args, **kw):
            # Chave curta (hash): os textos chegam a 6 mil caracteres e o arquivo ficaria enorme.
            chave = hashlib.blake2b(repr((args, sorted(kw.items()))).encode('utf-8', 'surrogatepass'), digest_size=16).digest()
            carregado, usado = _tabela(nome)
            if chave in usado:
                return copy.deepcopy(usado[chave])
            if chave in carregado:
                r = usado[chave] = carregado.pop(chave)
                return copy.deepcopy(r)
            r = func(*args, **kw)
            usado[chave] = copy.deepcopy(r)
            return r
        return envolto
    return deco
