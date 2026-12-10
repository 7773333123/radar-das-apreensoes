"""Vídeo do Instagram liga à notícia pela quantidade (dono, 10/12/2026: 1 t de maconha em Porto Nacional/TO)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from gerar_feed_site import video_mesmo_fato  # noqa: E402

NOTICIA = {'t': 'PRF apreende mais de uma tonelada de maconha em caminhão na TO-255; motorista fugiu', 'uf': 'TO',
           'cid': 'Porto Nacional', 'd': '2026-12-09T08:51', 'q': {'mac': 1000.0},
           'r': 'Condutor seguia de Luziânia (GO) para Guaraí (TO), mas fugiu em direção a uma área de mata'}
PRF = {'ig': 'reel/DgvEQa0S4Si', 'uf': 'TO', 'd': '2026-12-09T17:35:06',
       'leg': 'Mais de 1 tonelada de maconha apreendida no Tocantins! Em Porto Nacional/TO, apreendemos aproximadamente '
              '1.007 kg de maconha escondidos no compartimento de carga de um caminhão, durante uma fiscalização.'}
PM = {'ig': 'reel/Dgu68xuBtZX', 'uf': 'TO', 'd': '2026-12-09T15:40:19',
      'leg': 'PMTO E PRF PARTICIPAM DE AÇÃO INTEGRADA QUE RESULTA NA APREENSÃO DE UMA TONELADA DE DROGAS EM PORTO NACIONAL. '
             'A carga de maconha estava num caminhão.'}
CASOS = [
    (NOTICIA, PRF, True),
    (NOTICIA, PM, True),
    (dict(NOTICIA, uf='GO'), PRF, False),  # outro estado
    (dict(NOTICIA, cid='Palmas'), PRF, False),  # outra cidade
    (dict(NOTICIA, q={'mac': 20.0}, t='PM apreende 20 kg de maconha'), dict(PRF, leg=PRF['leg'].replace('1.007 kg', '20 kg')
                                                                         .replace('1 tonelada', '20 kg')), False),  # pequena
    # "uma tonelada e meia" = 1,5 t (PRF/PR, Toledo, 10/12/2026).
    ({'t': 'Mais de 1,5 tonelada de maconha é apreendida em caminhão na BR-163 em Toledo', 'uf': 'PR', 'cid': 'Toledo',
      'd': '2026-12-09T15:24', 'q': {'mac': 1500.0}},
     {'ig': 'reel/DgxLcXBz7nu', 'uf': 'PR', 'd': '2026-12-10T12:43',
      'leg': 'PRF e PMPR apreenderam mais de uma tonelada e meia de maconha na BR-163, em Toledo (PR), na manhã desta quarta'}, True),
]


def main():
    erros = [i for i, (n, v, esp) in enumerate(CASOS) if video_mesmo_fato(n, v) != esp]
    for i in erros:
        print('FALHOU caso', i)
    print(f'{len(CASOS) - len(erros)}/{len(CASOS)} casos corretos')
    sys.exit(1 if erros else 0)


if __name__ == '__main__':
    main()
