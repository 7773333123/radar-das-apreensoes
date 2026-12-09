"""Leitura das quantidades a partir do título (07/12/2026: "retém", "fim de semana" e "folhas de coca" ficavam sem
quantidade; valor do texto maior que o do título). Rodar: python testes/test_leitura.py"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from resumo_fatos import extrair
from estatisticas import enriquecer

CASOS = [  # título, quantidades esperadas (None = não soma), valor máximo esperado
    # 09/12/2026: o fuzil citado sem número não contava.
    ('Polícia apreende 919 quilos de maconha', {'mac': 919.0}, None),
    ('Fuzil e 230 munições são apreendidos em casa no Jardim Esperança', {'mun': 230.0, 'arm': 1, 'fuz': 1}, None),
    ('Receita Federal retém 262,7 kg de maconha na Ponte da Amizade', {'mac': 262.7}, None),
    ('PF e PM apreendem mais de 750 kg de maconha em três ações durante o fim de semana', {'mac': 750.0}, None),
    ('Polícia Civil apreende 140 quilos de folhas de coca e prende mulher em Plácido de Castro', {'dro': 140.0}, None),
    ('PM apreende 167 kg de folha de coca com três bolivianos em São Paulo', {'dro': 167.0}, None),
    ('Rotam apreende 1,5 tonelada de maconha em galpão utilizado como marcenaria em Goiânia', {'mac': 1500.0}, None),
    ('PRF apreende 5 kg de cocaína em travesseiro e prende suspeito na BR-050', {'coc': 5.0}, None),
    ('PM apreende mais de 110 kg de drogas e 33 armas em Alagoas durante uma semana', None, None),
    ('PF incinera 3,8 toneladas de drogas em Mato Grosso do Sul', None, None),
    ('Operação em SC apreende pilhas de dinheiro e barcos de R$ 4,5 milhões', None, 4.5e6),
    # Pesquisa de Foz (09/12/2026): "retêm" (plural) é apreensão; "7 pistolas" e "sete armas" são as mesmas sete.
    ('Receita Federal e Força Nacional retêm mais de 200 kg de maconha na Ponte da Amizade', {'mac': 200.0}, None),
    ('Polícia apreende 7 armas, sendo 7 pistolas', {'arm': 7.0}, None),
]

erros = 0
for titulo, esperado, vmax in CASOS:
    item = {'t': titulo}
    fatos = extrair(titulo, 'O grupo movimentou R$ 1,3 bilhão.' if vmax else '')
    enriquecer(item, fatos)
    q = item.get('q')
    ok = (q == esperado) if esperado is not None else not q
    if vmax and item.get('vq', 0) > vmax:
        ok = False
    if not ok:
        erros += 1
        print('FALHOU:', titulo, '->', q, item.get('vq'))
# Ficha da página "1 tonelada" x resumo "919 quilos" (09/12/2026, Itaipulândia): vale o número exato.
from resumo_fatos import preferir_exato
_t = 'Polícia apreende quase uma tonelada de maconha durante operação em Itaipulândia'
if preferir_exato(_t, ['1 tonelada de maconha'], ['919 kg de maconha']) != ['919 kg de maconha'] or \
        preferir_exato('PF apreende 1 tonelada de maconha', ['1 tonelada de maconha'], ['919 kg de maconha']) != ['1 tonelada de maconha']:
    erros += 1
    print('FALHOU: preferir_exato (919 kg)')
print(f'{len(CASOS) - erros}/{len(CASOS)} casos corretos')
sys.exit(1 if erros else 0)

