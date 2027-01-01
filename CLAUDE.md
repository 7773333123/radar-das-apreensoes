# Radar das Apreensões — regras editoriais

Regras definidas pelo dono do site. Valem para a coleta, a geração do site e qualquer mudança de código.

- **"Apreensão" no sentido de preocupação não entra no site** (21/11/2026). Ex.: "A agenda econômica de
  Lula gera apreensão no mercado financeiro", "clima de apreensão", "investidores apreensivos". Só entra
  apreensão policial/fiscal (drogas, armas, contrabando, bens etc.). Filtro: `classificar.apreensao_sentimento`
  (usado por `classificar.relevante`); casos de teste em `python classificar.py`.
- Termos de apreensão casam só a palavra inteira: "comunica/comunicado/comunicação" não é "munição"
  (avisos de falecimento e comunicados entravam como armas, 21/11/2026).
- **Justiça não entra** (01/12/2026): STF, STJ, TRF, TJ, julgamento, condenação, recurso, habeas corpus, denúncia, júri
  só entram com o verbo da apreensão no título (`classificar.judicial`; casos em `python classificar.py`).
  **Decisão de juiz sobre preso também não** (dono, 08/12/2026: "não erre mais isso com os juízes"): "mantém prisão",
  "prisão domiciliar", "Justiça mantém/manda/nega/decreta", "Desembargador barra", "decisão da Justiça", "manifestação do MP"
  (`classificar._DECISAO_JUDICIAL`); prisão em flagrante no título ("é preso") continua; "Juiz de Fora" é cidade.
- **Busca sem apreensão não entra** ("nenhum entorpecente foi localizado", "nada foi encontrado"), 21/11/2026:
  `classificar.sem_apreensao`.
- **Avisos fúnebres nunca entram** (funerária comunica falecimento, nota de pesar, velório, missa de
  sétimo dia), 21/11/2026: `classificar.aviso_funebre`. Ação policial ligada a isso continua entrando.
- **Versão exibida de uma notícia com várias fontes** (21/11/2026): 1) fonte primária (órgão público),
  2) matéria de licença livre com texto integral (exibida na íntegra), 3) quem publicou primeiro, 4) veículo do
  estado do fato, 5) a mais completa (`duplicatas._pontos`). A página
  lista todas as fontes com data e hora ("Fontes desta notícia"). Pequenas diferenças entre fontes (número
  arredondado, detalhe a mais) são ajuste da mesma informação: publica-se UMA notícia, nunca duas.
- **Trecho da reportagem (imprensa sem licença livre): alvo 70% do texto (faixa 65-75%, dono 01/12/2026)**, sempre no fim
  de uma frase (`ler_materias.trecho_de_abertura`); matéria livre/oficial: texto integral.
  **"O que diz a fonte" nunca vazio** (dono, 02/12/2026): se a versão exibida ainda não tem trecho nem texto integral (ex.: nota
  oficial ainda não lida), usa o trecho de OUTRA fonte da mesma notícia, com o crédito e o link dela (`trf`/`tru` em
  `gerar_feed_site.py`; `fonteHTML` em `assets/leitor.js` e `api/pagina.js`). Sem nenhum texto (nem trecho, nem resumo do veículo, nem de
  outra fonte), a notícia espera fora do site a leitura da matéria (~8 min, `_sem_texto`): nunca entra em branco.
  **Publicada já completa, nunca corrigida depois** (dono, 04/12/2026): notícia nova (desde 04/12) sem trecho/texto integral (dela
  ou de outra fonte) NÃO entra no site: espera a leitura, que traz junto o trecho de ~70% e TODAS as fotos da matéria (galeria)
  (`_so_resumo`). Depois da leitura feita (ou de 3 tentativas), esperar não traz mais nada: com resumo de 150+ caracteres ela entra
  (dono, 28/12/2026: ~1.900 notícias ficavam fora para sempre porque o trecho lido não passava do resumo; `_lida`). Página só de vídeo do
  g1 ("/video/", sem texto) entra com o título e o link para o vídeo no g1, sem copiar o vídeo (dono, 30/12/2026; `_G1_VIDEO`, `_vg`). Vídeo: procurado a cada rodada (Instagram das contas oficiais/imprensa, YouTube).
  **Porcentagem do trecho sobre o texto da reportagem** (05/12/2026): intertítulo, "Leia também" e contato não contam no
  tamanho (`tamanho_corpo`); abaixo de 65% vale o corte seguinte até 82% se ficar mais perto dos 70%; trechos curtos dos
  últimos 3 dias são relidos uma vez (`trecho_v` 4). Vídeo do YouTube incorporado no corpo da matéria da imprensa também
  entra (player do YouTube, crédito do veículo; arquivo de vídeo do jornal não se copia).
  **Vídeo genérico não é vídeo da notícia** (dono, 09/12/2026): o mesmo vídeo (YouTube ou arquivo) em 3+ notícias diferentes
  é o vídeo do canal do veículo (Portal 24 Horas/Preto no Branco em 21 matérias) e sai de todas (`gerar_feed_site.videos_genericos`).
- **PADRÃO da página inicial: só notícias com a data do dia** (horário de Brasília), 21/11/2026: destaques,
  Fronteira, Em alta e editorias (editoria sem notícia hoje não aparece). Exceção (22/11/2026): a Fronteira com
  menos de 3 notícias do dia completa com as dos dias anteriores (as de hoje primeiro), para não ficar vazia. A véspera só entra enquanto o dia
  ainda não tem nenhuma notícia (logo após a meia-noite). `assets/central.js` (`ehHoje`).
