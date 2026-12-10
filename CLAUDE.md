# Vigia Global: contexto para o Claude

**Responda sempre em português do Brasil**, de forma simples e direta. O dono não é programador: explique o que muda para ele, não o código.

## O que é

O Vigia Global é um **portal de notícias do mundo em forma de globo**, que roda no PC do dono (Windows 11, notebook com Intel UHD + RTX 3050 Laptop).

- Na tela aparece um globo 3D de pontos com chuva Matrix, no estilo "central de vigilância".
- Ao clicar num país, aparecem as notícias dele. Também dá para mergulhar no país e clicar num estado.
- Ele avisa no Windows e no Telegram quando sai algo grande no mundo ("plantão").
- **Não usa IA e não gasta tokens.** Tudo vem de RSS público (Google Notícias, Reddit, BBC, Al Jazeera, g1, CNN Brasil, DW) e não precisa de chave de API. O Claude só entra quando o dono pede mudanças no código.
- A pasta é `C:\Users\Ogfreitaz\Cloud\Vigia Global`. Ela é **separada** do Escritório Dark (`C:\Users\Ogfreitaz\Cloud\Escritorio Dark`, fábrica de cortes para canais dark) e não deve se misturar com ele.
- O Escritório Trader é outro projeto do dono. O Vigia usa **o mesmo bot de Telegram do Trader** (o nome do bot não fica escrito aqui, porque o repositório é público).

## Como roda

São duas partes:

1. **Motor:** `servidor.js`, em Node, ouvindo em `127.0.0.1:8788`. Ele roda escondido e:
   - busca e guarda as notícias;
   - mede o calor dos países;
   - vigia os países e palavras do dono;
   - detecta plantões;
   - manda os avisos.
2. **Janela:** `vigia-global.html`, um único arquivo grande com canvas, CSS e JS. É servida pelo motor e aberta numa janela `--app` do Edge com perfil próprio (`%LOCALAPPDATA%\VigiaGlobal\janela-edge`).

`abrir.js` liga o motor, se ele ainda não estiver de pé (destacado, com log em `dados/motor.log`), e depois abre a janela. Com `--sem-janela`, só liga o motor.

Atalhos:
- **Área de trabalho e Menu Iniciar:** "Vigia Global.lnk", que roda `node abrir.js`.
- **Inicializar com o Windows:** `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Vigia Global (motor).lnk`, que roda `node.exe abrir.js --sem-janela` minimizado. O motor liga sozinho quando o PC liga, e os avisos chegam mesmo com a janela fechada.

**Depois de mudar o código:**
- **Mudou a janela** (`vigia-global.html`): o dono aperta F5, ou fecha e abre de novo.
- **Mudou o motor** (`servidor.js` ou `motor/*`): reinicie o motor com `node ferramentas/reiniciar-motor.js`.
  - Ele para o `node` do `servidor.js`, liga de novo por `abrir.js --sem-janela` e confere `/api/saude`.
  - Reiniciar apaga da memória as manchetes do Plantão e do AO VIVO. Elas voltam em 1 a 2 minutos, lidas de novo das fontes.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `servidor.js` | Servidor http e rotas da API (abaixo). Os POST conferem o `Origin`. Só serve os arquivos públicos. |
| `abrir.js` | Liga o motor e abre a janela do Edge. Usa a RTX por padrão (`--force_high_performance_gpu`) e um Edge enxuto (sem extensões, sincronização, tradutor e serviços de fundo). |
| `vigia-global.html` | Toda a interface: globo, filtros, painéis, mergulho nos estados, AO VIVO, Resumo e modo leve. |
| `motor/noticias.js` | Busca no Google Notícias RSS em pt-BR (`buscaUrl`, `lerFeed`), com fila de 4 buscas ao mesmo tempo e cache de 15 min. Guarda as 15 `CATEGORIAS`, `buscar(termo, cat, cod)` e `buscarEstado`. |
| `motor/paises-texto.js` | `paisesNoTexto(titulo)` descobre os países citados (nomes, apelidos, gentílicos, capitais), em ordem de posição no título. `ehFora(titulo)` é o filtro de lixo: esporte, novela, Enem, loteria, promoção, celebridade. |
| `motor/paises.json` | Os 175 países (código → nome). |
| `motor/calor.js` | **Termômetro**: 16 buscas mundiais a cada 15 min e histórico de 100 leituras em `dados/calor-historico.json`. Diz quais países "esquentaram". A última medição boa fica em `dados/calor-atual.json` e volta ao religar (se tiver menos de 6 h). Se a medição falha (sem internet), tenta de novo em 30 s, 1 min, 2 min e depois a cada 5 min, até conseguir. |
| `motor/sentinela.js` | **Vigiados**: os países e palavras do dono, com checagem a cada 15 min. Na 1ª checagem só semeia, sem avisar. Só conta notícia de até 6 h. Configuração em `dados/vigiados.json`. Sem resposta do Google, confere de novo em 2 min. |
| `motor/plantao.js` | **Plantão**: 8 fontes rápidas com GET condicional (ETag) e espera quando o servidor devolve 429. Junta as notícias por palavras e países numa janela de 3 h. Com 3 ou mais fontes vira plantão (avisa). Também alimenta a faixa de manchetes e a lista AO VIVO das últimas 12 h. Cada item do AO VIVO traz `fontes` (quantas fontes diferentes deram a mesma história) e `grupo` (id da história), calculados por `gruposDaLista` com a mesma regra do `agrupar`, para todas as manchetes. Fica em cache até chegar manchete ou tradução nova (`versaoItens`). |
| `motor/fontes-pais.js` | De que país é o veículo, para o "visto em". As fontes fixas são BBC (GB), Al Jazeera (QA), g1 (BR), CNN Brasil (BR) e DW (DE); o Reddit fica sem país. Também há uma lista de veículos conhecidos em `.com` (CNN e NYT são US, Guardian é GB, Sputnik Brasil é RU…). Os outros saem pelo final do site (`.br`, `.co.uk`, `.de`…), menos os finais usados à toa (`.co`, `.io`, `.tv`…). **Sem certeza, fica sem país.** |
| `motor/traduzir.js` | Traduz as manchetes em inglês pelo endpoint grátis do Google Tradutor (`client=gtx`), no máximo 60 a cada 10 min, com cache. |
| `motor/resumo.js` | **Resumo do dia**: as 10 histórias do Mundo e as 5 do Brasil que mais fontes deram. Cruza os destaques do Google com as fontes rápidas e os plantões. Vai para o Telegram uma vez por dia no horário escolhido (até 6 h depois, se o PC ligou tarde). |
| `motor/avisos.js` | Avisos do Windows (toast via PowerShell, AUMID `VigiaGlobal`, abre o link ao clicar) e do Telegram (`sendMessage`, com HTML opcional). |
| `motor/brave.js` + `trazer-brave.exe` | Abre as notícias no navegador Brave do dono e traz a janela dele para a frente. |
| `motor/tv.js` | **TV ao vivo**: a lista `LISTA` (35 países, 68 emissoras, por região; a primeira de cada país é a principal) com o id fixo do canal no YouTube (`UC…`). `aoVivo(id)` lê a página `youtube.com/channel/<id>/live` e devolve o vídeo que está no ar (`videoId`, título, quantos assistem, se deixa tocar fora do YouTube). Só procura quando alguém escolhe a emissora e guarda 10 min (2 min se estava fora do ar). |
| `tv.html` | A janela da TV (em `/tv`), no visual do Vigia: player grande, lista de países e emissoras à direita, busca e teclas. |
| `relevo/` e `ferramentas/gerar-relevo.js` | Curvas de nível do globo em relevo, **testado em 12 e 13/11/2026 e desligado** (veja "Globo em relevo"). A pasta `relevo/` (16,5 MB) fica só no PC e está no `.gitignore`. O gerador fica guardado para o caso de o dono querer de volta. |
| `cidades.js` | As 1.251 cidades que brilham no globo (`const CIDADES = [[lon, lat, mil habitantes], ...]`, 23 KB), do Natural Earth 50m populated places (domínio público). Carregado por `<script src>` antes do script principal. Gerado por `ferramentas/gerar-cidades.js <ne_50m_populated_places_simple.geojson>`. |
| `estados/XX.json` | Contornos dos estados de 175 países (Natural Earth admin-1, domínio público, 3,9 MB). Países muito picados foram agrupados por região (Reino Unido por nação, França, Itália, Espanha…). |
| `ferramentas/converter-estados.js` | Gera os `estados/*.json` de novo a partir do arquivo do Natural Earth. |
| `ferramentas/reiniciar-motor.js` | Reinicia o motor e confere se voltou. |
| `ferramentas/conferir-tv.js` | Confere quais emissoras da TV ao vivo estão no ar agora e tocam dentro do Vigia. |
| `versoes/` | Backups de cada fase, no formato `nome-AAAA-MM-DD-antes-do-X.ext`. |
| `melhorias-portal.md` | O plano "cara de portal ao vivo", em 4 fases. Ele vale junto com este arquivo. Faça uma fase por vez e só passe para a próxima com a aprovação do dono. |
| `dados/` | Estado do motor: `config.json`, `vigiados.json`, `vistos.json`, `achados.json`, `plantao.json`, `resumo.json`, `calor-historico.json`, `calor-atual.json` e `motor.log`. |
| `README.md` / `HANDOFF.md` | A apresentação do projeto (para que serve, como ligar) e o handoff técnico (arquitetura, módulos, rotas, regras, testes, próximos passos). Atualize os dois junto com este arquivo. |
| `config.exemplo.json` | Modelo do `dados/config.json`, sem segredo. |

