#!/usr/bin/env python3
"""Classificação automática: a notícia é de apreensão? De qual tipo?

Regras próprias, decididas pelo título (a manchete diz do que trata a
matéria) e, se o título não bastar para o tipo, pelo início do resumo/texto.
Não usa a classificação do coletor antigo, que errava muito.

Relevância (sem revisão manual):
- FORTE no título (apreende, cocaína, fuzil, contrabando...): entra;
- MÉDIO (tráfico, armas, operação, mandados...) junto de um verbo de ação
  policial (prende, cumpre, deflagra...) e sem assunto alheio (morte sem
  apreensão, clima, política, esporte): entra;
- o resto fica fora do site (continua guardado no acervo).
"""
import re

CATEGORIAS = [
    'Drogas e entorpecentes', 'Armas e munições', 'Contrabando e descaminho', 'Veículos',
    'Dinheiro e valores', 'Crimes ambientais', 'Medicamentos e produtos',
    'Operações patrimoniais', 'Outras apreensões',
]
REGRAS = [re.compile(r, re.I) for r in [
    # 0 drogas
    r'\bdrogas?\b|tr[aá]fico de drogas|\btraficantes?\b|\btr[aá]fico\b(?! de (?:animais|pessoas|armas|influ[eê]ncia|[oó]rg[ãa]os))|'
    r'coca[ií]na|folhas? de coca|maconha|entorpecent|\bcrack\b|haxixe|skunk|cannabis|ecstasy|\blsd\b|pasta base|'
    r'\bpinos?\b|papelotes?|tabletes?|lança-perfume|\bk9\b|metanfetamina|\bmdma\b|sint[ée]tic[oa]s?\b',
    # 1 armas
    r'\barmas?\b|armamentos?|fuzil|fuzis|pistolas?|rev[oó]lver|rev[oó]lveres|\bmuni[çc][ãaõo]|cartuchos?|'
    r'explosiv|espingardas?|carabinas?|metralhadoras?|submetralhadora|granadas?|simulacros?',
    # 2 contrabando
    r'contraband|descaminho|cigarros?(?! eletr)|cigarros? eletr[ôo]nicos?|vapes?\b|aduan|'
    r'mercadorias? (?:irregular|il[ií]cit|estrangeir|sem nota)|sem nota fiscal|vinhos?\b|eletr[ôo]nicos? (?:importad|estrangeir)|'
    r'pneus (?:importad|contraband)|agrot[oó]xicos? (?:contraband|il[ei]g)|celulares|smartphones?|iphones?|'
    r'eletr[ôo]nicos|notebooks?|tablets?|perfumes?|drones?\b|brinquedos|whisk(?:y|ies)|rel[óo]gios',
    # 3 veículos
    r've[ií]culos?|\bcarros?\b|caminh[ãa]o|caminh[õo]es|carretas?|motocicletas?|\bmotos?\b|caminhonetes?|'
    r'embarca[çc]|lanchas?|aeronaves?|avi[ãa]o|avi[õo]es|helic[oó]ptero|desmanche|clonad|adulterad',
    # 4 dinheiro
    r'dinheiro|em esp[ée]cie|\bouro\b|joias|numer[aá]rio|d[oó]lares|\beuros\b|\bpix\b|criptomoeda|bitcoin',
    # 5 ambiental
    r'ambient|madeira|animais silvestres|aves silvestres|p[áa]ssaros|pesca (?:ilegal|predat)|pescado|'
    r'garimpo|merc[uú]rio|min[eé]rio|desmatamento|\bca[çc]a\b|ca[çc]ador|jabutis?|tartarugas?|carv[ãa]o|'
    r'palmito|queimada criminosa|extra[çc][ãa]o ilegal|dragas?\b|balsas? de garimpo|\brinhas?\b',
    # 6 medicamentos e produtos
    r'medicamento|rem[eé]dio|anabolizante|falsificad|canetas? emagrecedoras?|emagrecedor(?:es)?\b|tirzepatida|semaglutida|'
    r'ozempic|mounjaro|ampolas|cosm[ée]ticos?|bebidas? (?:falsificad|adulterad)|produtos? (?:falsificad|pirata|sem registro)|'
    r'pirataria|piratas?\b|alimentos? (?:impr[óo]pri|vencid|estragad)|carne (?:impr[óo]pria|clandestina)',
    # 7 patrimonial
    r'bloqueio de bens|bloqueia(?:m)? (?:bens|r\$|contas)|sequestro de bens|lavagem de dinheiro|'
    r'bens (?:apreendidos|bloqueados)|im[óo]veis (?:sequestrad|bloquead)|patrim[ôo]nio',
    # 8 outras
    r'apreens|apreend|confisc|retid',
]]

FORTE = re.compile(
    r'apreen|apreend|confisc|coca[ií]n|maconha|\bcrack\b|haxixe|skunk|entorpecent|pasta base|ecstasy|'
    r'fuzil|fuzis|\bmuni[çc][ãaõo]|pistolas?\b|rev[oó]lver|armas? de fogo|arsenal|contraband|descaminho|'
    r'tr[aá]fico de drogas|lavagem de dinheiro|bloqueio de bens|sequestro de bens|garimpo ilegal|'
    r'desmanche|ponto de (?:venda de drogas|tr[aá]fico)|boca de fumo|estufa de maconha|p[ée]s de maconha|'
    r'tabletes|papelotes|pinos de|(?:encontr|localiz|achad|flagr)\w* (?:\w+ )?(?:armas?|drogas?|fuzil|fuzis|muni[çc](?:[ãa]o|[õo]es))|'
    # 01/12/2026: "caminhão com 65 mil maços de cigarros", "160 kg de folhas de coca", "porte ilegal de arma" ficavam fora.
    r'ma[çc]os de cigarros?|caixas de cigarros?|pacotes de cigarros?|folhas? de coca|porte ilegal de armas?', re.I)