- Anos antigos (2006-2016): coleta pelo Wayback Machine (`wayback.py`, `wayback.yml`), com o link da cópia
  arquivada no archive.org; portais oficiais antigos (PF, PRF, Receita, secretarias) primeiro; um servidor por
  ano em paralelo, 250 sites por ano, cursor `wayback_cursor_AAAA.json`. 21/11/2026.
- **"Semelhante/análogo/similar a maconha" conta como MACONHA** (dono, 26/11/2026; idem cocaína, crack, skunk, haxixe):
  no texto e nas somas (`resumo_fatos.ANALOGA`, `droga_pelo_nome`); testes em `testes/test_analoga.py`.
- **Quantidade é só do fato noticiado** (21/11/2026): frases do resumo/texto sobre OUTRO fato ("após a apreensão
  de…", "anteriormente", "em março", "semana passada") não contam (`resumo_fatos.sem_outros_fatos`).
  Origem da investigação também não (26/11/2026: "teve início após uma prisão no ano de 2023, que resultou na apreensão
  de 579 kg" ia para o topo da capa como apreensão do dia); teste em `testes/test_outro_fato.py`.
  **Conferência final da leitura** (dono, 09/12/2026: "Santa Inês e não São Luís ... crie um comando de leitura e citação
  corretos", sem custo): toda notícia passa por `conferir_leitura.py` (regras, sem IA) depois da leitura da matéria: o município
  escrito no título vence a cidade lida (seção do site do jornal, "/sao-luis/"), salvo se a lida também está no título; lugar
  do crime/delegacia/furto ("tráfico em Vitória é preso em Vila Velha") e nome de estado não contam; sem cidade no título,
  vale a abertura do texto ("SANTA INÊS - ..."); "Ninguém foi preso"/"o suspeito fugiu" no lide desfaz "houve prisão"; fundo
  falso numa casa não vira "do veículo". Casos em `python conferir_leitura.py` (todo erro de leitura achado vira caso ali).
  **Leitura das quantidades** (dono, 07/12/2026: "passando muitos erros"): "retém" é apreensão, "fim de semana" não é balanço,
  folhas de coca são droga (`dro`), o mesmo item no singular e no plural conta uma vez (`estatisticas.quantidades`); casos
  em `testes/test_leitura.py` (todo erro de leitura achado vira caso ali).
- **Três principais no topo** (24/11/2026, substitui a manchete única): 1ª e 2ª = maiores apreensões do dia
  COM FOTO, pelo volume de droga (kg); empate pelos critérios antigos (fonte oficial +3, instituição no título +1,
  tamanho e repercussão; desdobramentos fora). 3ª = Fronteira: PRF em Foz do Iguaçu/Santa Terezinha de Itaipu;
  senão Ponte da Amizade; senão Foz/Santa Terezinha por outro órgão; senão a ordem regional (`prioridadeFr`);
  em cada nível, o maior volume de droga. `assets/central.js` (`porVolume`, `nivelFr`).
  **REGRA DEFINITIVA dos destaques** (25/11/2026): destaque principal só com foto do material apreendido
  (`pm`, marcada por `capas_ia`), sem notícia de morte (morre, morto, óbito, executado, homicídio...) e sem
  desdobramento. Enquanto o dia não tiver 3 notícias assim, os destaques vêm das MAIORES de ontem inteiro (nunca das
  últimas da noite): depois da meia-noite a capa continua com as mais relevantes até o novo dia ter as suas
  (`assets/central.js`: `elegivel`, `MORTE`, `pool`). A Fronteira (3ª) também segue `elegivel` e prefere foto do material.
  **Fronteira (3ª) SEMPRE de hoje** (dono, 02/12/2026, definitivo: "a da fronteira está desatualizada"): havendo qualquer
  notícia de fronteira elegível do dia, a 3ª é dela; a relevância mínima só escolhe entre as de hoje, nunca traz a de ontem.
  Só sem nenhuma de hoje (logo após a meia-noite) valem as de ontem (`poolFr` em `assets/central.js`).
  Sem nenhuma RELEVANTE hoje, vale a relevante das últimas 24 h antes da pequena de hoje (dono, 19/12/2026: "nove porções de
  crack" em Cascavel ficou na 3ª porque 919 kg e R$ 160 mil da fronteira já eram a 1ª e a 2ª; `fr24Rel`).
  **Rodízio dos destaques** (dono, 02/12/2026; substitui o "sem rodízio" de 01/12): a cada 2 h a 1ª e a 2ª giram, em pares,
  entre as 6 maiores relevantes do dia; a Fronteira gira entre as 3 primeiras do nível mais alto (`RODIZIO` em
  `assets/central.js`). A mesma apreensão nunca ocupa dois lugares nem duas vagas do rodízio
  (`mesmoFato`: mesmo peso e 3+ palavras em comum). Rodízio só entre apreensões de porte parecido (dono, 02/12/2026: R$ 5 milhões em ouro e
  670 kg de maconha saíram do topo para 143 kg e 60 kg): vaga do rodízio só com ao menos METADE do peso da 2ª maior do dia;
  as muito maiores ficam fixas (`corteRod`); a maior do dia com 3x+ o peso da 2ª fica FIXA na 1ª e só a 2ª vaga gira
  (dono, 31/12/2026: 1,1 t de cocaína em SC saía do topo no rodízio; `fixa`). Troca da 2ª por cocaína só com 5 kg+ (cocaína em grande escala).
  **Relevância mínima no topo** (27/11/2026): 10 kg+ de droga (cocaína/crack 2 kg+), fuzil, 3+ armas, 100+ munições ou
  R$ 100 mil+; enquanto o dia não tiver 2 assim, os destaques ficam com as maiores de ontem (`relevante` em `assets/central.js`).
  **Balanço de período fora do topo** (01/12/2026): "entre janeiro e…", "atinge 300 armas", "resultados da operação", "1,1 t em dez meses de 2026" ficam no
  site sem quantidade do dia e nunca vão aos destaques (`classificar.balanco`, campo `bl`; teste em `testes/test_balanco.py`).
  Fim de ano (30/12/2026): "DRACCO fecha 2026 com 599 prisões", "12 vezes mais ... dispara e chega a R$ 111 milhões" e "Operação
  Cerco termina com 82 presos" são balanço; "R$ 142 mil em multas" não é material apreendido (`VALOR_NAO_MATERIAL`).
  **Peso da apreensão** (01/12/2026, substitui "só kg de droga"): 1ª, 2ª, Fronteira e listas pela soma em R$ aproximados
  (`pesoApreensao` em `assets/central.js`): cocaína/crack R$ 50 mil/kg (sempre acima das outras drogas), outras drogas
  R$ 2 mil/kg, fuzil R$ 60 mil, arma R$ 6 mil, munição R$ 15 e o VALOR do material apreendido (mercadorias, celulares,
  cigarros, dinheiro; "N celulares" = R$ 2 mil cada). Valor de fraude, lavagem, bloqueio de bens ou evento não conta.
  Relevante para o topo = peso de R$ 100 mil+ (ou as regras mínimas acima).
  "Drogas avaliadas em R$ 102 mil" conta o valor (`drogaAvaliada`); "após denúncia"/"denúncia anônima" é a pista da polícia, não
  desdobramento (dono, 01/01/2027).
  **Dry e ice entre as prioridades** (dono, 09/12/2026: "o preço é elevado, quase igual cocaína"): categoria própria `sin`
  (dry, ice, metanfetamina; "maconha dry" é dry) a R$ 40 mil/kg, 2 kg+ já é relevante e conta junto da cocaína na regra
  "cocaína sempre entre as principais" (`kgCoca`); `estatisticas._DROGA`, casos em `testes/test_leitura.py`.
  Valor em R$ escrito no TÍTULO manda: o valor tirado do texto nunca passa dele (07/12/2026: "barcos de R$ 4,5 milhões" contava
  R$ 1,3 bilhão movimentado pelo grupo; `estatisticas.valor_do_titulo`).
  **Vídeo primeiro** (01/12/2026): entre as relevantes, notícia com vídeo vem antes no topo e nas listas (`comVideoRelev`).
  **Cocaína sempre entre as principais** (24/11/2026): vale muito mais por quilo; se nem a 1ª nem a 2ª é de
  cocaína/pasta base/crack, a 2ª vira a maior de cocaína do dia com foto (`kgCoca`).
  Faixa abaixo delas, Fronteira e listas das editorias: COM FOTO antes de sem foto (26/11/2026; ter link não é ter
  foto), depois maior quantidade de droga, depois repercussão (`porPrioridade`, `temFoto`). Celular: só as 3 principais com foto grande; o resto com foto pequena ao lado; painel "Hoje no
  Brasil" compacto; editoria termina com o botão vermelho "Ver mais notícias" (24/11/2026).
- **Capa = foto do material apreendido** (24/11/2026): na capa vai a foto que mostra o que foi apreendido (drogas,
  armas, dinheiro, mercadorias), não a de policial, viatura ou fachada. `capas_ia.py` (Claude Haiku, todas as notícias, teto próprio US$ 8/mês,
  na coleta expressa) marca as fotos em `capas_ia.json`; `gerar_feed_site.py` põe as do material primeiro e
  `duplicatas.agrupar` troca a capa da versão exibida pela foto do material de outra fonte.
  **Sempre imagens reais** (24/11/2026): foto de arquivo (pasta de envio /AAAA/MM/ de mais de 2 meses antes da
  notícia) perde para a foto real; a versão exibida troca pela foto real de outra fonte (`foto_de_arquivo`, `_arq`).
  `capas_ia.py` confere as fotos de todas as notícias (as mais recentes primeiro).
- **Português correto** (24/11/2026), pelas referências: Bechara, Cunha & Cintra, VOLP/ABL, Manual de Redação da
  Presidência, manuais da Folha e do Estadão. Texto do Radar: zero a dez por extenso com concordância ("seis armas",
  "duas pessoas"), algarismo com unidade/valor ("6 kg", "R$ 2 mil"), idade junto do sujeito
  (`resumo_fatos.numerais_por_extenso`, `_idade_dos_presos`). Títulos das fontes: `revisar_titulos.py` (Claude Haiku,
  teto US$ 2/mês, na coleta expressa) corrige só erros claros; trava mantém números e nomes (`aceitavel`);
  registro em `revisao_titulos.json`. Roteiro dos Reels passa pela mesma revisão.
  **Chave da IA conferida todo dia** (dono, 27/12/2026: "não deixe isso se repetir"; a chave foi recusada em 20-21/12 e fotos do
  material e revisão pararam 6 dias): `verificar_ia.yml` testa a chave numa consulta sem custo; recusada, o job falha (e-mail do
  GitHub) e abre um aviso em Issues com o passo a passo. `capas_ia.py` para na primeira recusa.
- **Instagram sempre em dia** (dono, 04/12/2026: "se manter atualizado de todas as fontes de Instagram"): toda conta de
  `instagram_contas.json` é lida em rodízio pela coleta expressa (~1 h a volta); o filtro da legenda é LARGO (`videos_instagram.APREENSAO`:
  celulares, ouro, presos, operação...) e só descarta campanha/capacitação. Vídeo de apreensão que não entrou = ajustar o filtro na hora.
  Conferir uma conta: `instagram_agora.yml` com a entrada `conta` (lista os últimos posts e se passam no filtro).
  **100 perfis jornalísticos escolhidos por algoritmo** (dono, 05/12/2026, "sem estourar orçamentos"): `instagram_selecao.py`
  (`instagram_selecao.yml`, de hora em hora até terminar) confere cada candidato de `instagram_candidatos.json` uma vez pela API
  gratuita da Meta; nota = log10(seguidores) × (vídeos de apreensão dos últimos 30 dias + 0,5 × outros vídeos policiais) (mínimo,
  06/12/2026: 1 de apreensão ou 2 policiais, 5 mil seguidores, post nos últimos 14 dias; o job repete rodadas a cada 15 min); os 100 maiores entram como "imprensa". Limite da Meta: a seleção
  para em 80% do `X-App-Usage`; a coleta lê 15 contas por rodada e segue até 35 enquanto o uso estiver abaixo de 50%
  (`videos_instagram.LOTE_MAX`, `USO_MAX`).
  Legenda com letras trocadas por números ("MAC0NH4", "CR1M3", O cirílico) é lida normal (`videos_instagram.sem_disfarce`, dono 06/12/2026, @tudoemgoianiaa).
- **Pesquisa das melhores notícias (Reels, Stories, pedidos do dono) SEMPRE com as regras do site** (dono, 07/12/2026: "a regra
  é clara! Ler com cuidado, monitorar com cuidado, não passar despercebido"): `node scripts/melhores.js <feed.json> <desde>`
  (peso, celulares, valor do material e relevância lidos do próprio `assets/central.js`; une a mesma notícia de fontes diferentes)
  e conferir CADA alerta (fonte estrangeira, cita exterior, sem estado, balanço, morte) abrindo a notícia antes de indicar.
  Paraguai/Bolívia citados com aduana ou órgão brasileiro (Receita na Ponte da Amizade, Guaíra) é Brasil, sem alerta (dono, 08/12/2026).
  Nunca montar a lista "de cabeça". Erro achado na pesquisa = corrigir a regra do site na hora (+ caso de teste).
  Resumo da semana ("em uma semana", "durante uma semana") e milhares de presos ("14,4 mil pessoas") são balanço
  (`classificar._BALANCO`); "18,7 mil celulares" vale 18,7 mil (`valorMaterial`).
  Pesquisa de 08/12/2026: soma de 3+ ações ("750 kg em três ações durante o fim de semana") e "recorde histórico de apreensões"
  são balanço; resumo que data a apreensão 10+ dias antes ("no dia 30 de outubro") é fato velho, fora do topo
  (`classificar.fato_antigo`); "em Foz do Iguaçu, no Paraná" no resumo vence o estado do veículo, exceto destino/origem
  (`localizar_uf._cidade_com_estado`). Casos em `testes/test_balanco.py`.
  **Conferência automática antes do topo** (dono, 08/12/2026: "como você vai ... não ter mais erros assim"): a data do fato
  também é lida no lide da matéria (`fato_antigo` no trecho); notícia que SOMA apreensões já publicadas uma a uma no mesmo
  estado em 3 dias (título com ações/operações/apreensões/fim de semana) vira balanço (`conferencia.somas_ja_no_site`).
  Cidade+estado só do resumo (no lide a 1ª "cidade, estado" é cidade natal, vara ou placa). **Auditoria diária** gratuita
  (`auditoria.yml`, 07:17): as 10 maiores do dia anterior + sorteadas (30) passam pelas regras (`conferencia.py`); alerta
  achado = regra + caso em `testes/test_conferencia.py`.
  Pesquisa de 09/12/2026: "no período de sete meses" é balanço; "flagrado em 2025" ou "apreendida em novembro" (mês anterior)
  no resumo é fato velho (`classificar._APREENDIDO_EM`); "provenientes do Amazonas" é origem e ESTADO de destino ("viria para o RS")
  não é o local (`localizar_uf.DESTINO`); região pelo gentílico ("oeste catarinense", "interior paulista") dá o estado;
  arma citada sem número ("Fuzil e 230 munições") conta 1 (`estatisticas.quantidades`).
  "Castelo Branco" não é Castelo/ES; cidade no nome do veículo ("Portal da Cidade - Paranavaí") dá o estado (`uf_da_fonte`).
  "Quase uma tonelada" no título e "919 quilos" no resumo: vale o número exato (`resumo_fatos._VAGO`). @bpfron.pmpr (BPFRON/PR)
  no Instagram (dono mandou o vídeo dos 919 kg em Itaipulândia, 09/12/2026).
  Pesquisa de Foz (09/12/2026): "Foz do Jordão" não é "Foz" (`APELIDOS_CIDADE`); presídio de Ciudad del Este/Pedro Juan sem órgão
  brasileiro é exterior mesmo citando o PCC (`classificar._PRESIDIO_FORA`); ficha da página "1 tonelada" perde para o número exato
  do resumo quando o título diz "quase uma tonelada" (`resumo_fatos.preferir_exato`).
  Pedido "notícias de Foz" = só o município de Foz do Iguaçu (Ponte da Amizade, Ponte Tancredo Neves, Três Fronteiras, rio Paraná
  em Foz); região/Oeste só se o dono pedir. "Retêm" (plural) é apreensão; "com R$ 850 mil em dinheiro" no título conta o valor;
  "7 pistolas" + "sete armas" = 7 (`estatisticas.quantidades`).
  "Nova aduana ... tem primeira apreensão" (R$ 1 milhão em contrabando): "primeira/grande/maior apreensão" no título conta o valor
  do material (`MATERIAL_VALOR` em `assets/central.js`, só nas categorias de contrabando/mercadorias).
  "PM ... apreende R$ 394 mil, fuzil e submetralhadora" (dono, 10/12/2026): verbo seguido do R$ é dinheiro apreendido e conta em
  qualquer editoria (`DINHEIRO_DIRETO` em `assets/central.js`, também lido por `scripts/melhores.js`).
  "Homem é preso com R$ 10 milhões em cocaína" + "112 kg da droga" no texto (dono, 10/12/2026: não ia às principais): título com
  UMA droga só faz a quantidade genérica ser dessa droga (`gerar_feed_site.droga_do_titulo`; caso em `testes/test_duplicatas.py`).
  Notícia que só LEMBRA uma apreensão antiga ("Deltan e amigo de Flávio Bolsonaro preso com fuzil podem perder mandatos": fuzil de
  julho) fica no site como fato antigo, sem quantidade do dia e fora do topo (dono, 10/12/2026; à mão: `"bl": true` em `ajustes_manuais.json`).
  Pesquisa das operações (dono, 10/12/2026): "integram operação nacional" no título e "Balanço de 2026" no resumo são balanço
  (`classificar.balanco`, `balanco_resumo`); valor movimentado por lavagem não é material (`"vq": 0` em `ajustes_manuais.json`
  apaga um valor lido errado). Pedido "operações" = só investigação contra grupo (mandados, presos de um grupo, estrutura
  desmontada); abordagem de rotina chamada de "operação" pelo veículo não conta.
  **Corrigir antes de entrar** (dono, 10/12/2026: "Corrija tudo sempre antes de entrar"): apreensão feita por polícia/MP
  estrangeiro dita só no lide ("A polícia boliviana apreendeu...") fica fora (`classificar.exterior_lide`); sigla colada no nome
  do veículo ("CircuitoMT") dá o estado (`uf_da_fonte`); operação com nome junta as matérias do mesmo estado em até 2 dias,
  "Megaoperação X" conta, "Muralha Norte" não é a permanente "Muralha", sem palavra em comum só no mesmo dia e sem cidades
  diferentes; estados diferentes nunca (operação nacional tem uma matéria por estado). Casos em `testes/test_duplicatas.py`
  e `testes/test_balanco.py`.
  "Fundos falsos em carros paraguaios escondiam 260 celulares na Ponte da Amizade" ficava fora do site: "escondia(m)/escondidos",
  "fundo falso", "Ponte da Amizade", "aduana" e "fiscalização" valem como ação (`classificar.ACAO`).
  **Matéria velha com data nova fica fora, para sempre** (dono, 09/12/2026): endereço de site de notícias com ano/mês
  ("/2025/06/") mais de 2 meses antes da data da notícia = matéria antiga (`gerar_feed_site.materia_antiga`). gov.br NÃO entra:
  a PRF publica notícia nova em pasta "/2020/" (conferido: "Publicado em 08/12/2026", 1.540 kg em Patos de Minas).
- **Procurar o vídeo é SEMPRE função do Radar, sem perguntar** (dono, 10/12/2026: "Deve sempre"): toda notícia grande
  sem vídeo é procurada nas contas oficiais (PRF/PF/PM/PC do estado) e no YouTube; conta pedida pelo dono entra em
  `instagram_contas.json` na hora (@g1tocantins). Vídeo do Instagram liga também pela QUANTIDADE (`video_mesmo_fato`): mesmo
  estado, até 2 dias, mesmo material e quantidade ±25% (50+), cidade da notícia na legenda ("1 tonelada" x "uma tonelada de
  drogas" x "1.007 kg", Porto Nacional/TO); outro vídeo do mesmo fato não vira 2ª notícia (`noticias_do_instagram`).
  Casos em `testes/test_video_quantidade.py`.
- **Vídeo do YouTube nos Reels pode** (dono, 09/12/2026): baixar o vídeo do YouTube é permitido quando o fato é real e é o
  da notícia, sempre com o crédito do canal na tela e na legenda (`reels_fotos.yml`, entrada `youtube`). Vídeo genérico do canal não.
- **Nunca "bala(s)"** (dono, 03/12/2026): no texto do Radar, nos Reels e nas legendas, sempre "munição" / "munições".
- Presos: o texto do Radar usa iniciais e idade; **se a fonte original publicou o nome, ele pode ficar** (dono, 26/11/2026)
  — o monitoramento não trata isso como erro. **Foto com rosto pode** (24/11/2026): se o veículo
  original publicou a foto, ela entra como veio (no site e nos Reels); não se esconde nem desfoca rosto.
- Duplicatas: não tolerar. Correções à mão vão em `juiz_decisoes_revisao.json` (valem como veto do grupo);
  padrões viram regra + teste em `testes/test_duplicatas.py`.
  **Junção errada esconde notícias** (dono, 09/12/2026: hotel com R$ 1 milhão e 260 celulares em Foz sumiram do site): a mesma
  foto de divulgação da Receita juntou 86 notícias diferentes (carne, pistolas, cabelo, R$ 1 e 5 milhões) e o auditor juntou
  262 kg de maconha com 260 celulares. Foto parecida/idêntica e auditor não unem títulos de materiais sem nada em comum
  (`materiais_fato`: "drogas" combina com qualquer droga; dinheiro e veículo não contam), nem valores em R$ diferentes, nem
  grupos cujo material/valor da maioria é outro (`titulos_em_conflito`, `grupos_em_conflito`); título com o mesmo valor em
  lugares diferentes (BR-277 x hotel x aduana) não une (`locais_em_conflito`); mesma cidade, até 1 dia, droga de 300 kg+ nos dois
  títulos a até 35% e palavra própria além da cidade em comum UNE sem o juiz ("1,5 tonelada de maconha em Hilux" x "Hilux ... duas
  toneladas de drogas", Cascavel, dono 28/12/2026: a mesma apreensão na 1ª e na 3ª principal; `_mesma_grande_droga`); cocaína/crack/sintéticas
  já a partir de 20 kg ("cerca de 50 kg de cocaína ... no Antares" x "36 quilos de cocaína ... no Antares", Maceió, dono 31/12/2026); valor redondo sozinho ("R$ 1 milhão") só une
  até 2 dias, salvo nome próprio em comum (`_so_redondos`).
- **Notícia com texto na página é indexável** (dono, 27/12/2026: Search Console com 13,3 mil "noindex", entre elas apreensões
  com trecho de ~70%): `indexavel(n, t)` em `api/pagina.js` conta o trecho/texto do lote (`temTexto`); o sitemap usa `COM_TEXTO`,
  preenchido em `escreverLotesNt`. Título em espanhol ("Ecuador: decomisos de cigarrillos...") é exterior (`classificar.em_espanhol`).
- Notícias de Portugal/exterior, páginas que não são notícia e logotipo no lugar de foto ficam fora do site.
  Fato no exterior (México, EUA, Europa...) sem polícia/lugar do Brasil no título: `classificar.exterior` (22/11/2026).
  Veículo estrangeiro em português (Vietnam.vn) ou domínio de país estrangeiro fica fora (`SITES_EXTERIOR`, `_TLD_EXTERIOR`,
  07/12/2026); fato no exterior sem pista no título sai à mão com `"fora": true` em `ajustes_manuais.json`.
  Veículo de Portugal com domínio .com (Record TV Europa) e matéria na seção "/portugal/" do endereço também (07/12/2026:
  Alcobaça de Portugal, 3 t de cocaína da PJ, foi ao topo como Alcobaça/BA; `SITES_PORTUGAL`, `de_portugal`).
  **O que não tem relação com o Brasil não entra no site** (25/11/2026): autoridade estrangeira pela nacionalidade
  ("Marinha francesa", "polícia espanhola", "Guarda Costeira americana") e oceano/mar estrangeiro ("no Pacífico",
  "no Mediterrâneo", "no Caribe") também são exterior; casos de teste em `python classificar.py`.
- **Vídeo oficial do Instagram vira notícia** (01/12/2026): vídeo de conta OFICIAL com apreensão e quantidade que não
  liga a nenhuma notícia do site vira notícia (legenda = fonte primária; capa no release `capas-ig`, sem custo na Vercel;
  `gerar_feed_site.noticias_do_instagram`). Perfil de imprensa só liga vídeo. Legenda sem o verbo no título ("75 quilos de drogas retirados de circulação") vale pela 1ª frase; "meia tonelada" = 500 kg; valor conta só se o título for do material (cigarros, mercadorias, dinheiro, ouro); balanço do mês na legenda fica fora (`_PERIODO_IG`, dono 02/12/2026); conta nacional (PRF, PF) pega o estado pela legenda (`inferir_uf`). Feeds: no máximo 1 acesso por site e 12 ao
  mesmo tempo (`coletar_feeds_estaduais`), sem contornar bloqueio.
- Coletas: `expressa.yml` (feeds → site a cada ~8 min, faixa AGORA atualizada em seguida) e `rapido.yml`
  (complementar: Google, Bing, links, leitura, fotos), em paralelo, 21/11/2026. A faixa AGORA confere
  `agora.json` a cada 30 s.
- **Rodada da coleta expressa em até ~8 min** (01/12/2026): a geração do site levava 12 min por rodada recalculando
  as ~80 mil notícias; `cache_disco.py` guarda em disco (fora do Git, só durante a execução) o resultado de
  `resumo_fatos.extrair` e de `localizar_uf` e só calcula notícia nova ou alterada (11 → 4 min; site idêntico).
  A chave inclui a versão do código: mudou regra, o cache se apaga sozinho.
- **Fronteira primeiro na busca** (01/12/2026, "a fronteira tem as melhores notícias"): toda rodada da coleta
  complementar começa por buscas fixas das últimas 24 h (Foz/Ponte da Amizade, PRF/Receita/PF/DOF nos polos, cigarros e
  mercadorias do Paraguai; `coletor.FRONTEIRA_PRIORIDADE`) e consulta os 20 polos e 20 sites de fronteira (antes 10 e 10).
  Recusa por excesso (429) espera 30 s, sem insistir.
  **Itens diferentes em toda rodada** (dono, 05/12/2026): canetas emagrecedoras (tirzepatida, Mounjaro, Ozempic), celulares,
  cigarros/vapes, eletrônicos, perfumes, pneus, agrotóxicos, bebidas, medicamentos, ouro e afins têm buscas fixas dos últimos
  3 dias (`coletor.ITENS_DIVERSOS`) e entram no filtro (`classificar.MEDIO`, categoria contrabando; casos em `python classificar.py`).
  **Caneta emagrecedora só com ação policial/fiscal** (dono, 09/12/2026, "corrija o filtro das canetas"): a palavra sozinha não basta
  (Anvisa aprova, mercado, Lilly, estudo, opinião, festival de cinema entravam); precisa de apreensão, prisão, operação, PRF/PF/Receita...
  (`MEDIO` + `ACAO`, nunca `FORTE`). Ampliada (dono, 09/12/2026): "investigado por", laboratório/fábrica clandestina, "como agia",
  grupo que roubava também valem como ação.
  "Emagrecedor(es)" e "falsificado(s)" também contam, sempre com ação (dono, 12/12/2026: "Fábrica clandestina de emagrecedores
  falsificados é descoberta no Paraguai; brasileiro tem prisão decretada", g1, ficava fora; o mesmo filtro perdia "PRF encontra 10 mil
  ampolas de emagrecedores", "PF intercepta 800 frascos emagrecedores"); fábrica/laboratório clandestino descoberto não é decisão de juiz.
  Fato em Ciudad del Este/Cidade do Leste, Hernandarias, Presidente Franco ou Minga Guazú que entra no site (ligação com o
  Brasil) é da Fronteira de Foz, logo depois de Foz (dono, 12/12/2026: a fábrica de emagrecedores não aparecia na capa;
  `fronteira.vizinha_foz`, casos em `testes/test_fronteira_paraguai.py`).
  Jogos ilegais (jogo do tigrinho, bets/apostas ilegais, caça-níqueis, jogo do bicho, influenciador preso por lavagem) também
  (dono, 05/12/2026, Operação Luxuriam do DRACO/PB); "jogo" deles não é o do esporte (`classificar._JOGO_ILEGAL`). Notícia lida
  sem trecho nos últimos 30 dias é relida uma vez.
- **Faixa AGORA sempre em dia** (22/11/2026): notícia nova não pode ficar retida. Na fila de leitura
  (`ler_materias.py`) as das últimas 48 h passam à frente de tudo; a coleta expressa lê as das últimas 6 h na
  mesma rodada (`--recentes 6`). `verificar_site.yml` mede o atraso (meta: até ~30 min).
- **Republicação atrasada é duplicata** (22/11/2026): o mesmo fato reescrito dias depois (ex.: O Antagonista
  "Lado OA") vai ao juiz quando repete o valor do título (`duplicatas._mesmo_valor`, até 7 dias).
- **Estado mal lido não esconde duplicata** (24/11/2026): valor distintivo igual no título (R$ 850 mil, 383 tabletes)
  em até 2 dias vai ao juiz mesmo com estados diferentes; nome próprio raro em comum ("Fundeb", "Operação Impacto")
  em até 1 dia, com o mesmo material, também (`duplicatas._mesmo_valor`, `_palavra_rara`). O "mesmo" do juiz une.
- **Custo da Vercel: teto de US$ 20-30/mês** (25/11/2026). Os DADOS do site (feed, agora, anos/, det/) vão para o
  GitHub Pages (`publicar_dados.yml`, chamado pelas coletas expressa e rápida e de hora em hora) e o site os lê de lá
  (`assets/core.js` `buscarDados`, `api/pagina.js` `PAGES`; se o Pages falhar, usa a cópia da Vercel). Desde 01/12/2026
  (Vercel pausou o projeto no teto de gasto) a Vercel SÓ publica quando muda o que ela serve: páginas da raiz, assets/,
  img/, api/, scripts/, vercel.json, package*.json (`DO_SITE` em `scripts/vercel-ignorar.js`); Python, workflows,
  testes, regras e dados nunca publicam.
  **Só as páginas na Vercel** (01/12/2026, armazenamento das publicações chegou a US$ 141): o build
  (`scripts/baixar-dados.js`) põe em public/ só páginas, assets/ e img/ (~6 MB); notícias vêm só do GitHub Pages
  (cópia de reserva na Vercel só com a variável `RADAR_DADOS_NA_VERCEL=1`). Arquivo novo de dados/estado das
  coletas (ex.: `capas_ia.json`, `revisao_titulos.json`) TEM de entrar em `SO_DADOS`, senão cada rodada vira publicação
  (foi o que elevou o gasto a US$ 107 em 24-25/11). Build na máquina padrão (mais barata).
- **Hospedagem na Cloudflare Pages, plano gratuito** (01/12/2026: a Vercel cobrou US$ 108 + US$ 84 e pausou o site).
  Build `node scripts/baixar-dados.js` -> public/ (páginas, assets/, img/, `cloudflare/_headers`, `_redirects`, `404.html`);
  `functions/` são as rotas (antes rewrites do vercel.json) e rodam as funções de api/ sem reescrevê-las
  (`cloudflare/vercel.js` imita req/res da Vercel; localização da visita vem de `request.cf`). `wrangler.toml`:
  `nodejs_compat`. Nunca cadastrar cartão na Cloudflare (sem cartão não há cobrança surpresa).
- **Site no ar nunca fica parado** (24/11/2026): no conflito de gravação entre coletas, grava-se o acervo mesclado
  junto com o site gerado (`acervo.salvar`).
- **Página inicial sem quadro vazio** (22/11/2026): "Em alta" sem matéria repercutida hoje não aparece.
- **Foto sem marca d'água nem nome de jornal** (24/11/2026): `marcas_dagua.py` aprende onde cada veículo
  carimba a marca (bordas repetidas nos mesmos pixels em fotos diferentes) e confere as fotos (`img_marca`).
  A versão exibida troca a foto carimbada pela foto limpa de outra fonte da mesma notícia
  (`duplicatas.agrupar`); sem foto limpa, fica sem foto (`sf`: o site não busca a foto original). Rotina
  `marcas_dagua.yml` (a cada 6 h); testes em `testes/test_marcas_dagua.py`. Veículo de divisa
  (campo `fronteira` em fontes.json, sem estado) não aprende estado (`localizar_uf.ufs_aprendidas`).
- **IA paga DESLIGADA** (dono, 31/12/2026: "Não deixe gastar mais nada"): tetos zerados em `capas_ia.py`, `revisar_titulos.py` e
  `juiz_duplicatas.py` (o juiz próprio gratuito assume). Nada da Anthropic é usado até o dono pedir de novo.
- **Sempre o melhor que for GRATUITO** (dono, 01/12/2026): antes de usar serviço, hospedagem ou ferramenta paga, usar a
  opção gratuita equivalente (GitHub Actions/Pages, Cloudflare Pages plano grátis). Só propor algo pago se não houver
  opção gratuita, avisando o custo ANTES. Nunca cadastrar cartão em serviço novo.
- **Ranking "Maiores apreensões do ano"** (dono, 02/12/2026: site como referência de consulta): `/maiores-apreensoes/AAAA[/UF]`
  (`paginaMaiores` em `api/pagina.js`; rota em `functions/maiores-apreensoes/`; no sitemap o ano corrente e os 27 estados;
  candidatos em `anos/ranking.json`, gerado por `scripts/baixar-dados.js`: a função nunca carrega o ano inteiro).
  Cocaína, maconha e skunk, crack, fuzis, armas e munições, 10 de cada. Só entra o fato do dia com o material, o verbo da
  apreensão e a quantidade NO TÍTULO, no Brasil (estado ou rodovia); balanço, desdobramento, morte, destruição, peças e
  armas brancas ficam fora (`FORA_RANKING`). O mesmo fato conta uma vez (quantidade ±5%: 7 dias no mesmo estado, 36 h entre estados).
- **Páginas do servidor guardadas na borda** (02/12/2026, Search Console: "o host teve problemas", rastreamento caiu de ~8 mil
  para ~1,5 mil por dia e as aparições no Google caíram junto): resposta de função não entra sozinha no cache da Cloudflare,
  então `cloudflare/vercel.js` (`rodar`) guarda na Cache API todo GET 200 com `s-maxage` e devolve a cópia nas visitas seguintes.
  Página nova de função TEM de mandar `s-maxage` para ficar rápida.
- **Cloudflare grátis = 10 ms de processamento por acesso** (02/12/2026: e-mail "Workers CPU limit exceeded", 1.000+
  falhas/dia; NUNCA fazer upgrade). Função nunca lê o feed inteiro: estado, cidade, categoria, relatórios, ranking e
  sitemaps são montados em `scripts/baixar-dados.js` (`montarPaginasProntas`, publicados no GitHub Pages em `html/`) e a
  função só repassa; a notícia lê só `nt/<i % 2048>.json` (`escreverLotesNt`: entrada, campos completos e 4 relacionadas;
  substitui `det/`; o leitor do site usa o mesmo lote). Na Cloudflare não se lê a matéria original na hora (`NO_WORKER`).
  Página nova de função: montar pronta no build, nunca carregar `feed.json` na função.
- **Código novo chega na hora ao celular** (02/12/2026: a capa no celular ficou com o código velho; a Cloudflare manda o
  navegador guardar assets/ por 4 h, acima do `max-age=0` do `_headers`). A publicação põe `?v=<hash dos assets>` em todo
  JS/CSS das páginas, nos imports entre módulos e em `api/pagina.js` (`versionarAssets` em `scripts/baixar-dados.js`,
  `api/versao-assets.js`). Asset novo referenciado de outro jeito TEM de entrar nessa troca.