**GitHub (12/11/2026):** a pasta é um repositório git (branch `main`), enviado para `github.com/Ogfreitas/VIGIAGLOBAL`, criado pelo dono como **público**: nada de segredo nem dado pessoal (nome do bot, vigiados, chatId) em arquivo que vai para o git. O `.gitignore` deixa de fora `dados/` (token do Telegram, vigiados, histórico, log), `versoes/` e `motor/trazer-brave.exe`. Antes de cada commit, confira com `git status` que nada de `dados/` entrou. Commit e push só quando o dono pedir.

**Rotas:**
- `GET /api/saude`
- `/api/noticias?p=PAIS&cats=a,b&e=ESTADO`
- `/api/calor`
- `/api/plantao?p=&e=`
- `/api/aovivo`
- `/api/resumo`
- `POST /api/resumo/enviar`
- `GET`/`POST /api/vigiados`
- `POST /api/vigiados/testar`
- `POST /api/abrir` (abre o link no Brave; aceita manchetes e, desde a TV, o endereço de um vídeo do YouTube `watch?v=` e nada mais)
- `/relevo/mundo.json`, `/relevo/XX.json` e `GET /api/quadros`: continuam no motor, mas a janela não usa mais (eram do globo em relevo, que foi desligado)
- `/tv` (a janela da TV), `GET /api/tv` (lista de emissoras), `GET /api/tv/aovivo?c=<id do canal>[&denovo=1]` (só canais da lista)

## O que a janela tem

- **Globo:** projeção ortográfica com cerca de 10.700 pontos. Dá para arrastar e usar a rodinha do mouse. Quando ninguém mexe, ele viaja sozinho de país em país mostrando manchetes.
- **Busca de país:** tecla `/`. Digite com ou sem acento e aperte Enter.
- **15 filtros de assunto**, em grade de 2 colunas. Shift + tecla deixa só aquele assunto; `T` volta para tudo.

  | Tecla | Assunto | Tecla | Assunto | Tecla | Assunto |
  |---|---|---|---|---|---|
  | 1 | Economia | 6 | Tecnologia e IA | G | Conflitos e segurança |
  | 2 | Mercados | 7 | Energia | J | Justiça e corrupção |
  | 3 | Cripto | 8 | Commodities e agro | E | Ciência e espaço |
  | 4 | Geopolítica (só diplomacia) | 9 | Clima e desastres | M | Migração e direitos humanos |
  | 5 | Política e eleições | 0 | Saúde | R | Religião |

- **Termômetro** (tecla `C`): pinta os países pelo volume de notícias e mostra uma caixa à direita com os mais quentes.
- **Vigiados** (tecla `V`): os países e palavras para vigiar, os canais de aviso (Windows e Telegram), a sensibilidade do plantão (alta 6, normal 7,5, baixa 9,5) e o resumo do dia (Telegram ligado ou desligado, horário entre 05:00 e 11:00).
- **Plantão:** uma faixa de manchetes rolando embaixo, que para quando o mouse passa por cima, e um banner vermelho quando sai um plantão.
- **AO VIVO** (tecla `A`): lista das últimas 12 h, com as abas Mundo, Brasil, Urgentes e Tudo, um campo de filtro e o aviso "↑ N novas".
- **Resumo do dia** (tecla `D`): abre sozinho uma vez por dia, quando a janela abre.
- **Mergulho nos estados:**
  - Ao clicar num país, a câmera mergulha nele e desenha os estados, com efeito de radar e nomes.
  - Ao clicar num estado, aparecem as notícias daquele estado: Geral nos últimos 2 dias, ou por assunto.
  - Esc volta do estado para o país, e do país para o mundo.
- **Modo leve** (tecla `L`, ou `#leve` na URL): fica salvo em `localStorage` (`vigia.leve`).

### Cara de portal ao vivo (Fase 1, 08/11/2026)

- **Ping:** um anel cresce do país quando chega notícia nova pelo `/api/aovivo`, usando o primeiro país do título.
  - Força pelo número de fontes: 1 fonte, anel pequeno; 2, médio; 3 ou mais, forte.
  - Âmbar quando bate num Vigiado (`ehVigiado`: palavra no título, ou país vigiado com notícia urgente, a mesma regra do motor).
  - Vermelho, com 2 anéis, só no plantão.
  - No máximo 3 anéis ao mesmo tempo, soltos a cada 0,5 s; as notícias mais fracas são descartadas.
  - A mesma história só pinga de novo se ficar mais forte (`pingados`, por `grupo`).
  - O Brasil só pinga com 2 fontes ou mais.
  - Não pinga notícia com mais de 45 min nem o que chegou com a janela escondida.
- **Marca na borda:** `[JP]` na borda do globo quando o ping é num país escondido.
  - Some em 6 s e não cai atrás dos filtros, do painel, da faixa ou do banner.
  - Clicar gira o globo até o país (`irPara`). No mergulho, mergulha no país.