MEDIO = re.compile(
    r'tr[aá]fic|\bdrogas?\b|\barmas?\b|armament|opera[çc][ãa]o|mandados?|flagrante|fac[çc][ãa]o|quadrilha|'
    r'organiza[çc][ãa]o criminosa|cigarros?|medicamentos?|anabolizante|madeira|pescado|animais silvestres|'
    r'garimpo|merc[uú]rio|ve[ií]culos? (?:roubad|furtad|clonad|adulterad)|receptação|explosiv|'
    r'mercadorias?|\bouro\b|dinheiro|'
    # Itens diferentes (dono, 05/12/2026: canetas emagrecedoras, celulares, cigarros, eletrônicos e afins sempre na coleta).
    r'celulares|smartphones?|iphones?|eletr[ôo]nicos?|notebooks?|tablets?|drones?|vapes?\b|pods?\b|perfumes?|'
    # Caneta emagrecedora só com ação policial/fiscal (09/12/2026: "Anvisa aprova duas novas canetas", "Lilly revisa
    # projeções", "Mercado de canetas entra em nova fase" e festival de cinema entravam pela palavra sozinha).
    r'canetas? emagrecedoras?|retatrutida|'
    # Dono, 12/12/2026: "Fábrica clandestina de emagrecedores falsificados é descoberta no Paraguai; brasileiro tem prisão
    # decretada" (g1, destino Brasil) ficava fora: emagrecedor(es) e remédio falsificado contam, sempre com ação.
    r'emagrecedor(?:es)?\b|falsificad[oa]s?\b|'
    r'pneus|agrot[óo]xicos?|tirzepatida|semaglutida|mounjaro|ozempic|bebidas|whisk(?:y|ies)|brinquedos|'
    r'roupas|t[êe]nis\b|rel[óo]gios|joias|cosm[ée]ticos|'
    r'tigrinho|bets? ilega|apostas? ilega|jogos? (?:de azar|ilega)|ca[çc]a-n[íi]queis|jogo do bicho|cassino clandestino|rifas? ilega', re.I)
ACAO = re.compile(
    r'combat|\bpren(?:de|dem|deu|deram)\b|\bpres[oa]s?\b|\bpris[ãa]o|\bpris[õo]es|\bdetid|cumpr|deflagr|desarticul|'
    r'flagr|captur|apreend|apreens|\bfecha\b|\bfecham\b|desmont|estour|intercept|localiz|encontr|recuper(?!a[çc][ãa]o d[aoe] (?:Amaz|flores|[áa]rea|mata|bioma|solo|nascente|rio))|'
    r'\bpega\b|\bpegam\b|\bflagra\b|\bbloque|\bretira de circula|\bincinera|\bdestr[oó]i|erradic|'
    r'opera[çc][ãa]o|abordag|eram fabricad|fabricad[oa]s em meio|'
    # Dono, 09/12/2026 ("amplie a regra"): investigação, laboratório clandestino e grupo de roubo também são caso de polícia.
    # Dono, 09/12/2026: "Fundos falsos em carros paraguaios escondiam 260 celulares na Ponte da Amizade" ficava fora.
    r'escondi(?:a|am|d[oa]s?)\b|fundos? falsos?|Ponte da Amizade|aduana|fiscaliza[çc]|'
    r'investigad[oa]s? por|laborat[óo]rio clandestino|f[áa]brica clandestina|como agia|\broub(?:ava|avam|aram|ou)\b|\bPRF\b|\bPF\b|\bPM\b|\bPC\b|Pol[ií]cia|Receita Federal|Ibama|Gaeco|FICCO|BOPE|Rotam|Denarc', re.I)
# Assuntos que não são apreensão (quando não há termo FORTE no título).
ALHEIO = re.compile(
    r'\bmorr(?:e|em|eu|eram)\b|\bmort[oa]s?\b|assassinad|assassinato|homic[ií]dio|feminic[ií]dio|esfaquead|facadas|'
    r'baleado|atropel|acidente|afogad|desaparecid|sequestrad[oa]\b|estupro|abuso sexual|pornografia|'
    r'tempestade|chuvas?\b|previs[ãa]o do tempo|clima\b|temperatura|calor|frio\b|'
    r'elei[çc]|candidat|vereador|prefeit[oa]|deputad|senador|governador|ministro|\bSTF\b|\bSTJ\b|projeto de lei|'
    r'maioridade penal|\bprojeto\b|\bPEC\b|pesquisa|levantamento|estudo|ranking|[íi]ndice|aumentam|diminuem|cresce|caem\b|'
    r'futebol|campeonato|\bjogo\b|torcida|show\b|festival|concurso|vestibular|\benem\b|vagas|edital|licita[çc]|'
    r'inaugura|cerim[ôo]nia|homenag|formatura|curso|palestra|f[óo]rum|semin[áa]rio|centro cultural|'
    r'golpe|estelionato|fraude|furto de celular|briga|discuss[ãa]o|viol[êe]ncia dom[ée]stica|maria da penha',
    re.I)


# "Apreensão" no sentido de preocupação ("agenda econômica gera apreensão no mercado", "clima de
# apreensão", "apreensivos"): não é apreensão policial. Pedido do dono do site, 21/11/2026: não entra.
_APREENSAO_SENTIMENTO = re.compile(
    r'(?:\b(?:gera|geram|gerou|gerando|causa|causam|causou|causando|provoca|provocam|provocou|desperta|despertam|'
    r'despertou|traz|trazem|trouxe|aumenta|aumentou|eleva|elevou|cria|criou|há|houve|clima|momentos?|dias?|horas?|'
    r'noite|madrugada|tens[ãa]o|medo|expectativa|misto|sensa[çc][ãa]o|onda|ar|preocupa[çc][ãa]o|ansiedade|'
    r'sob|em meio [àa]|entre)\s+(?:de\s+|e\s+|a\s+|muita\s+|grande\s+|forte\s+)?apreens[ãa]o\b(?!\s+(?:de|da|do|das|dos|recorde)\b))'
    r'|\bapreens[ãa]o\s+(?:no|na|nos|nas|do|da|dos|das|entre|em)\s+(?:o\s+|a\s+)?(?:mercados?(?!\s+municipal)|bolsas?|investidores|'
    r'setor|agro|produtores|empres[aá]rios|moradores|pais|torcedores|torcida|familiares|fam[ií]lias|comunidade|popula[çc][ãa]o|'
    r'servidores|eleitores|governo|planalto|congresso|câmara|oposi[çc][ãa]o|aliados)\b'
    r'|(?<!busca e )\bapreens[ãa]o\s+(?:sobre|quanto|diante)\b|\bapreensiv[oa]s?\b'
    # Preocupação dita por alguém (23/11/2026: "Comércio estima crescimento..., mas ressalta apreensão").
    r'|\b(?:ressalta|ressaltam|ressaltou|demonstra|demonstram|demonstrou|manifesta|manifestam|manifestou|expressa|expressam|'
    r'expressou|relata|relatam|relatou|admite|admitem|admitiu|vive|vivem|viveu|vê|veem|viu|acompanha|acompanham|'
    r'acompanhou|observa|observam)\s+(?:com\s+)?(?:certa\s+|muita\s+|grande\s+)?apreens[ãa]o\b(?!\s+(?:de|da|do|das|dos|judicial|policial)\b)', re.I)


