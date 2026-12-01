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
- O arquivo acumula o que todos os programas calcularam (até LIMITE entradas por função).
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
LIMITE = 600000  # entradas por função (~80 mil notícias x poucas chamadas cada)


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
_conta = {}  # nome -> [reaproveitados, calculados]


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
    for nome, (aprov, calc) in sorted(_conta.items()):
        print(f'Cache {nome} ({versao()}): {aprov} reaproveitados, {calc} calculados; pasta {DIR}', flush=True)
    for nome, (carregado, usado) in _tabelas.items():
        if not usado:
            continue
        try:
            DIR.mkdir(parents=True, exist_ok=True)
            for velho in DIR.glob(f'{nome}-*.pkl'):  # versões antigas do código
                if velho.name != f'{nome}-{versao()}.pkl':
                    velho.unlink(missing_ok=True)
            tmp = DIR / f'{nome}-{versao()}.tmp{os.getpid()}'
            # Junta ao que já estava no arquivo: os outros programas da coleta (feeds, leitura, testes)
            # usam as mesmas funções com poucas notícias e, se gravassem só as suas, apagariam o cache
            # da geração do site (foi o que aconteceu na 1ª versão, 01/12/2026). Limite de tamanho:
            # passou de LIMITE, fica só o que esta execução usou.
            tudo = {**carregado, **usado} if len(carregado) + len(usado) <= LIMITE else usado
            with open(tmp, 'wb') as f:
                pickle.dump(tudo, f, protocol=pickle.HIGHEST_PROTOCOL)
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
            conta = _conta.setdefault(nome, [0, 0])
            if chave in usado or chave in carregado:
                conta[0] += 1
            else:
                conta[1] += 1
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