- **Etiqueta de alvo:** no lugar do pop-up da viagem automática (`mostrarPop`).
  - Uma linha fina se desenha do país até uma caixa com `[US] NOME`, hora, manchete, fonte e selo.
  - A caixa fica do lado com mais espaço, sem cobrir o centro do globo.
- **Plantão:**
  - Com o dono parado há 20 s (`ultimoInput`) e fora do mergulho, o globo gira até o país em 1,2 s (`girarAte`, com `alvoGiro.dur`) e depois o banner entra.
  - Se o dono está mexendo, a câmera fica parada, aparece a marca na borda e o banner ganha o botão "ir para lá".
  - O banner fica embaixo, logo acima da faixa, e a faixa pausa enquanto ele está aberto.
  - O título entra como teletipo (0,6 s); um clique mostra tudo.
  - Som opcional, desligado por padrão (`vigia.som`). Liga em Vigiados.
- **Selo de tempo:** "agora", "há 8 min"… (`selo()`). Vai apagando com a idade e nunca fica vermelho. Atualiza 1 vez por minuto.
- **"Enquanto você estava fora":** a última vez que a janela esteve visível fica em `vigia.ultimaVisita`.
  - Ao abrir ou voltar depois de mais de 1 h, aparece um cartão no topo com as contagens e as 3 principais. Fecha em 15 s ou com Esc.
  - Se o Resumo do dia abrir junto, vira uma linha no topo do Resumo.
- **AO VIVO:** separadores de hora, marca âmbar nos vigiados e realce verde que apaga em 3 s na notícia que acabou de chegar.
- **Regras de movimento:**
  - Tudo anda no quadro do globo: `efeito()` / `rodarEfeitos()` para os DOM, e desenho no canvas.
  - `semMovimento()` = modo leve ou "animações desligadas" do Windows. Nesse caso, só pingam plantão e vigiado, sem teletipo, sem voo e sem realces.

### Credibilidade e contexto (Fase 2, 08/11/2026)

- **"Visto em GB QA BR":** de quais países vem a cobertura, no lugar de "N fontes".
  - O motor manda `vistoEm` (códigos de país) no AO VIVO, na faixa, no país, no estado, nos plantões e nas notícias do Google (`/api/noticias`).
  - Nas notícias do Google, cada item tem só o país do próprio veículo.
  - Na janela: `vistoEmEl()` / `linhaFonte()`. Aparece no AO VIVO, no banner de plantão, na etiqueta e nas notícias do país e do estado.
  - São códigos, não bandeiras: a janela não desenha bandeiras e o emoji de bandeira não aparece no Windows.
- **Dia e noite:**
  - O lado da noite fica com ~40% do brilho, em 4 degraus de luz (`NLUZ`, `LUZ_F`); o calor apaga menos (`LUZ_FC`).
  - `calcularLuz(ms)` calcula pela posição do Sol (`posicaoDoSol`) 1 vez por minuto e guarda o nível de cada ponto em `LUZ`. O replay da Fase 3 pode chamar com outra hora.
  - Os baldes de pontos agora são 3 + 6×4: `BALDES[3 + profundidade*4 + luz]` e `BALDES[15 + (calor-1)*4 + luz]`.
- **Hora local:**
  - Tabela `CAPITAL` (175 capitais em português). `FUSO_QUE_FALTAVA` completou os 39 países sem fuso; só a Antártida fica sem hora.
  - No painel do país e do estado aparece "Teerã, 03:14 (madrugada)" (`horaLocal`, `horaLocalEl`).
- **Relógios no topo:** UTC e Brasília, mais até 3 cidades.
  - O botão "+" põe uma cidade e um clique na cidade tira (`vigia.relogios`).
  - Atualizam na virada de cada minuto, junto com a hora local dos painéis. Sem status de bolsa.
- **Ajuda de teclas:** tecla `?` (`alternarAjuda`). Fecha com Esc, `?` ou clique fora.
- **Arcos entre países** (`arcoDaNoticia`, `desenharArcosNot`):
  - Saem quando o título cita exatamente 2 países e a história está em 2 fontes ou mais (ou é plantão).
  - Sem seta, na cor neutra `#A7C4B5`, no máximo 2 ao mesmo tempo, somem em 6 s. No modo leve, desligados.
  - **Estão desligados por padrão** (`vigia.arcos`) até o dono aprovar os exemplos.
  - Os arcos decorativos aleatórios antigos (`novoArco`) continuam e podem ser confundidos com os de verdade.
- **Detecção de país:** o tradutor às vezes escreve em português de Portugal, então "Irão" e "Benim" foram acrescentados em `paises-texto.js`.

### Globo em relevo (12 e 13/11/2026): testado e DESLIGADO

- **O que foi testado:** o dono pediu o globo no estilo do fundo "Topography" do React Bits. Foram feitas 4 rodadas:
  - curvas de nível do relevo real (Terrain Tiles da AWS);
  - câmera inclinada com o relevo subindo em 3D;
  - um "voo" único da câmera;
  - menos linhas, com os estados em destaque.
- **Por que saiu:** o dono achou que ficou "cheio de linhas", que não dava para ver os estados e que a câmera ficou estranha. Em 13/11/2026 ele pediu **"volta sem relevo"**.
- **O que voltou:** o globo de pontinhos e o mergulho de cima, com a câmera de antes (o `vigia-global.html` voltou de `versoes/vigia-global-2026-11-12-antes-do-relevo.html`).
- **O que ficou do trabalho:**
  - o **motor de cor** (abaixo);
  - três correções de engasgo, que não dependem do relevo:
    - a largura dos painéis vem de um `ResizeObserver` (`largura()`) e o tamanho da tela do `ResizeObserver` do hero. Antes, ler `offsetWidth`/`clientWidth` a cada quadro forçava o navegador a recalcular a página enquanto as notícias chegavam;
    - o mapa dos estados é pedido **antes** das 15 buscas de notícias e já começa a carregar com o mouse parado 250 ms em cima do país (`preCarga`). O navegador só abre 6 conexões por vez, e atrás das notícias o mapa demorava ~1 s; agora chega em ~20 ms;
    - com o mouse passando pelo globo, ele roda a 60 quadros por segundo (`mouseNoGloboAte`).
- **Se o dono quiser o relevo de volta:** a versão completa está em `versoes/vigia-global-2026-11-13-com-relevo.html` e `versoes/servidor-2026-11-13-com-relevo.js`, mais a pasta `relevo/` e o `ferramentas/gerar-relevo.js`. A descrição técnica inteira está em `versoes/CLAUDE-2026-11-13-com-relevo.md`. Lições:
  - linhas demais escondem o que importa: as divisas precisam ser o destaque;
  - câmera inclinada que gira em volta de um ponto fora do país estranha; no mergulho, arrastar tem que deslizar o mapa;
  - a cópia de teste fora da tela só recebe ~11 a 25 `requestAnimationFrame` por segundo, então não serve para medir fluidez, só o custo de cada quadro.

### Pasta portátil: levar para outro computador (17/11/2026, pedido do dono)

