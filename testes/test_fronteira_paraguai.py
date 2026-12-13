"""Fato em Ciudad del Este e vizinhas que entra no site vai para a Fronteira (dono, 12/12/2026)."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from fronteira import polo_do_item, vizinha_foz

CASOS = [
    ({'t': 'Policiais do Paraguai descobrem fábrica ilegal de emagrecedores e brasileiro tem a prisão decretada', 'uf': 'PR',
      'r': 'Mais de 14 mil frascos.', 'o': [['Portal da Cidade - Foz do Iguaçu / PR',
      'https://foz.portaldacidade.com/noticias/regiao/ciudad-del-este/fabrica-clandestina']]}, True),
    ({'t': 'Fábrica clandestina de emagrecedores falsificados é descoberta em Ciudad del Este', 'uf': 'PR'}, True),
    ({'t': 'Investigadores acham frascos em casa em Cidade do Leste', 'uf': 'PR', 'o': "[['G1', 'https://g1.globo.com/x']]"}, True),
    ({'t': 'PM apreende 2 kg de maconha em Curitiba', 'uf': 'PR'}, False),
    ({'t': 'Carga de Ciudad del Este é apreendida em Goiânia', 'uf': 'GO'}, False),
]


def test_vizinhas():
    for item, esperado in CASOS:
        assert vizinha_foz(item) is esperado, item['t']
        if esperado:
            assert polo_do_item(item) == 'Foz do Iguaçu e Lago de Itaipu'


if __name__ == '__main__':
    test_vizinhas()
    print(f'{len(CASOS)}/{len(CASOS)} casos corretos')
