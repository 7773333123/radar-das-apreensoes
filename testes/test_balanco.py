"""Balanço de período não é apreensão do dia (dono, 01/12/2026)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from classificar import balanco  # noqa: E402

SIM = ['Acre apreende mais de 1,1 tonelada de drogas e registra 692 ocorrências de tráfico entre janeiro e outubro',
       'BPA atinge 300 armas apreendidas em Alagoas e vira 2ª unidade da PMAL',
       'PMES divulga resultados da Operação Black Friday 2026',
       'Acre apreende mais de 1,1 tonelada de drogas em dez meses de 2026; maconha representa 1.067 kg',
       'PRF apreende 3 toneladas de maconha em seis meses no Paraná',
       'PRF apreende cerca de 430 toneladas de drogas e detém 14,4 mil pessoas em operações em rodovias federais',
       'Presídios têm 1.551 celulares bloqueados em uma semana',
       'PM apreende mais de 110 kg de drogas e 33 armas em Alagoas durante uma semana']
NAO = ['PRF apreende 798 kg de drogas em Anastácio (MS)',
       'Bolivianas são presas com quase 160 kg de drogas em ônibus na Anhanguera',
       'PF apreende R$ 547 mil e 6 kg de cocaína no Aeroporto de Guarulhos/SP',
       'Homem é preso com 20 kg de cocaína após três meses de investigação',
       'Brigada Militar apreende carga milionária de iPhones e veículos no RS',
       'Mais de 670 kg de maconha são apreendidos em Foz; um suspeito é preso em operações na fronteira',
       'PF e PM apreendem mais de 750 kg de maconha em três ações durante o fim de semana',
       'Nova Operação Última Chamada recupera e apreende mais de 18,7 mil celulares']


def test_balanco():
    assert all(balanco(t) for t in SIM)
    assert not any(balanco(t) for t in NAO)


if __name__ == '__main__':
    test_balanco()
    print('ok')
