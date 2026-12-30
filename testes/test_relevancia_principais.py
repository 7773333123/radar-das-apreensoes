"""Erros de relevância nos principais (dono, 19/12/2026: "As notícias principais deve ter algum erro na relevância")."""
import json
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from estatisticas import somavel, quantidades  # noqa: E402
from duplicatas import quantidades_em_conflito  # noqa: E402


def test_tira_de_circulacao_soma():
    # 70 kg de cocaína em SC e 13 kg em Guarujá ficavam sem quantidade.
    assert somavel('PMSC tira de circulação mais de 70 kg de cocaína estampada com o “santo dos cartéis” em ilha de SC')
    assert somavel('Operação da PM retira mais de 13 kg de drogas de circulação em Guarujá')


def test_total_de_armas_nao_soma_duas_vezes():
    # "três armas" no título + "um fuzil e duas pistolas" no resumo = 3 armas, não 6.
    q = quantidades({'apreendido': ['300 kg de maconha', '3 armas', '1 fuzil', '2 pistolas']})
    assert q['arm'] == 3 and q['fuz'] == 1
    assert quantidades({'apreendido': ['7 pistolas', '7 armas']})['arm'] == 7
    assert quantidades({'apreendido': ['2 pistolas', '1 revólver']})['arm'] == 3


def test_fonte_que_so_cita_o_fuzil_nao_contradiz():
    assert not quantidades_em_conflito({'dro': 300, 'arm': 1, 'fuz': 1}, {'mac': 300, 'arm': 3, 'fuz': 1})
    assert quantidades_em_conflito({'arm': 2}, {'arm': 13})


def test_valor_em_cigarros_com_prejuizo_conta():
    js = r"""
    const fs = require('fs');
    const src = fs.readFileSync(process.argv[1] + '/assets/central.js', 'utf8');
    const pegar = (n) => src.match(new RegExp(`const ${n} = (\\([^)]*\\) => \\{[\\s\\S]*?\\n  \\})\\;\\n`)) || src.match(new RegExp(`const ${n} = ([\\s\\S]*?);\\n`));
    const f = eval(`(() => { const VALOR_NAO_MATERIAL = ${pegar('VALOR_NAO_MATERIAL')[1]}; const MATERIAL_VALOR = ${pegar('MATERIAL_VALOR')[1]};
      const DINHEIRO_DIRETO = ${pegar('DINHEIRO_DIRETO')[1]}; return ${pegar('valorMaterial')[1]}; })()`);
    const casos = JSON.parse(process.argv[2]);
    console.log(JSON.stringify(casos.map(([t, vq]) => f({ titulo: t, vq, cats: [2] }))));
    """
    casos = [['Fuga com prejuízo milionário: PM Rodoviária apreende R$ 1 milhão em cigarros em Araçatuba', 1e6],
             ['Operação causa prejuízo de R$ 2 milhões ao tráfico', 2e6],
             ['Passageiro de ônibus é preso com R$ 100 mil em drogas durante fiscalização em Penápolis', 1e5],
             # 30/12/2026: multa não é material apreendido (ia à lista das melhores com R$ 142 mil).
             ['Polícia Rodoviária apreende Mustang GT com R$ 142 mil em multas', 142e3],
             ['Fiscalização encontra fundo falso e apreende R$ 245 mil em mercadorias estrangeiras', 245e3]]
    out = subprocess.run(['node', '-e', js, str(RAIZ), json.dumps(casos)], capture_output=True, text=True, check=True).stdout
    assert json.loads(out) == [1e6, 0, 0, 0, 245e3]


def test_cigarros_e_cheques_nao_se_juntam():
    from duplicatas import titulos_em_conflito
    a = 'Fuga com prejuízo milionário: PM Rodoviária apreende R$ 1 milhão em cigarros em Araçatuba'
    assert titulos_em_conflito(a, 'Operação apreende R$ 1 milhão em cheques em Araçatuba')
    assert titulos_em_conflito(a, 'Polícia Civil cumpre mandados na região contra esquema de sorteios falsos que usava o nome de Santa Casa')
    assert not titulos_em_conflito(a, 'Polícia Militar apreende cigarros em Araçatuba')
