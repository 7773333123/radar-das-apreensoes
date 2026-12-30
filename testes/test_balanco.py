"""Balanço de período não é apreensão do dia (dono, 01/12/2026)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from classificar import balanco, balanco_resumo, fato_antigo  # noqa: E402
from localizar_uf import inferir_uf, _cidade_com_estado  # noqa: E402

SIM = ['DRACCO fecha 2026 com 599 prisões e mais de 1,6 tonelada de drogas apreendidas na Paraíba',
       'Quase 12 vezes mais: valor de canetas emagrecedoras apreendidas dispara e chega a R$ 111 milhões no Paraná',
       'OPERAÇÃO CERCO TERMINA COM 82 ADULTOS PRESOS, 12 ADOLESCENTES APREENDIDOS E MAIS DE 383 QUILOS DE DROGAS RETIRADOS DE CIRCULAÇÃO NO MARANHÃO',
       'Acre apreende mais de 1,1 tonelada de drogas e registra 692 ocorrências de tráfico entre janeiro e outubro',
       'BPA atinge 300 armas apreendidas em Alagoas e vira 2ª unidade da PMAL',
       'PMES divulga resultados da Operação Black Friday 2026',
       'Acre apreende mais de 1,1 tonelada de drogas em dez meses de 2026; maconha representa 1.067 kg',
       'PRF apreende 3 toneladas de maconha em seis meses no Paraná',
       'PRF apreende cerca de 430 toneladas de drogas e detém 14,4 mil pessoas em operações em rodovias federais',
       'Presídios têm 1.551 celulares bloqueados em uma semana',
       'PM apreende mais de 110 kg de drogas e 33 armas em Alagoas durante uma semana',
       # 08/12/2026: soma de ações já noticiadas uma a uma e balanço do ano.
       'PF e PM apreendem mais de 750 kg de maconha em três ações durante o fim de semana',
       'FICCOs registram 188 prisões e mais de 750 kg de drogas apreendidas entre 16 e 22 de março',
       'Com trabalho integrado, Estado destaca desarticulação do narcotráfico após recorde histórico de apreensões pelas forças de segurança em SC']
NAO = ['PRF fecha rodovia e apreende 200 kg de maconha em Cascavel',
       'Operação termina com prisão e apreensão de 4 kg de cocaína e munições no Pq Aurorão',
       'Operação Impacto termina com 2 presos e dois fuzis apreendidos em Volta Redonda',
       'PRF apreende 798 kg de drogas em Anastácio (MS)',
       'Bolivianas são presas com quase 160 kg de drogas em ônibus na Anhanguera',
       'PF apreende R$ 547 mil e 6 kg de cocaína no Aeroporto de Guarulhos/SP',
       'Homem é preso com 20 kg de cocaína após três meses de investigação',
       'Brigada Militar apreende carga milionária de iPhones e veículos no RS',
       'Mais de 670 kg de maconha são apreendidos em Foz; um suspeito é preso em operações na fronteira',
       'PM apreende grande quantidade de cocaína e prende suspeito em duas ações em Guarus',
       'Nova Operação Última Chamada recupera e apreende mais de 18,7 mil celulares']


def test_balanco():
    assert all(balanco(t) for t in SIM)
    assert not any(balanco(t) for t in NAO)


def test_fato_antigo():
    # 08/12/2026: matéria de 08/12 sobre a apreensão de 30/10 ia ao 1º lugar do topo.
    r = ('A segurança pública de Santa Catarina alcançou em 2026 um marco histórico. O grande símbolo desse resultado '
         'foi protagonizado pela Polícia Civil de Santa Catarina no dia 30 de outubro, no Litoral Norte')
    assert fato_antigo(r, '2026-12-08T14:07')
    assert not fato_antigo('Policiais apreenderam na noite desta segunda-feira (7) 652 kg', '2026-12-08')
    assert not fato_antigo('Três presos no dia 6 de dezembro em Foz', '2026-12-08')
    # 09/12/2026: o avião de 2025 que virou aeronave da PMSC e a operação sobre a carga de novembro iam ao topo.
    assert fato_antigo('Conforme a Receita Federal, o monomotor flagrado em 2025 com R$ 3 milhões em celulares', '2026-12-08')
    assert fato_antigo('fornecimento de uma carga de 158,3 quilos de drogas apreendida em novembro, na região', '2026-12-07')
    assert not fato_antigo('Droga apreendida em dezembro na BR-277', '2026-12-08')
    assert not fato_antigo('Carga apreendida em novembro', '2026-12-02')
    assert balanco('Operações da PRF apreendem 430 toneladas de drogas nas rodovias federais, no período de sete meses')


def test_cidade_com_estado_no_resumo():
    # 08/12/2026: veículo de MT noticiou 506 kg em Foz do Iguaçu e a notícia ficou MT.
    n = {'titulo': 'Operação conjunta termina com duas apreensões de maconha e dois homens presos; Veja vídeo',
         'resumo': 'Uma operação conjunta da Polícia Federal e da Polícia Militar resultou na apreensão de 506,2 quilos '
                   'de maconha prensada neste domingo (6), na região central de Foz do Iguaçu, no Paraná.',
         'dominio_fonte': 'perrenguematogrosso.com.br', 'fonte': 'Perrengue Mato Grosso'}
    assert inferir_uf(n) == 'PR'
    # Destino não é o local do fato (Midiamax, MS).
    assert not _cidade_com_estado('Droga foi carregada em Paranhos e seria levada para Camboriú, em Santa Catarina')
    assert _cidade_com_estado('presos em Ubiratã, no Paraná, após perseguição') == 'PR'
    # 09/12/2026: origem e destino não são o local; região pelo gentílico.
    assert inferir_uf({'titulo': 'FICCO/RR apreende 10 kg de drogas provenientes do Amazonas'}) == 'RR'
    assert inferir_uf({'titulo': 'Polícia apreende 99,1 kg de maconha que viria para o RS em veículo no oeste catarinense'}) == 'SC'
    assert inferir_uf({'titulo': 'PRF apreende cocaína no interior paulista'}) == 'SP'
    assert inferir_uf({'titulo': 'PRF apreende mais de 360 quilos de maconha após motorista fugir em Castelo Branco',
                       'fonte': 'Portal da Cidade - Paranavaí'}) == 'PR'
    # "Foz do Jordão" não é "Foz" (= Foz do Iguaçu), 09/12/2026.
    from localizar_uf import cidade_do_fato
    assert cidade_do_fato('PR', 'Perseguição termina com apreensão de 12 mil maços de cigarros em Foz do Jordão') == 'Foz do Jordão'
    assert cidade_do_fato('PR', 'Operação em Foz apreende 10 kg de maconha') == 'Foz do Iguaçu'


def test_materia_antiga():
    # 09/12/2026 (dono: "corrija a regra para sempre"): endereço com ano/mês 2+ meses antes = matéria antiga.
    from gerar_feed_site import materia_antiga
    # gov.br não: a PRF publica notícia nova em pasta "/2020/" ("Publicado em 08/12/2026 11:22", 1.540 kg em Patos de Minas).
    assert not materia_antiga('https://www.gov.br/prf/pt-br/noticias/nacionais/2020/noticias-setembro/prf-apreende-mais-1-5', '2026-12-08')
    assert materia_antiga('https://site.com.br/2020/09/prf-apreende', '2026-12-08')
    assert materia_antiga('https://www.pm.ssp.ma.gov.br/2025/06/x', '2026-11-28')
    assert not materia_antiga('https://www.gov.br/prf/pt-br/noticias/estaduais/minas-gerais/2026/dezembro/prf-apreende', '2026-12-08')
    assert not materia_antiga('https://site.com.br/2026/10/x', '2026-12-08')
    assert not materia_antiga('https://agenciagov.ebc.com.br/noticias/202612/operacao', '2026-12-07')
    assert not materia_antiga('https://web.archive.org/web/2010/http://site.com/2009/01/x', '2026-12-08')


if __name__ == '__main__':
    test_materia_antiga()
    test_balanco()
    test_fato_antigo()
    test_cidade_com_estado_no_resumo()
    print('ok')


def test_video_generico():
    from gerar_feed_site import videos_genericos
    itens = [{'i': 1}, {'i': 2}, {'i': 3}, {'i': 4, 'o': [['x', 'y', 5]]}]
    v = {1: {'yt': ['AAAAAAAAAAA']}, 2: {'yt': ['AAAAAAAAAAA']}, 3: {'yt': ['AAAAAAAAAAA']},
         4: {'yt': ['BBBBBBBBBBB']}, 5: {'yt': ['BBBBBBBBBBB']}}
    assert sorted(videos_genericos(itens, v)) == [1, 2, 3]  # mesmo vídeo em 3 notícias = genérico
    # o mesmo vídeo em duas fontes da MESMA notícia continua


def test_balanco_operacao_nacional_e_do_ano():
    # Pesquisa das operações (dono, 10/12/2026).
    assert balanco('Apreensões de drogas em MS integram operação nacional que gerou prejuízo de R$ 21,8 milhões ao crime')
    assert balanco_resumo('COMBATE AO CRIME:Balanço de 2026 da FICCO aponta apreensão de 3,27 toneladas de drogas')
    assert not balanco('PCCE deflagra operação interestadual e cumpre nove mandados de prisão')
    assert not balanco_resumo('A Polícia Civil prendeu cinco pessoas nesta terça-feira (8) em Cascavel')


def test_exterior_no_lide_e_sigla_do_veiculo():
    from classificar import exterior_lide
    from localizar_uf import uf_da_fonte
    t = 'Armas, carros de alto padrão e cadeira de rodas: veja o que foi apreendido em operação contra suspeitos'
    assert exterior_lide(t, 'A polícia boliviana apreendeu armas, carros de alto padrão e uma cadeira de rodas')
    assert not exterior_lide('PF e polícia paraguaia apreendem 2 t de maconha', 'A polícia paraguaia e a PF apreenderam')
    assert not exterior_lide(t, 'A Polícia Federal apreendeu armas em Goiânia')
    assert uf_da_fonte({'fonte': 'CircuitoMT'}) == 'MT'