- **O que é:** `dist/VigiaGlobal.zip` (~39 MB) e a mesma coisa aberta em `dist/VigiaGlobal/`. Os dois ficam fora do git. Roda em Windows 10/11 sem instalar nada:
  - `Vigia Global.exe`: o lançador (`ferramentas/lancador.cs`, ~74 KB, quase tudo é o ícone). **Só** roda `app\node.exe app\abrir.js` da própria pasta. Com `--sem-janela`, só liga o motor.
  - `LEIA-ME.txt`, para o dono: como abrir, criar atalho, ligar com o Windows (atalho em `shell:startup` com `--sem-janela`), Telegram, atualizar e tirar.
  - `app/` leva o `node.exe` deste PC como veio, com a assinatura da OpenJS Foundation. Vão também o motor, a janela, a TV, os 175 mapas e as cidades.
  - **Não vão:**
    - `dados/` (token do Telegram, vigiados, histórico);
    - `ferramentas/` (coisas de desenvolvimento);
    - `motor/trazer-brave.cs`. Sem ele, o motor do outro PC não compila o ajudante e a aba do Brave pode abrir atrás;
    - `versoes/`, `relevo/` e `.git`.
- **Montar de novo** (depois de mudar o código): `node ferramentas/gerar-pacote.js`, uns 5 s.
  - Usa o `csc.exe` do .NET Framework 4 do Windows e o `tar.exe` do Windows.
  - A versão (data, hora e commit) vai em `app/versao.txt` e no fim do LEIA-ME.