def apreensao_sentimento(titulo):
    """Título em que "apreensão" é preocupação, sem outro termo forte de apreensão policial."""
    if not _APREENSAO_SENTIMENTO.search(titulo):
        return False
    return not FORTE.search(_APREENSAO_SENTIMENTO.sub(' ', titulo))


# Aviso fúnebre (funerária comunica falecimento, nota de pesar, velório, missa de sétimo dia) nunca
# entra no site, mesmo com palavra parecida com apreensão. Pedido do dono do site, 21/11/2026.
# Ação policial ligada a isso (Operação Luctus: venda de dados de óbitos a funerárias; prisão
# durante velório) continua entrando.
_FUNEBRE = re.compile(r'funer[áa]rias?|falecimento|nota de pesar|com (?:profundo )?pesar|vel[óo]rio|sepultamento|'
                      r'missa de (?:s[ée]timo|7º?) dia|obitu[áa]rio|in memoriam|descanse em paz', re.I)
_ACAO_POLICIAL = re.compile(r'opera[çc][ãa]o|\bpren(?:de|dem|deu)|\bpres[oa]s?\b|pris[ãa]o|pol[íi]cia|investig|esquema|'
                            r'tr[aá]fico|apreend|\bPF\b|\bPM\b|\bPRF\b|Gaeco|mandados?', re.I)


def aviso_funebre(titulo):
    return bool(_FUNEBRE.search(titulo) and not _ACAO_POLICIAL.search(titulo))


# Busca sem apreensão ("nenhum entorpecente foi localizado", "nada foi encontrado"): não é apreensão.
# Caso real (21/11/2026): virou manchete porque o texto citava 176 kg de uma apreensão ANTERIOR.
_SEM_APREENSAO = re.compile(
    r"\b(?:nenhum|nenhuma)\s+(?:\w+\s+){0,2}?(?:droga|entorpecente|arma|material|il[ií]cito|objeto|subst[âa]ncia|muni[çc][ãa]o)s?\b"
    r"[^.]{0,40}?(?:localizad|encontrad|apreendid|achad)\w*"
    r"|\bnada\s+(?:de\s+il[ií]cito\s+)?(?:foi|é)\s+(?:localizad|encontrad|apreendid|achad)\w*"
    r"|\bsem\s+(?:encontrar|localizar|apreender)\s+(?:nada|drogas?|armas?)\b"
    r"|\bn[ãa]o\s+(?:foi|foram)\s+(?:localizad|encontrad|apreendid)\w*\s+(?:nenhum|nenhuma|nada|drogas?|armas?|entorpecentes?)", re.I)


def sem_apreensao(titulo):
    return bool(_SEM_APREENSAO.search(titulo))


# Fato no exterior (22/11/2026: prisão do "Chapo Isidro" no México entrava na faixa AGORA): fica fora do
# site, a não ser que o título cite polícia, órgão ou lugar do Brasil ("PF prende mexicano em Guarulhos").
_EXTERIOR = re.compile(
    r"\bM[ée]xico\b|\bmexican[oa]s?\b|\bSinaloa\b|\bJalisco\b|\bEl Chapo\b|\bChapo Isidro\b|\bFBI\b|\bDEA\b"
    r"|\b(?:nos|nas)\s+(?:Estados Unidos|EUA)\b"
    r"|\b(?:na|em)\s+(?:Col[ôo]mbia|Venezuela|Argentina|Bol[ií]via|Espanha|It[áa]lia|Holanda|B[ée]lgica|França|Alemanha|China|Europa"
    r"|Austr[áa]lia|Inglaterra|Rússia|Ucr[âa]nia|Israel|Gaza|[ÁA]frica)\b"
    r"|\b(?:no|em)\s+(?:Equador|Peru|Chile|Uruguai|Jap[ãa]o|Reino Unido|Haiti|Panam[áa])\b"
    # cidades estrangeiras (24/11/2026: "...apreendida em Londres" entrou na página inicial)
    r"|\b(?:em|na|no|de)\s+(?:Londres|Paris|Madri|Lisboa|Roma|Mil[ãa]o|Amsterd[ãa]|Roterd[ãa]|Antu[ée]rpia|Berlim"
    r"|Nova York|Miami|Los Angeles|Toronto|Buenos Aires|Montevid[ée]u|Assun[çc][ãa]o|Bogot[áa]|Medell[ií]n|Lima(?! Duarte)"
    r"|Santiago do Chile|Caracas|Cidade do M[ée]xico|T[óo]quio|Pequim|Dubai)\b"
    # país estrangeiro como sujeito da frase ("Por que a China arrisca...", "O Irã está..."), 22/11/2026;
    # "com a Bolívia" / "a Europa" como destino não contam.
    r"|(?:^|\bque\s+|:\s*)(?:a|o)\s+(?:China|R[úu]ssia|Coreia do Norte|Ucr[âa]nia|Venezuela|Col[ôo]mbia|Argentina"
    r"|Bol[ií]via|EUA|Estados Unidos|Europa|Israel|Ir[ãa])\b"
    # Autoridade estrangeira pela nacionalidade e oceano/mar estrangeiro (25/11/2026: "Marinha francesa apreende
    # 3,3 toneladas de metanfetamina num petroleiro no Pacífico" entrou como Piauí). O que não tem relação com o
    # Brasil não entra no site (dono, 25/11/2026). Paraguai fica de fora desta lista (fronteira com o Paraná).
    r"|\b(?:Marinha|Pol[ií]cia|Guarda Costeira|Guarda Civil|Guarda Nacional|Ex[ée]rcito|For[çc]as Armadas|Alf[âa]ndega"
    r"|Autoridades|Justi[çc]a|Governo|Procuradoria|Ministério Público)\s+(?:\w+\s+)?(?:frances|espanhol|american|norte-american"
    r"|estadunidense|colombian|venezuelan|argentin|bolivian|peruan|equatorian|chilen|uruguai|mexican|portugues|italian"
    r"|alem[ãa]|holandes|neerlandes|belga|brit[âa]nic|ingles|australian|chines|japones|russ|ucranian|indian|filipin"
    r"|marroquin|nigerian|sul-african|canadense|hondurenh|guatemalt|costarriquenh|panamenh|dominican|haitian|turc"
    r"|grega|grego|irlandes|escoces|sueca|sueco|norueguês|norueguesa|dinamarques)\w*"
    r"|\b(?:no|do|pelo|nas águas do)\s+(?:Oceano\s+)?(?:Pac[ií]fico|Mediterr[âa]neo|Caribe|Mar do Norte|Mar Negro"
    r"|Mar Vermelho|Mar B[áa]ltico|Golfo do M[ée]xico|[ÍI]ndico)\b"
    # País estrangeiro abrindo o título, sem artigo ("Irã cobra US$ 290 bilhões dos EUA... e diz ter apreendido
    # navios", 25/11/2026). Paraguai e Bolívia ficam de fora (fronteira).
    r"|^(?:Ir[ãa]|Iraque|Israel|EUA|Estados Unidos|China|R[úu]ssia|Ucr[âa]nia|Coreia do Norte|Coreia do Sul|Venezuela"
    r"|Col[ôo]mbia|Argentina|Equador|Peru|Chile|M[ée]xico|Fran[çc]a|Espanha|It[áa]lia|Alemanha|Reino Unido|Portugal"
    r"|Jap[ãa]o|[ÍI]ndia|Turquia|Ar[áa]bia Saudita|Gaza|Hamas|Hezbollah|Taliban|Otan|ONU)\b", re.I)
