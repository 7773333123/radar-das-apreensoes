"""Balanço de período não é apreensão do dia (dono, 01/12/2026)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from classificar import balanco  # noqa: E402

SIM = ['Acre apreende mais de 1,1 tonelada de drogas e registra 692 ocorrências de tráfico entre janeiro e outubro',
       'BPA atinge 300 armas apreendidas em Alagoas e vira 2ª unidade da PMAL',
       'PMES divulga resultados da Operação Black Friday 2026',
       'Acre apreende mais de 1,1 tonelada de drogas em dez meses de 2026; maconha representa 1.067 kg',
       'PRF apreende 3 toneladas de maconha em seis meses no Paraná']
NAO = ['PRF apreende 798 kg de drogas em Anastácio (MS)',
       'Bolivianas são presas com quase 160 kg de drogas em ônibus na Anhanguera',
       'PF apreende R$ 547 mil e 6 kg de cocaína no Aeroporto de Guarulhos/SP',
       'Homem é preso com 20 kg de cocaína após três meses de investigação',
       'Brigada Militar apreende carga milionária de iPhones e veículos no RS']


def test_balanco():
    assert all(balanco(t) for t in SIM)
    assert not any(balanco(t) for t in NAO)


if __name__ == '__main__':
    test_balanco()
    print('ok')