- **Telegram no outro PC:** copiar o `dados\config.json` para `app\dados\` da pasta, à mão.
- **Atualizar no outro PC:**
  1. Finalizar o "Node.js JavaScript Runtime" no Gerenciador de Tarefas, porque o motor segura o `node.exe` aberto.
  2. Guardar `app\dados`.
  3. Trocar a pasta e pôr `app\dados` de volta.

#### O Kaspersky acusou vírus (17/11/2026): por que a pasta, e não um .exe só

A 1ª versão era `dist/VigiaGlobal.exe`, um arquivo só. Ele levava um `app.zip` embutido, instalava em `%LOCALAPPDATA%\VigiaGlobal`, copiava a si mesmo para lá, criava atalhos pelo `WScript.Shell`, **perguntava** se ligava com o Windows e parava o `node.exe` antigo. O dono pôs no pendrive e o **Kaspersky acusou vírus**, num outro PC. Não sabemos o nome exato da detecção.

**Conferido aqui que era falso positivo:**
- **O código do .exe.** Foi lido sem executar (carga só de leitura do .NET + leitura do IL). Ele chama só 62 funções do .NET: arquivo, zip, processo, MessageBox e WScript.Shell. Não tem rede, não tem P/Invoke e não mexe no registro.
- **A compilação.** Compilado de novo do `lancador.cs` do GitHub com o mesmo `app.zip`: o IL de cada método e o recurso deram iguais. Só 62 bytes de 41 MB mudaram, a data e o id que o compilador gera a cada vez.
- **O pacote embutido.** Os 199 arquivos do `app.zip` são idênticos aos do projeto. Além deles, só o `node.exe` (assinatura **válida** da OpenJS Foundation), o `versao.txt` e a licença.
- **Antivírus deste PC.** O Windows Defender não achou nada.
- **Revisão independente.** Um subagente leu todo o código que vai no pacote e não achou nada malicioso. A rede vai só para as fontes de notícia, YouTube, Google Tradutor e Telegram; não há eval nem código baixado; nada vai para fora além do Telegram do dono.

**Por que parece vírus:** um .exe sem assinatura que solta outro .exe e o roda escondido, copia a si mesmo para o AppData, cria atalho de inicialização e mata processo age igual a um "dropper". O que mudou:
- **O pacote.** Agora é uma pasta portátil. O único .exe nosso é o lançador de 1 método (15 chamadas: `File.Exists`, `Process.Start` e `MessageBox`). Ele não leva nada embutido e não instala, não copia, não cria atalho, não liga com o Windows e não para processo. O Defender também não acha nada nele.
- **`motor/avisos.js`.**
  - O aviso do Windows saía num PowerShell com `-WindowStyle Hidden -EncodedCommand` (script em base64), o jeito clássico de vírus esconder comando. Agora o script vai em texto aberto pela entrada (`-Command -`), e quem esconde a janela é o `windowsHide`. Testado: o PowerShell sai com 0, sem erro.
  - O `reg add` do AUMID rodava toda vez que o motor ligava. Agora roda uma vez por pasta, com a marca em `dados/avisos-registrado.txt`, que guarda o caminho do ícone.
- **`abrir.js`.** Sem Edge, abre com `explorer.exe <url>` em vez de `cmd /c start`.
- **`servidor.js`** (achados da revisão; não eram coisa de antivírus):
  - só atende `Host` `localhost:PORTA` ou `127.0.0.1:PORTA` (403 para o resto, contra DNS rebinding);
  - `%E0` solto na URL derrubava o motor; agora responde 400.
- **No PC do dono continua igual** o `trazer-brave` (compilado na hora pelo `csc`, com `SetForegroundWindow`/`keybd_event`). Aqui o Defender não reclama. Ele só não vai no pacote.

**Teste do pacote (17/11/2026):**
- O zip foi extraído pelo próprio Explorador (`Shell.Application`). Saíram 200 arquivos iguais aos da pasta montada.
- O `Vigia Global.exe --sem-janela` foi aberto com `VIGIA_PORTA=8799`. O motor ligou, todas as rotas responderam e nenhum `trazer-brave.exe` foi criado.
- A janela abriu na cópia de teste do Edge: 31.541 pontos, 1.251 cidades, console sem erro.
- **Não testado:** um Kaspersky de verdade (não há neste PC). Para ter certeza, o dono pode mandar o zip ao VirusTotal ou ao opentip.kaspersky.com; isso publica o arquivo para as empresas de antivírus, mas ele não tem segredo.
- O que ainda pode fazer um antivírus implicar: o lançador não é assinado (certificado de código é pago) e é novo, sem reputação. Se acontecer, é falso positivo para reportar ao Kaspersky.

**Não volte** ao .exe que instala sozinho, nem a `-EncodedCommand` ou `-WindowStyle Hidden` no PowerShell.

### Versão web na Netlify (17/11/2026, pedido do dono: "coloque no ar na Netlify para rodar web")

- **Endereço:** https://vigia-global-3abeedf6.netlify.app. O projeto na Netlify é `vigia-global-3abeedf6`, no time `ogfreitas` (plano grátis); o nome `vigia-global` já existia.
  - O vínculo local fica em `.netlify/state.json`, fora do git.
  - **Acesso:** o time tranca sites novos com login da Netlify. O dono escolheu **aberto para quem tem o link**, então a produção está pública e só as prévias pedem login (`sso_login_context: non_production`, igual ao outro site dele).
  - Fica fora dos buscadores: `X-Robots-Tag: noindex`.
- **Publicar de novo**, depois de mudar a janela ou o motor: `npx netlify-cli deploy --prod`, na pasta do Vigia.
  - O CLI já está no cache do npx e logado neste PC.
  - O `netlify.toml` roda `node ferramentas/gerar-web.js` antes e sobe só a `dist/web` e a função.
  - Não precisa de git nem de GitHub.
- **Como funciona:**
  - **Site:** a `dist/web` tem só a janela, a TV, as cidades, os ícones e os `estados/XX.json`. O `gerar-web.js` confere que não entrou mais nada e **nunca** põe a `dados/` ali.
  - **`/api/*`:** vai para `netlify/functions/api.js`, uma função só, que usa o **mesmo `motor/`** do PC.
  - **Estado:** a função liga `VIGIA_WEB=1` e `VIGIA_DADOS` (pasta temporária; veja `motor/dados.js`). Com isso, nada lê a `dados/` de verdade, nem nos testes aqui.
  - **Avisos:** o `motor/avisos.js` não avisa nada, nem Windows nem Telegram. O token não sobe.
  - **Leitura das fontes:** não há motor ligado o tempo todo. Cada pedido lê as fontes na hora:
    - `plantao.atualizarWeb()` lê todas as fontes que a função ainda não leu;
    - o termômetro mede de novo depois de 15 min;
    - a função "morna" lembra o que leu.
  - **Prazo:** a Netlify corta a função em 10 s. Por isso a fila de buscas ao Google vai a 8 de uma vez na web (4 no PC), e cada rota tem prazo de 8 a 8,5 s.
  - **CDN:** a resposta fica guardada por rota (`Netlify-CDN-Cache-Control`): notícias 15 min, termômetro 10 min, plantão e AO VIVO 90 s, resumo 15 min, TV 5 min. Resposta incompleta não fica guardada.
  - **Só leitura.** `POST` em vigiados, testar aviso, resumo no Telegram e abrir no Brave dão 403 ("só no Vigia do PC"). O GET de vigiados volta vazio.
- **Modo web na janela e na TV:** `WEB` é verdade fora do localhost, ou com `?web` no endereço, para testar aqui.
  - Os links abrem numa aba nova. O "no Brave" sai dos textos (`NO_BRAVE`).
  - O painel ★ Vigiados explica que é só no PC, e o resumo não oferece o Telegram.
  - O boot diz "servidor web".
- **TV na web.** Da Netlify (AWS), a página `/channel/<id>/live` volta com "Faça login para confirmar que você não é um bot" e não diz qual vídeo está no ar. O `motor/tv.js` procura então na **aba "Ao vivo" do canal** (`naAba`, página `/channel/<id>/streams`), que não é barrada:
  - o vídeo com o selo AO VIVO é o `"animationActivationTargetId"` logo depois de `THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE`;
  - título e "assistindo" saem do mesmo pedaço da página;
  - o vídeo é o mesmo que a `/live` dá no PC (conferido em 6 canais);
  - a resposta leva `via: "aba"`.
  - **Medido em 17/11/2026, da Netlify:** 66 dos 68 canais acharam o ao vivo. Os 2 restantes estavam fora do ar de verdade (i24 francês; ABS-CBN, que ia começar em 12 min).
  - **Tocando no site da Netlify** (17/11/2026; cada canal testado até o player dizer "tocando"): **65 de 68**.
    - A **CNN americana** dá erro 150 só no endereço da Netlify; no Vigia do PC ela toca.
    - O i24 francês e a ABS-CBN estavam fora do ar.
    - Com erro 101/150/152, a TV diz que o canal "não deixa assistir aqui" e oferece o YouTube e as outras emissoras do país.
  - **Último recurso:** se nem a aba vier, o `tv.html` toca `embed/live_stream?channel=<id>`. Esse embed dá **erro 150** em vários canais, como a CNN Brasil. O dono reclamou ("não está abrindo TVs ao vivo") quando a TV web só tinha esse caminho.
  - **Cuidado depois de publicar:** a CDN guarda a resposta da TV por 5 min e ainda serve a velha (`stale-while-revalidate`) por até 20 min. Por isso, logo depois do deploy, um canal ainda pode vir com a resposta antiga.
- **Testado (17/11/2026):**
  - **Aqui no PC:** `netlify-local.js` (no scratchpad da sessão) imita a Netlify: `dist/web` + a função, porta 8798. A janela abriu com `?web` na cópia de teste do Edge, sem erro no console. A `dados/` não foi tocada.
  - **No ar:**
    - todas as rotas deram 200, entre 0,3 e 1,3 s, e a segunda vez vem da CDN ("hit");
    - as 8 fontes do plantão funcionaram, inclusive o Reddit;
    - `/dados/config.json`, `/servidor.js` e `/motor/*` dão 404, e os POST dão 403.
- **Limites:**
  - Na web não há vigiados nem "esquentou" (o termômetro não tem o histórico de 24 h).
  - O resumo não tem "países que esquentaram".
  - Algumas manchetes em inglês do AO VIVO ficam sem tradução: o Google Tradutor tem cota, e a função traduz aos poucos.
  - No celular, a página abre, mas o layout é de computador: o título encosta no relógio e o globo fica pequeno.
  - A Netlify põe um botão "Powered by Netlify" no canto.

### ÓRBITA, o robô analista (10/12/2026, pedido do dono; plano e resultados em `docs/ROBO_ANALISTA.md`)

Um personagem de IA (o satélite de pixel art do globo) que lê as notícias do Vigia, liga os pontos entre os países e **fala** em português, com legenda. O dono pediu **IA grátis**.

**Modos:**
- **Ambiente:** comenta sozinho a cada 5 min (3/5/10/15 no painel) e nunca repete. Só fala com a janela à vista, sem ninguém mexendo há 45 s e sem painel aberto. Para quando o dono mexe e no plantão.
- **País:** no clique, uma frase sem IA na hora ("Japão na tela… deixa eu ler as manchetes") e, em 3 a 10 s, a análise. Ela aparece no alto do painel do país e é falada.
- **Panorama** ("para onde o mundo vai"): de 8 em 8 horas com a janela aberta, ou pelo botão no painel. Traz os fios, quem empurra o quê e os próximos passos possíveis.

**Arquivos:**
- **`motor/historias.js`** (sem IA):
  - junta as manchetes do plantão, do resumo e do termômetro em histórias, com a mesma regra do plantão: país e 2 raízes, ou 3 raízes, a até 8 h;
  - cada história tem id estável (`dados/analista/historias.json`), países, organizações (`motor/atores.json`; pessoas não, porque líderes mudam), fontes, tendência (nova, crescendo, esfriando, estável) e **tom obrigatório**;
  - o tom é sério pelo regex `SERIO` (morte, guerra, desastre, ataque, nuclear…) ou pela urgência ≥ 3.
- **`motor/ia.js`**, o provedor trocável e grátis:
  - `claude-cli` é o `claude.exe` do npm com o prompt enxuto: `--tools ""`, `--system-prompt-file`, `--setting-sources ""`, `--strict-mcp-config`, `--json-schema`, `--no-session-persistence`, cwd temporário e prioridade abaixo do normal. Fica em ~1 mil tokens de base e 3 a 5 s por pedido;
  - `gemini` e `groq` são as cotas grátis, com chave no `.env` (`GEMINI_API_KEY`, `GROQ_API_KEY`). O Gemini acha sozinho o modelo "flash-lite". **Não testados:** o dono ainda não criou as chaves;
  - ordem por tarefa (`ANALISTA_ORDEM_AMBIENTE`, `_PAIS`, `_PANORAMA`), cota por dia e por minuto (`dados/analista/uso.json`), cache de 30 min e um pedido por vez (o país fura a fila);
  - login do Claude Code vencido pausa o `claude-cli` por 30 min com o motivo;
  - **nunca usa nada pago.**
- **`motor/env.js`:** lê o `.env` sem biblioteca. O `.env` está no `.gitignore` e não vai para a pasta portátil nem para a web.
- **`motor/analista.js`:**
  - **prompt fixo `SISTEMA`:** regras de fato x leitura, tom, sem partido e sem nota de risco;
  - **esquema JSON:** abertura, fatos e leitura, cada um com `fontes` = ids `m…` das manchetes; mais ligações e continuidade;
  - **`conferir()` (sem IA), recusa:**
    - fonte inexistente;
    - número ou citação fora das manchetes citadas;
    - nome próprio que não está nas manchetes (fora a lista `COMUNS` e os países);
    - leitura sem marca de hipótese;
    - nota ou porcentagem de risco.
    
    Recusou: pede de novo 1 vez, com os erros;
  - **o motor decide:** o tom (citou manchete de história séria → sério, e a abertura brincalhona vira uma de `ABERTURAS_SERIAS`) e o texto falado (`montarFala`);
  - **memória de 7 dias:** `dados/analista/memoria.json`, com os comentários e os 10 últimos panoramas, para o "mais cedo eu falei…";
  - **só trabalha com a janela aberta:** `janelaAte`, renovado a cada pedido da janela. Aí faz o lote do ambiente (4 comentários num pedido, a cada 25 min se a fila baixar), o panorama a cada 8 h e prepara os 4 países mais quentes.
- **`orbita.js`** (janela, carregado depois do script principal):
  - **cartão:** fica na coluna da direita, acima do termômetro; a posição vem por `ResizeObserver` do termômetro. Tem avatar em pixel art, a onda (desenhada no `Orbita.quadro`, chamado pelo `animacoesPequenas`, só enquanto fala e nunca no modo leve), a legenda com FATO/LEITURA e o "baseado em";
  - **voz:** Web Speech API, com a Francisca ou o Antônio "Online (Natural)" do Edge (conferidos neste PC). O `abrir.js` abre o Edge com `--autoplay-policy=no-user-gesture-required`, e o robô fala sem clique. Se o navegador recusar, fica só a legenda até o 1º clique;
  - **painel (`I`):** último comentário, panorama, o que falou hoje, ajustes (em `localStorage` `vigia.orbita`) e a IA em uso;
  - **tecla `S`:** cala ou solta a voz;
  - **ganchos no `vigia-global.html`:** `abrirDetalhe`, `fecharDetalhe`, `montarPainel` (`reanexar`), `abrirVig/Ao/Res`, `mostrarPlantao`, `animacoesPequenas`, o brilho do satélite e as teclas. Ganchos para teste: `Orbita._testar()` e `Orbita._tocar(c)`.

**Rotas:** `/api/analista/{historias[?p=],estado,proximo,pais?p=,panorama (GET; POST faz um novo),historico}`. Na versão web essas rotas não existem, e o ÓRBITA fica escondido.

**Medido em 10/12/2026** (A/B intercalado, com a versão de antes num 2º motor, porque um jogo usava a placa e os watts não serviram):

| Situação | Antes | Agora |
|---|---|---|
| Robô quieto | 5,9% de CPU | 5,4% de CPU (igual) |
| Falando sem parar | 5,6% de CPU | 6,2% de CPU (+0,6 ponto) |
| Modo leve falando | — | +0,9 ponto |

- A placa 3D ficou igual nos dois casos.
- No `claude-cli`, o dia de testes usou 18 pedidos, todos pela assinatura.

**Limites:**
- Números escritos por extenso ("três mil") escapam da conferência, e o nome de uma pessoa que está noutra manchete da mesma lista passa.
- O tom sério vem de palavras: uma tragédia sem nenhuma das palavras sai leve.
- A frase de leitura pode ser fraca ("isso ainda é hipótese").
- O `claude-cli` divide a assinatura com o Escritório Dark, e o login dele vence a cada ~1 mês: o robô avisa no painel e espera.

### Globo no estilo do app de rádio (13/11/2026, pedido do dono)

O dono mostrou um vídeo do Instagram (um app de rádio chamado "E4RTH R4DIO": globo verde de pontinhos, borda brilhando, pixel art, caixa de terminal). Das 4 partes oferecidas, ele escolheu duas: **pontinhos de cidade** e **atmosfera + pixel art**. Não quis os contornos dos países nem a caixa de terminal.
- **Pontinhos:**
  - A terra ficou mais fina e densa: grade de 0,8° (era 1,05°), pontos menores e mais apagados.
  - Por cima vão as **cidades** (`cidades.js`: 1.251 cidades do Natural Earth 50m populated places, domínio público, gerado por `ferramentas/gerar-cidades.js`). Cada cidade vira um aglomerado de 3 a ~22 pontinhos claros, num raio que cresce com a população, com sorteio fixo.
  - `PCI` marca os pontos de cidade, que vão nos baldes `B_CID` (cor `COR_CID`). Cidade continua acesa à noite (mínimo de 55% do brilho) e não aparece no lado de trás do globo.
  - Ficam ~31.500 pontos (eram 10.700). O desenho subiu de ~1,3 para ~2 ms por quadro.
- **Atmosfera:** um anel de luz na borda do globo (gradiente radial de 0,93r a 1,14r) mais uma linha clara em r. No modo leve, só a linha.
- **Pixel art** (`SPRITES`, `sprite()`, `colarSprite()`): desenhos de pixel pintados num canvas pequeno, que passam pelo motor de cor, e colados sem suavizar, com cada pixel inteiro na tela.
  - **Satélite** (`desenharSatelite`): órbita inclinada em volta do globo, uma volta a cada ~50 s, com o caminho pontilhado bem fraco. Atrás do globo ele some. Não aparece no modo leve nem no mergulho.
  - **Disco voador:** no lugar dos cantinhos do cursor da viagem automática (`desenharMarcador`). Viaja na ponta do arco e, ao chegar, paira sobre o país balançando de leve, com as luzes piscando e um facho de luz até o ponto.
- O motor serve o `cidades.js` (está em `PUBLICOS`).

### Motor de cor (13/11/2026, pedido do dono: "um motor RGB para mudar a cor da interface toda")

- **Como usar:** botão "🎨 Cor da interface" no menu da esquerda, ou tecla `K`. Abre uma caixa ao lado com 7 cores prontas (Verde, Ciano, Azul, Anil, Roxo, Rosa, Branco), uma barra com todas as cores e "voltar ao verde". Esc fecha.
- **Como funciona** (`<script>` no `<head>` do `vigia-global.html`, antes de tudo):
  - **Só os verdes mudam** (matiz entre 95° e 170°). O matiz gira de 142° (o `#4ADE80`) para o escolhido, mantendo saturação e claridade. "Branco" zera a saturação.
  - Vermelho do plantão, âmbar dos vigiados, amarelo/laranja do calor e as cores dos assuntos que não são verdes **não mudam**.
  - CSS: o texto do `<style>` é reescrito (`trocarCores`).
  - Canvas (globo, chuva, rótulos): os setters de `fillStyle`, `strokeStyle` e `shadowColor` e o `addColorStop` passam por `corTema`, com cache.
  - `CSSStyleDeclaration.setProperty` também passa (as `--c` dos botões). Cor posta direto em `style.color` precisa de `corTema(...)` à mão; hoje isso vale no selo de tempo e no realce do AO VIVO.
  - Com o verde original, `temaLigado` é falso e nada passa pela troca (custo zero).
- **Onde fica:** `localStorage` `vigia.cor = {h, s}`. A janela da TV (`tv.html`) lê a mesma chave e muda ao vivo (evento `storage`).
- **Cuidado:** um matiz perto do vermelho (0°) ou do âmbar (40°) confunde com o plantão e os vigiados. As cores prontas evitam essa faixa; a barra deixa o dono escolher.

### TV ao vivo (09/11/2026, pedido do dono, fora das fases do plano)

- **O que é:** os canais de notícia de cada país ao vivo, numa janela à parte no visual do Vigia. Só transmissões oficiais no YouTube, de canal verificado e liberadas para tocar fora do YouTube.
- **Como abre:** botão "▶ TV ao vivo" no menu da esquerda, tecla `N`, ou o botão "▶ TV" no painel do país (só aparece nos países da lista). Com um país aberto, a TV já começa nele.
  - `abrirTV(cod)` usa `window.open('', 'vigia-tv', 'popup,…')`: se a janela da TV já existe, só muda o `#BR` (troca de canal sem recarregar). A janela lembra o último canal (`vigia.tv`).
- **Na janela da TV:** `↑ ↓` muda de país, `← →` muda de emissora no país, `M` liga/desliga o som, `/` busca país ou canal. Mostra "lá são 02:14 (madrugada)", para entender quando o canal está em reprise.
- **Som:** o navegador só deixa começar com som depois de um clique na janela. Por isso a TV começa muda, com o botão "🔊 Ligar o som". Depois do primeiro clique, as trocas de canal já saem com som.
- **Fora do ar ou bloqueado:** aparece um aviso em âmbar com as outras emissoras do país. Se o YouTube recusar o player, aparece o botão "↗ Abrir no YouTube", que abre no Brave e para o player daqui, para não tocar dois ao mesmo tempo.
- **Por que o motor procura o vídeo:** o jeito antigo de embutir "o ao vivo do canal" (`embed/live_stream?channel=`) dá erro 150 desde 2025. O player usa `youtube-nocookie.com` e conversa com a página por `postMessage` (estado, mudo, erro), sem a biblioteca do YouTube.
- **Ficaram de fora (conferido em 09/11/2026):** Globo e GloboNews (o ao vivo só existe no Globoplay, com login), Rússia (RT e Rossiya 24 saíram do YouTube), Sky TG24 da Itália (bloqueada no Brasil), Portugal, Chile, África do Sul, Quênia, Israel em inglês e Coreia em inglês (sem ao vivo aberto naquela hora). Para conferir de novo as emissoras da lista: `node ferramentas/conferir-tv.js`. Para achar um canal novo, leia a página `youtube.com/@canal/live` dele e veja se `videoDetails.isLive` é verdadeiro e se `playabilityStatus.playableInEmbed` não é falso.
- **Não confundir com o "modo TV" da Fase 4** (o globo em tela cheia, tecla `F`).

## Desempenho (medido em 08/11/2026)

Limites de quadros por segundo:

| Situação | Normal | Modo leve |
|---|---|---|
| Em uso | 30 | 20 |
| Em outro programa | 12 | 6 |
| Arrastando, dando zoom, mergulhando ou mouse passando pelo globo (o mouse desde 13/11/2026) | 60 | 60 |
| Minimizado ou coberto | 0 | 0 |

- O modo leve também tira a chuva Matrix e a varredura, desenha em resolução normal (DPR 1) e não desenha os pontos do lado de trás do globo.
- Não há `backdrop-filter` nem animações CSS infinitas: elas forçavam a tela inteira a ser recomposta 60 vezes por segundo.
- O glitch do título, o piscar e a faixa rolando andam em JS (`animacoesPequenas`), no mesmo ritmo do globo.

Resultado, medido com `nvidia-smi power.draw`:

| | CPU | RTX a mais |
|---|---|---|
| Versão antiga | 13% | +3,7 W |
| Agora | 5% | +2,3 W |
| Modo leve | 4% | +1,9 W |

Na Intel ficou pior: a placa ficava 51% ocupada, e é ela que desenha a tela do Windows. Para forçar a Intel, coloque `"gpuDedicada": false` em `dados/config.json`.

O motor pesa de 45 a 82 MB de RAM e quase 0% de CPU.

**Fase 1 do portal (08/11/2026, à noite):** sem diferença que dê para medir.
- O PC estava ocupado (vídeo na Brave), então os watts gerais não serviram.
- Mediu-se só o que é do Vigia: CPU e placa 3D por processo (contador do Windows `\GPU Engine(*engtype_3D)\Utilization Percentage`, filtrado pelos PIDs).
- Médias de 3 rodadas, versão antiga contra a nova:

| Medida | Antes | Agora |
|---|---|---|
| Placa 3D | ~19,7% | ~18,8% |
| CPU | ~8% | ~7% (oscilando de 5 a 12% com o PC ocupado) |
| Modo leve, placa 3D | 13,1% | 12,8% |
| Modo leve, CPU | 4,7% | 3,7% |

- Com um ping a cada 1,5 s (bem mais que o real), a placa foi a 23,7%.

**Fase 2 (08/11/2026, de noite, com o PC mais calmo):** médias de 2 rodadas, versão da Fase 1 contra a nova.

| Medida | Antes | Agora |
|---|---|---|
| Em uso, CPU | 4,4% | 3,8% |
| Em uso, placa 3D | 23,2% | 24,7% |
| Modo leve, CPU | 2,7% | 2,2% |
| Modo leve, placa 3D | 16,9% | 16,6% |

- RTX geral de 9,3 a 9,7 W nas duas versões: cerca de +2,2 W sobre a base de 7,3 W, perto da meta de +2,3 W.
- O dia e noite desenha 24 baldes em vez de 6 (+1,5 ponto na placa no modo normal).
- O script de medição é o `medir-fase.js` do teste: ele abre a versão antiga numa porta temporária, mede CPU, placa 3D e RAM por processo, e usa `-ExecutionPolicy Bypass` só no processo.

**TV ao vivo (09/11/2026, de madrugada):** medido só nos processos da cópia de teste do Edge, 30 s cada.

| Situação | CPU | Placa 3D | RTX geral |
|---|---|---|---|
| Nada aberto | 0% | 0% | 8,0 W |
| Só o globo, em uso | 4,0% | 23,6% | 10,3 W (+2,3 W) |
| Só a TV tocando (CNN Brasil) | 2,0% | 13,2% | 9,4 W (+1,4 W) |

- A TV pesa menos que o globo. A janela do globo não mudou (só ganhou um botão), e a TV só gasta enquanto a janela dela está aberta. Fechou, parou.
- A cópia do Edge com a TV ocupou cerca de 730 MB de RAM, a maior parte do player do YouTube.

## Regras de trabalho

- **Nunca mostre nem mande para a janela o token ou o chatId do Telegram.** Eles ficam só em `dados/config.json`. Não imprima esse arquivo.
- **Só mande mensagem no Telegram quando o dono pedir ou aprovar** (testes também).
- **Pergunte antes** de baixar arquivos e antes de mexer em configurações persistentes do Windows (inicialização, registro, atalhos).
- **Antes de mudar uma fase grande, copie para `versoes/`** os arquivos que vão mudar, com o nome `arquivo-AAAA-MM-DD-antes-do-X.ext`.
- Ao editar o `vigia-global.html`, que tem uns 165 KB, leia o trecho antes e use a ferramenta Edit. `sed` e `node -e` já comeram barras invertidas de regex.
- **Para testar a janela:** o painel de navegador do app Claude falha quando está escondido (largura 0) ou em aba de fundo. O que funcionou foi abrir uma cópia de teste no Edge, fora da tela, e apagar a cópia e o perfil depois.
  - A cópia usa `--window-position=-2600,40`, perfil próprio, `--disable-features=CalculateNativeWinOcclusion` e `--remote-debugging-port`.
  - Ela é comandada por um script Node via CDP (`Runtime.evaluate` e `Page.captureScreenshot`; o Node 26 já tem `WebSocket`).
  - Use `#foco` na URL para medir como "em uso" e `#foco-leve` para o modo leve.
  - Para comparar com a versão antiga, sirva o HTML de `versoes/` numa porta temporária, repassando o resto para a 8788.
  - Recarregar a página grava `vigia.ultimaVisita` na saída. Para testar o cartão "fora", mude `ultimaVisita` e chame `depoisDoBoot()`.
- **Cores:** vermelho só no plantão. Em elementos novos, o verde do tema é notícia comum, o âmbar é vigiado e o ciano é natureza (Fase 3).
  - Partes antigas que ainda usam vermelho sem ser plantão: faixa de manchetes, botão e painel AO VIVO, etiqueta URGENTE, "NOVO" no painel do país, risco dos novos no AO VIVO, números dos botões, filtro Conflitos e "fervendo" do termômetro.
  - Só mude essas partes se o dono pedir.
- **Filtros de texto:** cuidado com palavras de duplo sentido. "rodada de negociações" e "jogo político" não são esporte. "Técnico da Nasa" já foi pego por engano pela regra "técnico da", que foi removida. "ao vivo" puxava futebol e foi tirado da lista de urgência.
- **Para colocar uma bandeira**, use o primeiro país do título (`paisesNoTexto` devolve em ordem de posição). Nas notícias do Brasil, o padrão é a bandeira do Brasil.

## Linha do tempo

- **07/11/2026:**
  - O projeto foi trazido de outro projeto para esta pasta própria.
  - Entraram os filtros por assunto, a abertura no Brave, o Termômetro, os Vigiados e os avisos do Windows e do Telegram.
- **08/11/2026:**
  - Plantão com fontes rápidas e tradução.
  - Mergulho nos estados.
  - Teste real no Telegram, que chegou.
  - Painel AO VIVO.
  - Revisão dos filtros: geopolítica virou só diplomacia, o filtro de lixo ficou mais rígido e entraram 5 assuntos novos (Conflitos, Justiça, Ciência, Migração, Religião).
  - Resumo do dia (janela e Telegram).
  - Ligar com o Windows.
  - Versão mais leve.
  - **Fase 1 do plano "cara de portal ao vivo"** (`melhorias-portal.md`): ping, marca na borda, etiqueta de alvo, plantão com câmera e teletipo, selo de tempo, cartão "enquanto você estava fora" e AO VIVO com separadores de hora. O motor passou a mandar `fontes` e `grupo` no AO VIVO.
  - **Fase 2:** "visto em", dia e noite, hora local, relógios do topo, ajuda `?` e arcos (prontos, mas desligados até o dono aprovar os exemplos). **A Fase 3 espera a aprovação do dono.**
- **09/11/2026:**
  - **TV ao vivo** (pedido do dono): janela à parte com 68 emissoras de 35 países, tecla `N` e botão "▶ TV" no painel do país. Os arcos continuam desligados e a Fase 3 continua esperando a aprovação.
  - **Termômetro parado depois de ligar o PC** (corrigido): o motor liga junto com o Windows e o termômetro media 3 s depois, antes de o Wi-Fi conectar. A medição falhava e só tentava de novo 15 min depois, com a caixa vazia. Agora tenta de novo logo (30 s, 1 min, 2 min, 5 min…) e já mostra a última medição guardada. Os Vigiados também conferem de novo em 2 min. As linhas de erro do termômetro no `motor.log` agora têm a hora.
- **12/11/2026:**
  - O projeto foi para o GitHub (`Ogfreitas/VIGIAGLOBAL`, público), com `README.md` e `HANDOFF.md`.
  - **Globo em relevo** (pedido do dono): testado (curvas de nível do relevo real). Backups em `versoes/*-2026-11-12-antes-do-relevo.*`.
- **13/11/2026:**
  - Mais duas rodadas no relevo (câmera em voo único, estados em destaque). O dono não gostou e pediu **"volta sem relevo"**: voltou o globo de pontinhos.
  - Ficaram o **motor de cor** (tecla `K`) e as correções de engasgo (largura guardada e mapa pedido antes das notícias).
  - **Globo no estilo do app de rádio** (vídeo do Instagram que o dono mostrou): pontinhos mais finos, cidades brilhando (Natural Earth), atmosfera na borda, satélite e disco voador em pixel art.
- **17/11/2026:** enviado ao GitHub (`209bb65`). **VigiaGlobal.exe** para levar a outro computador (`ferramentas/gerar-exe.js` + `ferramentas/lancador.cs`).
  - No mesmo dia, o Kaspersky de outro PC acusou o .exe de vírus. Foi conferido como falso positivo.
  - O .exe virou **pasta portátil** (`ferramentas/gerar-pacote.js` → `dist/VigiaGlobal.zip`).
  - Também mudou: aviso do Windows sem `-EncodedCommand`, `reg add` só uma vez, e o motor checa o `Host` e não cai com URL quebrada.
  - **Versão web na Netlify** (só leitura): https://vigia-global-3abeedf6.netlify.app. Usa `netlify/functions/api.js` com o mesmo motor, `ferramentas/gerar-web.js`, `netlify.toml` e o modo `WEB` na janela e na TV. Backups em `versoes/*-2026-11-17-antes-da-web.html`.
  - Backups: `versoes/*-2026-11-13-com-relevo.*` (a versão com relevo) e `versoes/*-2026-11-13-antes-do-rgb.*`.
- **10/12/2026:** **ÓRBITA, o robô analista** (teclas `I` e `S`), com IA grátis (Claude Code do PC; Gemini e Groq opcionais) e voz Natural do Edge. Um commit por fase (`77af746`, `212910f`, `8cccad9` e o da documentação). Backups em `versoes/*-2026-12-10-antes-do-robo.*`.

## Ideias que ainda não foram feitas

As próximas fases já estão planejadas em `melhorias-portal.md`:
- **Fase 3:** replay 24 h, terremotos e alertas, seguir uma história.
- **Fase 4:** visão de dentro, modo TV e fotos.

Outras ideias, para oferecer só se o dono pedir:

- "Onde o mundo fala de X": digitar um assunto e o globo acende os países que falam dele.
- Faixa de mercado: dólar, bolsa, bitcoin, petróleo. O plano deixou de fora: mercado é assunto do Escritório Trader. Se for feita, vira um item separado.
- Terremotos e desastres em tempo real (USGS / GDACS) no globo.
- Ficha do país: capital, população, moeda, governo.
- "Visão de dentro": a mesma história contada pela imprensa local do país.
- A mesma história em várias fontes, lado a lado.
- Salvar notícia para ler depois.
- Bolsas abertas por fuso (o plano deixou de fora, como a faixa de mercado).