_BRASIL = re.compile(
    r"\b(?:Brasil|brasileir\w*|PF|PRF|PM\w*|PC\w*|Pol[ií]cia (?:Federal|Rodovi[áa]ria|Civil|Militar|Penal)|Receita Federal|RFB"
    r"|Brigada Militar|Gaeco|FICCO|BPFron|DOF|Gefron|Ibama|Marinha do Brasil|Ex[ée]rcito Brasileiro|BR-\d+|aeroporto de"
    r"|Acre|Alagoas|Amap[áa]|Amazonas|Bahia|Cear[áa]|Distrito Federal|Esp[ií]rito Santo|Goi[áa]s|Maranh[ãa]o|Mato Grosso"
    r"|Minas Gerais|Par[áa]|Para[ií]ba|Paran[áa]|Pernambuco|Piau[ií]|Rio de Janeiro|Rio Grande|Rond[ôo]nia|Roraima"
    r"|Santa Catarina|S[ãa]o Paulo|Sergipe|Tocantins|Foz do Igua[çc]u|Guarulhos|Santos|Paranagu[áa]|Manaus|Bel[ée]m"
    r"|Fortaleza|Recife|Salvador|Curitiba|Porto Alegre|Florian[óo]polis|Campo Grande|Cuiab[áa]|Goi[âa]nia|Bras[ií]lia"
    r"|BH|Belo Horizonte|CV|PCC|Comando Vermelho|Amaz[ôo]nia)\b", re.I)


# Presídio/cadeia do outro lado da fronteira (09/12/2026, pesquisa de Foz: "Revista em presídio de Ciudad del Este apreende
# objetos proibidos em setores ligados ao PCC" entrou por citar o PCC): ação paraguaia/boliviana sem órgão brasileiro é exterior.
_CIDADE_VIZINHA = (r"(?:Ciudad del Este|Pedro Juan Caballero|Salto del Guair[áa]|Capit[áa]n Bado|Hernandarias|Presidente Franco"
                   r"|Puerto Quijarro|Puerto Su[áa]rez|Cobija|Tacumbú|Assun[çc][ãa]o)")
_PRESIDIO_FORA = re.compile(r"\b(?:pres[íi]dio|penitenci[áa]ria|c[áa]rcel|cadeia|pris[ãa]o)\s+(?:regional\s+|nacional\s+)?(?:de|em|da)\s+"
                            + _CIDADE_VIZINHA + r"\b", re.I)
_ORGAO_BR = re.compile(r"\b(?:PF|PRF|Pol[ií]cia (?:Federal|Rodovi[áa]ria Federal|Civil|Militar)|Receita Federal|BPFron|DOF|FICCO|Gaeco"
                       r"|brasileir\w*)\b", re.I)


# Apreensão feita por polícia estrangeira, dita só no lide (dono, 10/12/2026: "A polícia boliviana apreendeu armas, carros de
# alto padrão e uma cadeira de rodas" no resgate do "Pablo Escobar de Goiás" entrou como apreensão em GO).
_LIDE_EXTERIOR = re.compile(r'^\W*(?:\w+\s*[-–—:]\s*)?(?:a|as|o|os)?\s*(?:pol[íi]cias?|autoridades|for[çc]as?(?: de seguran[çc]a)?|ex[ée]rcito|'
                            r'marinha|guarda(?: nacional)?|promotoria|minist[ée]rio p[úu]blico)\s+(?:nacional\s+)?(?:da\s+|do\s+)?'
                            r'(?:bolivian[oa]s?|paraguai[oa]s?|argentin[oa]s?|peruan[oa]s?|colombian[oa]s?|venezuelan[oa]s?|uruguai[oa]s?|'
                            r'chilen[oa]s?|equatorian[oa]s?|Bol[íi]via|Paraguai|Argentina|Peru|Col[ôo]mbia|Venezuela|Uruguai|Chile)\b', re.I)


def exterior_lide(titulo, lide):
    return bool(_LIDE_EXTERIOR.search(str(lide or '')[:200])) and not _ORGAO_BR.search(titulo or '')


# Título em espanhol (dono, 27/12/2026: "Ecuador: decomisos de cigarrillos y cerveza colombiana de contrabando", Prensa
# Mercosur, ia ao site e ao Google): palavras que não existem em português. Notícia em espanhol é do exterior.
_ESPANHOL = re.compile(r'\b(?:decomis\w*|incaut\w*|cigarrillos?|cerveza|polic[íi]a nacional paraguaya|ecuador|'
                       r'detenid[oa]s|aprehendid[oa]s|aprehensi[óo]n|droga[s]? incautada|marihuana|coca[íi]na incautada|'
                       r'sin registro|facturas|kilos de droga en|y|del|los|las)\b', re.I)


