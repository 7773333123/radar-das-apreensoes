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


def _node(js, casos):
    out = subprocess.run(['node', '-e', js, str(RAIZ), json.dumps(casos)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def test_drogas_avaliadas_contam_o_valor():
    # Dono, 01/01/2027: "CPE apreende drogas avaliadas em cerca de R$ 102 mil" (Catalão/GO) ficava fora das relevantes.
    js = r"""
    const fs = require('fs');
    const src = fs.readFileSync(process.argv[1] + '/assets/central.js', 'utf8');
    const pegar = (n) => src.match(new RegExp(`const ${n} = (\\([^)]*\\) => \\{[\\s\\S]*?\\n  \\})\\;\\n`)) || src.match(new RegExp(`const ${n} = ([\\s\\S]*?);\\n`));
    const f = eval(`(() => { const VALOR_NAO_MATERIAL = ${pegar('VALOR_NAO_MATERIAL')[1]}; const MATERIAL_VALOR = ${pegar('MATERIAL_VALOR')[1]};
      const DINHEIRO_DIRETO = ${pegar('DINHEIRO_DIRETO')[1]}; return ${pegar('valorMaterial')[1]}; })()`);
    console.log(JSON.stringify(JSON.parse(process.argv[2]).map(([t, vq]) => f({ titulo: t, vq, cats: [0] }))));
    """
    casos = [['CPE apreende drogas avaliadas em cerca de R$ 102 mil no bairro Cruzeiro, em Catalão', 102e3],
             ['PRF apreende cocaína avaliada em R$ 5 milhões em Guaíra', 5e6],
             # Sem "avaliadas em", valor solto de droga continua sem contar (caso de Penápolis, 19/12/2026).
             ['Passageiro de ônibus é preso com R$ 100 mil em drogas durante fiscalização em Penápolis', 1e5]]
    assert _node(js, casos) == [102e3, 5e6, 0]


def test_apos_denuncia_nao_e_desdobramento():
    # Dono, 01/01/2027: "Homem é preso com espingarda e mais de 100 munições após denúncia em Francisco Beltrão" era
    # tratado como processo na Justiça e não podia ir aos destaques. A denúncia do MP continua desdobramento.
    js = r"""
    const fs = require('fs');
    const src = fs.readFileSync(process.argv[1] + '/assets/central.js', 'utf8');
    const re = eval(src.match(/const desdobramento = \(n\) => (\/.*\/i)\.test/)[1]);
    const re0 = eval(src.match(/const desdobra0 = \(n\) => (\/.*\/i)\.test/)[1]);
    console.log(JSON.stringify(JSON.parse(process.argv[2]).map((t) => [re.test(t), re0.test(t)])));
    """
    casos = ['Homem é preso com espingarda e mais de 100 munições após denúncia em Francisco Beltrão',
             'PM apreende 20 kg de maconha após denúncia anônima em Cascavel',
             'Denúncia anônima leva PM a apreender fuzil em Curitiba',
             'MP apresenta denúncia contra presos com 500 kg de cocaína',
             'Justiça Federal nega liberdade a passageiro de caminhão flagrado com quase 1,5 tonelada de drogas']
    assert _node(js, casos) == [[False, False], [False, False], [False, False], [True, True], [True, True]]
