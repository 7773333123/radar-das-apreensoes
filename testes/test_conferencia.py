"""Conferência antes do topo (dono, 08/12/2026): soma de apreensões já publicadas uma a uma vira balanço."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from conferencia import somas_ja_no_site, alertas  # noqa: E402


def _it(i, t, d, q, uf='PR'):
    return {'i': i, 't': t, 'd': d, 'q': q, 'uf': uf}


def test_soma_de_noticias_ja_no_site():
    # 05/12/2026, Foz: 571 kg + 100 kg já publicados; "670 kg em operações" ia ao topo como apreensão nova.
    itens = [_it(1, 'PF e PM/PR apreendem mais de meia tonelada de maconha em Foz', '2026-12-05T14:33', {'mac': 571}),
             _it(2, 'PF e PM/PR apreendem mais de 100 kg de maconha em Foz', '2026-12-05T12:15', {'mac': 100}),
             _it(3, 'Mais de 670 kg de maconha são apreendidos em Foz; um suspeito é preso em operações na fronteira',
                 '2026-12-05T18:00', {'mac': 670})]
    marcadas = somas_ja_no_site(itens)
    assert [x['i'] for x in marcadas] == [3] and itens[2]['bl'] == 1 and not itens[0].get('bl')


def test_apreensao_unica_nao_e_soma():
    # Sem "ações/operações/fim de semana" no título não é soma, mesmo que os números batam.
    itens = [_it(1, 'PRF apreende 300 kg de maconha em Guaíra', '2026-12-05T10:00', {'mac': 300}),
             _it(2, 'PM apreende 200 kg de maconha em Guaíra', '2026-12-05T11:00', {'mac': 200}),
             _it(3, 'DOF apreende 500 kg de maconha em caminhonete', '2026-12-05T12:00', {'mac': 500})]
    assert somas_ja_no_site(itens) == []


def test_alertas():
    assert 'Justiça' in alertas({'t': 'Mendonça mantém Deolane Bezerra presa em caso de lavagem', 'uf': 'SP'})
    assert alertas({'t': 'Operação conjunta apreende 506 kg de maconha', 'uf': 'MT'}, 'PR') == ['estado MT x matéria PR']


if __name__ == '__main__':
    test_soma_de_noticias_ja_no_site()
    test_apreensao_unica_nao_e_soma()
    test_alertas()
    print('ok')