def em_espanhol(titulo):
    palavras = _ESPANHOL.findall(titulo or '')
    fortes = [p for p in palavras if p.lower() not in ('y', 'del', 'los', 'las')]
    return bool(fortes) and len(palavras) >= 2


def exterior(titulo):
    if em_espanhol(titulo) and not _ORGAO_BR.search(titulo):
        return True
    if _PRESIDIO_FORA.search(titulo) and not _ORGAO_BR.search(titulo):
        return True
    return bool(_EXTERIOR.search(titulo)) and not _BRASIL.search(titulo)


# Debate eleitoral/jurídico que só cita arma ("O TSE e a fronteira do fuzil: quem o artigo 17...", 26/11/2026):
# sem verbo de apreensão no título, não é notícia de apreensão.
_DEBATE = re.compile(r'\bTSE\b|Tribunal Superior Eleitoral|\belei[çc](?:ão|ões)\b|eleitoral|\bartigo \d+', re.I)
_APREENDE = re.compile(r'apreend|apreens|confisc|\bpren(?:de|dem|deu)\b|\bpres[oa]s?\b|\bpris(?:ão|ões)\b|'
                       r'\bopera[çc](?:ão|ões)\b|deflagra|flagrante|cumpre mandado', re.I)


# Balanço de período (dono, 01/12/2026: "Acre apreende 1,1 tonelada... entre janeiro e novembro" e "BPA atinge 300 armas"
# subiam ao topo como apreensão do dia): a notícia continua no site, mas sem quantidade do dia e fora dos destaques.
_BALANCO = re.compile(
    r'\b(?:entre \d{1,2}º? e \d{1,2} de (?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|entre (?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b'
    # 28/12/2026: "Operação Cerco termina com 82 adultos presos ... 383 quilos" (soma das ações do mês, já publicadas uma a uma).
    r'|opera[çc][ãa]o \w+(?: \w+)? (?:termina|encerra|chega ao fim)\w* com \d{2,} (?:adultos |pessoas |suspeitos )?(?:presos|pris[õo]es)'
    # 30/12/2026: "DRACCO fecha 2026 com 599 prisões e 1,6 tonelada"; "Quase 12 vezes mais: valor de canetas ... dispara e chega a R$ 111 milhões".
    r'|\bfecha (?:o ano(?: de)? )?20\d\d com|\bfecha o ano com|\b\d+ vezes mais\b|\bdispara e chega a'
    r'|desde (?:o in[íi]cio d[oe]|janeiro)|ao longo d[oe] (?:ano|m[êe]s|semestre)|no acumulado|acumulad[oa]s? (?:em|no|do|de)'
    r'|balan[çc]o|integra\w* (?:a |uma )?opera[çc][ãa]o nacional|atinge (?:a marca de )?\d|registra \d[\d.]* ocorr|em \d+ (?:dias|meses) de opera|resultados? d[ao] opera[çc][ãa]o'
    r'|neste ano|este ano|no ano de|no primeiro semestre|no segundo semestre|(?:em|no) 20\d\d\b'
    # 01/12/2026: "1,1 tonelada em dez meses de 2026" subia ao topo.
    r'|em (?:\d+|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze) (?:semanas|meses|anos)\b'
    r'|(?:meses|semestre|trimestre) de 20\d\d'
    # 07/12/2026: "PRF apreende 430 toneladas de drogas e detém 14,4 mil pessoas em operações em rodovias federais" e
    # "Presídios têm 1.551 celulares bloqueados em uma semana" iam ao topo como apreensão do dia.
    r'|(?:em|durante|n?a) (?:uma|1|[úu]ltima) semana\b|\b\d[\d.,]* mil (?:pessoas|pres[oa]s|detid[oa]s|pris[õo]es)\b'
    # 08/12/2026 (pesquisa das melhores): "750 kg em três ações durante o fim de semana" somava três apreensões já no
    # site e ia ao topo (duas ações na mesma noite seguem fato do dia); "recorde histórico de apreensões" e "marco histórico" são o balanço do ano.
    r'|em (?:tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|[3-9]|\d\d+) (?:a[çc][õo]es|opera[çc][õo]es|abordagens|ocorr[êe]ncias)\b'
    r'|recorde (?:hist[óo]rico )?de apreens|marco hist[óo]rico'
    # 09/12/2026: "Operações da PRF apreendem 430 toneladas de drogas nas rodovias federais, no período de sete meses".
    r'|(?:no|num|em um|durante o|ao longo do) per[íi]odo de (?:\d+|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze) (?:dias|semanas|meses|anos)\b)', re.I)


def balanco(titulo):
    return bool(_BALANCO.search(titulo or ''))


# Resumo que se apresenta como balanço do ano (dono, 10/12/2026: "FICCO/Campinas desarticula ... 240 prisões" era o
# "Balanço de 2026 da FICCO" e ia ao topo como apreensão do dia).
_BALANCO_RESUMO = re.compile(r'\bbalan[çc]o (?:de|do ano de|anual de) 20\d\d\b', re.I)


def balanco_resumo(resumo):
    return bool(_BALANCO_RESUMO.search(str(resumo or '')[:250]))


_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro',
          'novembro', 'dezembro']
_DIA_MES = re.compile(r'\b(?:no|n[oa] dia|em|desde)\s+(?:o dia\s+)?(\d{1,2})(?:º)?\s+de\s+(' + '|'.join(_MESES).replace('ç', '[çc]')
                      + r')\b', re.I)


_APREENDIDO_EM = re.compile(r'\b(?:apreendid|flagrad|encontrad|interceptad|localizad|recolhid)[oa]s?\s+(?:em|no m[êe]s de)\s+'
                           r'(20\d\d|' + '|'.join(_MESES).replace('ç', '[çc]') + r')\b', re.I)


def fato_antigo(resumo, data, dias=10):
    """Resumo que data a apreensão 10+ dias antes da publicação ("no dia 30 de outubro") fala de um fato velho
    (08/12/2026: "4,4 toneladas de cocaína em operação histórica em SC", publicado em 08/12 sobre a apreensão de
    30/10, foi ao 1º lugar do topo). A notícia fica no site, fora dos destaques e sem quantidade do dia."""
    import datetime as dt
    try:
        pub = dt.date.fromisoformat(str(data or '')[:10])
    except ValueError:
        return False
    texto = str(resumo or '')[:400]
    # "monomotor flagrado em 2025", "carga ... apreendida em novembro" (09/12/2026: o avião de 2025 que virou aeronave
    # da PMSC e a operação sobre a carga de novembro iam ao topo como apreensão do dia).
    for m in _APREENDIDO_EM.finditer(texto):
        quando = m.group(1).lower().replace('ç', 'c')
        if quando.isdigit():
            if int(quando) < pub.year:
                return True
        else:
            # Mês anterior ao da publicação; nos 4 primeiros dias do mês, "em novembro" pode ser de 10 dias atrás ou menos.
            mes = [x.replace('ç', 'c') for x in _MESES].index(quando) + 1
            if mes != pub.month and pub.day >= 5:
                return True
    for m in _DIA_MES.finditer(texto):
        mes = _MESES.index(m.group(2).lower().replace('c', 'ç') if m.group(2).lower() == 'marco' else m.group(2).lower()) + 1
        for ano in (pub.year, pub.year - 1):
            try:
                quando = dt.date(ano, mes, int(m.group(1)))
            except ValueError:
                break
            if quando <= pub:
                if (pub - quando).days >= dias:
                    return True
                break
    return False


# Justiça (dono, 01/12/2026: "notícias de STF e STJ e órgãos judiciais que falam de julgamentos não interessam"): tribunal,
# julgamento, condenação, recurso, habeas corpus, denúncia... só entram se o título traz a apreensão em si (verbo de
# apreender/apreensão com quantidade ou material), nunca pela palavra "operação" ou "preso" sozinha.
_JUDICIAL = re.compile(
    r'\b(?:STF|STJ|TSE|TST|TRF\d?|TJ[A-Z]{0,2}|CNJ|Supremo|Superior Tribunal|tribunal|ministr[oa] (?:do|da) (?:STF|STJ|Supremo)'
    r'|julg(?:a|am|ou|amento|ado|ada)|condena(?:do|da|dos|das|ção|ções)?|absolv|recurso|habeas|r[ée]us?\b|senten[çc]a|'
    r'den[uú]ncia do MP|denunciad|j[uú]ri|audi[êe]ncia de cust[óo]dia|prescri[çc]|inelegib|liminar|ac[óo]rd[ãa]o)', re.I)
_APREENSAO_DE_FATO = re.compile(r'\bapreend(?:e|em|eu|eram)\b|(?:f[áa]brica|laborat[óo]rio) clandestin[oa]\b.*\bdescobert[oa]\b|\bdescobert[oa]\b.*(?:f[áa]brica|laborat[óo]rio) clandestin|\bencontr(?:a|am|ou|aram)\b.*\b(?:kg|quilos|toneladas|armas?|fuzis?|drogas?|coca[íi]na|maconha)\b', re.I)


# Decisão de juiz sobre preso (dono, 08/12/2026: "não erre mais isso com os juízes"): "Mendonça mantém prisão de Deolane",
# "obtém prisão domiciliar após decisão da Justiça", "após manifestação do MP, ... tem prisão preventiva" entravam no site.
# "Juiz de Fora" (cidade) e operação contra plano de atacar juiz continuam: só juiz QUE DECIDE sai.
# Prisão em flagrante noticiada junto ("Homem em prisão domiciliar é preso por tráfico") continua fato policial.
_DECISAO_JUDICIAL = re.compile(
    r'\b(?:(?:ju[ií]za?|desembargador[a]?|magistrad[oa]|ministr[oa]) (?:solta|mant[ée]m|nega|concede|manda|barra|determina|decreta|revoga|autoriza|libera|destaca)\b|solt[oa] por decis[ãa]o|pris[ãa]o domiciliar|mant[ée]m (?:a )?pris[ãa]o|mant[ée]m (?:[\w-]+ ){0,4}pres[oa]s?\b'
    r'|pris[ãa]o (?:preventiva|tempor[áa]ria) (?:decretada|mantida|convertida|revogada|prorrogada)'
    r'|tem pris[ãa]o (?:preventiva|tempor[áa]ria|mantida|decretada|revogada)|decis[ãa]o (?:da Justi[çc]a|judicial)'
    r'|manifesta[çc][ãa]o do (?:MP|Minist[ée]rio P[úu]blico)|Justi[çc]a (?:mant[ée]m|manda|nega|concede|solta|decreta|determina|libera|converte)'
    r'|alvar[áa] de soltura|tornozeleira (?:eletr[ôo]nica )?(?:concedida|autorizada))', re.I)
_PRISAO_DE_FATO = re.compile(r'\b(?:[ée]|s[ãa]o|foi|foram) (?:pres[oa]s?|flagrad[oa]s?|detid[oa]s?)\b|\bprende(?:m|u|ram)?\b'
                             r'|\bapreender\b', re.I)


def judicial(titulo):
    t = titulo or ''
    if _APREENSAO_DE_FATO.search(t):
        return False
    return bool(_JUDICIAL.search(t)) or bool(_DECISAO_JUDICIAL.search(t) and not _PRISAO_DE_FATO.search(t))


def relevante(titulo):
    if apreensao_sentimento(titulo) or aviso_funebre(titulo) or sem_apreensao(titulo) or exterior(titulo) or judicial(titulo):
        return False
    if _DEBATE.search(titulo) and not _APREENDE.search(titulo):
        return False
    if FORTE.search(titulo):
        return True
    # "jogo do tigrinho", "jogos de azar": o "jogo" do esporte (ALHEIO) não vale aí (05/12/2026).
    sem_jogo = _JOGO_ILEGAL.sub(' ', titulo)
    return bool(MEDIO.search(titulo) and ACAO.search(titulo) and not ALHEIO.search(sem_jogo))


_JOGO_ILEGAL = re.compile(r'jogos? (?:do tigrinho|de azar|ilega\w*|do bicho)', re.I)


def categorias(titulo, texto=''):
    """Índices em CATEGORIAS; o primeiro é o tipo citado primeiro no título."""
    def achados(t):
        pos = {}
        for k, regra in enumerate(REGRAS[:8]):
            m = regra.search(t)
            if m:
                pos[k] = m.start()
        return sorted(pos, key=pos.get)
    cats = achados(titulo)
    if not cats and re.search(r'Receita Federal|\bRFB\b|importad|roupas|perfumes|produtos eletr', titulo, re.I):
        cats = [2]  # Receita apreendendo mercadorias = contrabando/descaminho
    if not cats and re.search(r'R\$\s?[\d.,]+\s*(?:mil|milh)', titulo, re.I):
        cats = [4]
    if not cats and texto:
        cats = achados(texto[:500])[:2]
    return cats or ([8] if REGRAS[8].search(titulo + ' ' + texto[:300]) else [8])


if __name__ == '__main__':
    casos = [
        ('Motorista foge e abandona caminhão com 65 mil maços de cigarros em Rondônia', 3),  # [3, 2]: o gerador põe veículo por último
        ('Três bolivianas são presas com quase 160 kg de folhas de coca na Anhanguera', 0),
        ('Caso Genivaldo: TRF5 mantém condenações de ex-PRFs a até 28 anos', None),
        ('STJ nega habeas corpus a traficante preso com 500 kg de cocaína', None),
        ('STF julga recurso sobre apreensão de celulares', None),
        ('Justiça condena homem preso com 30 kg de maconha', None),
        ('Polícia Federal apreende 200 kg de cocaína em operação autorizada pelo STF', 0),
        # 08/12/2026 (dono: "não erre mais isso com os juízes").
        ('Mendonça mantém prisão de Deolane pois vê risco de movimentar dinheiro do crime de casa', None),
        ('Mulher presa por tráfico em Cachoeira obtém prisão domiciliar após decisão da Justiça', None),
        ("'Aviãozinho' do tráfico pede prisão domiciliar para cuidar de avô acamado", None),
        ('Justiça mantém presos 21 suspeitos de esquema milionário de lavagem de dinheiro', None),
        ('Desembargador barra saídas diárias de advogada investigada por lavagem de dinheiro', None),
        ('Homem em prisão domiciliar é preso por tráfico de drogas após PM apreender maconha e crack', 0),
        ('FICCO/MG combate o tráfico de drogas na região de Juiz de Fora', 0),
        ('Mendonça mantém Deolane Bezerra presa em caso de lavagem de dinheiro ligado ao PCC', None),
        ('Uma tonelada de substâncias proibidas escondidas em laranjas é apreendida em Londres', None),
        ('ESTOURO! Catarina Miranda ‘rasga’ produção do «BB All Stars» em pleno direto no ‘Especial’', None),
        ('PF apreende ouro de garimpo ilegal no Amapá', 4),
        ('Polícia prende traficante e apreende drogas em Lima Duarte', 0),
        ('Fórum em SP discute soluções urbanas e o futuro das cidades inteligentes', None),
        ('Semana começa com alerta de tempestade e ventos para 19 estados e o DF', None),
        ('Adolescente é morto a facadas em Montenegro', None),
        ('Área dominada por tráfico e milícia no RJ é praticamente igual a uma capital brasileira', None),
        ('Redução da maioridade penal ameaça ampliar poder das facções nos presídios', None),
        ('Polícia apreende mercúrio e fecha garimpo ilegal que pertenceria a detento; dois são presos', 5),
        ('PRF apreende 120 ampolas de tirzepatida introduzidas ilegalmente no país em Seberi', 6),
        ('Receita Federal retém 300 celulares e 50 notebooks em ônibus na BR-277', 2),
        ('PRF recupera carga de eletrônicos roubada em Guarulhos', 2),
        ('Polícia flagra mulher com 40 canetas emagrecedoras sem nota em Cascavel', 6),
        ('Fábrica clandestina de emagrecedores falsificados é descoberta no Paraguai; brasileiro tem prisão decretada', 6),
        ('Brasileiro tem prisão determinada após descoberta de fábrica clandestina de emagrecedores no Paraguai', 6),
        ('Fábrica clandestina de emagrecedores falsificados é descoberta em Ciudad del Este', 6),
        ('Anvisa aprova duas novas canetas emagrecedoras', None),
        ('Lilly revisa projeções para o Brasil no mercado de canetas emagrecedoras', None),
        ('Mercado de canetas emagrecedoras entra em nova fase no Brasil', None),
        ('Nova caneta emagrecedora supera tirzepatida em estudo e pode movimentar US$ 15 bilhões por ano', None),
        ('Escola de Bonito vence Festival de Cinema da rede estadual com filme sobre tráfico de canetas emagrecedoras', None),
        ('Por que manter a retenção da receita das canetas emagrecedoras?', None),
        ('Receita apreende 548,7 mil canetas emagrecedoras em 2026; alta é de 1.541%', 6),
        ('PRF apreende quase 400 ampolas de emagrecedores e eletrônicos na BR-470', 6),
        ('Brasileiro é investigado por falsificar canetas emagrecedoras em laboratório clandestino no Paraguai', 6),
        ('Canetas emagrecedoras e dinheiro de cofres: como agia grupo que roubava farmácias no PR', 6),
        ('Fundos falsos em carros paraguaios escondiam 260 celulares na Ponte da Amizade', 3),  # [3, 2]: o gerador põe veículo por último
        ('Comissão de Saúde debate roubos e furtos de canetas emagrecedoras', None),
        ('Canetas emagrecedoras clandestinas preocupam autoridades e acendem alerta em Alagoas', None),
        ('"A casa era imunda": Canetas emagrecedoras falsas eram fabricadas em meio a seringas e animais em Sapucaia do Sul', 6),
        ('Mounjaro sem registro: PF prende dois e recolhe 200 doses em Foz do Iguaçu', 6),
        ('Influenciadora é presa em João Pessoa por divulgar jogo do tigrinho', 8),
        ('Polícia Civil apreende caminhão e prende dois suspeitos por estelionato e receptação em Sarandi', 3),
        ('Operação Gerência cumpre três mandados de prisão preventiva em Charqueadas', 8),
        ('PRF apreende 1,1 tonelada de maconha e 10 pistolas na BR-163', 0),
        ('BPRv apreende 300 garrafas de vinho estrangeiro na PR-323', 2),
        ('Homem morre em confronto com a PM após apreensão de drogas', 0),
        ('PF deflagra operação contra lavagem de dinheiro do tráfico e bloqueia R$ 20 milhões', 7),
        # "Apreensão" = preocupação: fora do site (21/11/2026).
        ('A agenda econômica de Lula gera apreensão no mercado financeiro', None),
        ('Clima de apreensão toma conta de moradores após ataques', None),
        ('Investidores apreensivos com juros', None),
        ('PMSE apreende drogas e dinheiro durante ação policial no Mercado Municipal de Lagarto', 0),
        ('Apreensão de drogas no mercado municipal leva dois à prisão', 0),
        ('Bolsas da Ásia fecham em baixa com apreensão sobre IA', None),
        ('Receita realiza quatro abordagens com apreensão na Ponte da Amizade', 8),
        ('Polícia Federal cumpre mandados de busca e apreensão sobre concessão de CACs em Ipatinga', 8),
        # "comunica" não é "munição" (aviso de falecimento entrava como armas, 21/11/2026).
        ('Funerária Santa Cruz comunica com pesar o falecimento de Deomira Seghetto Ceriolli', None),
        ('Escolas sem casos de sarna em Campo Grande preparam comunicado de alerta', None),
        ('Militares apreenderam rádios comunicadores, munições e outros pertences', 1),
        # Aviso fúnebre nunca entra; operação policial ligada a funerárias/velório entra.
        ('A Funerária Alta Floresta comunica o falecimento do Senhor Justimiano Ferreira', None),
        ('Nota de pesar: morre ex-delegado que comandou apreensão histórica de cocaína', None),
        ('Operação Luctus mira esquema ilegal de venda de dados de óbitos para funerárias', 8),
        ('Polícia Civil prende mulher durante velório por envolvimento em tortura de ex-companheira de traficante', 0),
        # Apreensão no sentido de preocupação dita por alguém (23/11/2026).
        ('AGUARDANDO DECISÕES - Comércio estima crescimento nas vendas em 10% para o final de ano, mas ressalta apreensão', None),
        ('Moradores acompanham com apreensão a cheia do rio', None),
        ('PM realiza grande apreensão de drogas em Campo Grande', 0),
        ('POLÍCIA MILITAR ACOMPANHA APREENSÃO JUDICIAL DE CAMINHONETE EM SABÁUDIA', 3),
        ('Polícia faz apreensão de armas com apreensão de munições em Goiás', 1),
        # Busca sem apreensão não entra (21/11/2026).
        ('Policiais realizaram buscas em vegetação e oficina mecânica na região de Pitangueiras, mas nenhum entorpecente foi localizado durante a varredura.', None),
        ('Polícia faz buscas mas não foram encontradas drogas', None),
        ('PM apreende drogas e nenhum suspeito foi localizado', 0),
        # Fato no exterior fica fora; com polícia ou lugar do Brasil, entra (22/11/2026).
        ('Prisão de chefão do narcotráfico no México exigiu grampos e drones', None),
        ('Forças armadas do México prendem Chapo Isidro em Sinaloa', None),
        ('Autoridades Mexicanas Prendem 14 Membros do Cartel de Sinaloa em Grande Operação no Sul do País', None),
        ('Polícia apreende 2 toneladas de cocaína em porto na Espanha', None),
        ('PF prende mexicano com cocaína no aeroporto de Guarulhos', 0),
        ('Polícia apreende cocaína que seria enviada à Europa em contêiner no Porto de Santos', 0),
        ('PRF apreende maconha vinda do Paraguai na BR-277', 0),
        ('Carga de cocaína vinda da Bolívia é apreendida em Mato Grosso', 0),
        ('Polícia encontra drogas escondidas em churrasqueira e prende dois por tráfico em Franca, SP', 0),
        ('Mexicano é preso com 20 kg de cocaína em BH', 0),
        ('Por que a China arrisca tudo no contrabando de chips de inteligência artificial', None),
        ('Fiscalização apreende drogas e fetos de lhama na fronteira de MS com a Bolívia', 0),
        ('Empresário ligado a envio de cocaína a Europa é preso em Balneário Camboriú', 0),
        # Autoridade estrangeira e oceano/mar estrangeiro sem relação com o Brasil ficam fora (25/11/2026).
        ('Marinha francesa apreende 3,3 toneladas de metanfetamina num petroleiro no Pacífico', None),
        ('Revista em presídio de Ciudad del Este apreende objetos proibidos em setores ligados ao PCC e ao Clã Rotela', None),
        ('Brasileiro é preso em Pedro Juan Caballero com 200 kg de maconha', 0),
        ('Guarda Costeira americana apreende cocaína em lancha', None),
        ('Polícia espanhola apreende 2 toneladas de haxixe em operação', None),
        ('Ecuador: decomisos de cigarrillos y cerveza colombiana de contrabando sin registro sanitario ni facturas', None),
        ('Policía incauta 300 kilos de marihuana y detiene a dos personas', None),
        ('Navio com 5 toneladas de cocaína é apreendido no Mediterrâneo', None),
        ('Autoridades colombianas apreendem submarino com cocaína', None),
        ('PF e polícia espanhola apreendem cocaína e prendem brasileiro', 0),
        ('Marinha do Brasil apreende cocaína em navio no Pará', 0),
        ('PF apreende cocaína em navio que seguiria pelo Mediterrâneo a partir do Porto de Santos', 0),
        ('Polícia paraguaia apreende maconha em Pedro Juan Caballero', 0),
        ('PM flagra rinha de galo e apreende aves', 5),
        ('O TSE e a fronteira do fuzil: quem o artigo 17 deixou de fora', None),
        ('PF apreende fuzis e prende candidato durante eleição em cidade do interior', 1),
        # "Encontro Municipal" não é "munição"; "recuperação da Amazônia" não é ação policial (25/11/2026).
        ('Prefeitura realiza nesta quinta-feira o II Encontro Municipal de Educação Permanente em Saúde', None),
        ('Extração planejada de madeira reduz danos e acelera recuperação da Amazônia', None),
        ('PM encontra munições escondidas em terreno baldio', 1),
        ('Polícia recupera madeira extraída ilegalmente e prende dois', 5),
        ('Irã cobra US$ 290 bilhões dos EUA por ofensiva militar e diz ter apreendido navios', None),
        ('EUA devolvem ao Brasil cocaína apreendida com brasileiro em Miami', 0),
    ]
    erros = 0
    for t, esperado in casos:
        ok_rel = relevante(t) == (esperado is not None)
        cat = categorias(t)[0] if relevante(t) else None
        ok_cat = esperado is None or cat == esperado
        if not (ok_rel and ok_cat):
            erros += 1
            print('ERRO:', t, '| relevante:', relevante(t), '| categoria:', cat, '| esperado:', esperado)
    print(f'{len(casos) - erros}/{len(casos)} casos corretos')
    raise SystemExit(1 if erros else 0)
