# Vigia Global: documento de handoff

Este documento é para **quem vai continuar o projeto**: uma pessoa programadora ou o Claude Code. Ele explica para que o Vigia serve, como funciona por dentro, onde está cada coisa, quais regras não podem ser quebradas e o que falta fazer.

> **Situação em 12/11/2026:** funcionando no PC do dono, ligado junto com o Windows. As fases 1 e 2 do plano [`melhorias-portal.md`](melhorias-portal.md) e a TV ao vivo estão prontas. A Fase 3 espera a aprovação do dono.

---

## 1. Em 30 segundos

- **O que é:** um portal de notícias do mundo em forma de globo 3D. Funciona como um app de Windows, mas por dentro é uma página web servida por um motor Node local.
- **Para quem:** o dono, que não é programador. Explique sempre **o que muda para ele**, em português simples, e não o código.
- **Sem IA e sem chave de API:** tudo vem de RSS público. O Claude só entra quando o dono pede mudanças.
- **Sem dependências:** só Node puro (`http`, `fs`, `fetch` nativo) e um único HTML com canvas. Não há `npm install`. **Não adicione bibliotecas.**
- **Duas partes:**
  1. **Motor** (`servidor.js` + `motor/*`), em Node, escondido, em `127.0.0.1:8788`. Ele busca, mede, vigia e avisa.
  2. **Janela** (`vigia-global.html`, uns 200 KB), aberta numa janela `--app` do Edge. A **TV** (`tv.html`) abre em outra janela.

## 2. Arquitetura

```mermaid
flowchart LR
  subgraph Fontes["Fontes públicas (internet)"]
    GN["Google Notícias RSS<br/>(busca por país/assunto)"]
    RAP["Fontes rápidas RSS<br/>Reddit · BBC · Al Jazeera<br/>g1 · CNN Brasil · DW"]
    GT["Google Tradutor<br/>(gtx, grátis)"]
    YT["YouTube<br/>(página /live dos canais)"]
  end

  subgraph Motor["Motor · Node, 127.0.0.1:8788"]
    API["servidor.js<br/>rotas /api"]
    NOT["noticias.js<br/>fila de 4 + cache 15 min"]
    CAL["calor.js<br/>Termômetro (15 min)"]
    SEN["sentinela.js<br/>Vigiados (15 min)"]
    PLA["plantao.js<br/>Plantão + AO VIVO (2–4 min)"]
    RES["resumo.js<br/>Resumo do dia"]
    TVJ["tv.js<br/>acha o vídeo ao vivo"]
    AVI["avisos.js"]
    DADOS[("dados/<br/>config, vigiados,<br/>histórico, estado")]
  end

  subgraph Telas["No PC do dono"]
    JAN["vigia-global.html<br/>(globo, painéis)"]
    TV["tv.html<br/>(player YouTube)"]
    WIN["Aviso do Windows"]
    BRAVE["Brave<br/>(abre a notícia)"]
  end
  TG["Telegram<br/>(celular)"]

  GN --> NOT --> CAL & SEN & RES
  RAP --> PLA
  GT --> PLA
  PLA --> SEN & RES
  YT --> TVJ
  CAL & SEN & PLA & RES --> AVI
  AVI --> WIN & TG
  CAL & SEN & PLA & RES --- DADOS
  JAN -- "GET /api/..." --> API
  TV -- "GET /api/tv" --> API
  API --> NOT & CAL & SEN & PLA & RES & TVJ
  API -- "POST /api/abrir" --> BRAVE
```

**Como ele liga:**
- `abrir.js` confere `/api/saude`. Se o motor não responde, liga o `servidor.js` destacado, com o log em `dados/motor.log`, e espera ele subir.
- Depois abre o Edge com `--app=http://localhost:8788`, perfil próprio em `%LOCALAPPDATA%\VigiaGlobal\janela-edge`, a RTX forçada e um Edge enxuto.
- Com `--sem-janela`, só liga o motor. É assim que o atalho da inicialização do Windows chama.

## 3. Mapa dos arquivos

| Arquivo | Para que serve |
|---|---|
| `servidor.js` | Servidor http e rotas da API (seção 5). Serve só os arquivos da lista `PUBLICOS` e os `estados/XX.json`. |
| `abrir.js` | Liga o motor e abre a janela (veja acima). |
| `vigia-global.html` | **Toda a interface** num arquivo: canvas do globo, CSS e JS. |
| `tv.html` | Janela da TV ao vivo (`/tv`). |
| `motor/noticias.js` | Google Notícias RSS em pt-BR: `buscaUrl`, `lerFeed`, fila (`naFila`, 4 ao mesmo tempo), cache de 15 min, as 15 `CATEGORIAS`, `buscar`, `buscarEstado` e `linkSeguro` (lista dos links que podem ser abertos). |
| `motor/paises-texto.js` | `paisesNoTexto(titulo)`: países citados (nome, apelido, gentílico, capital), em ordem de posição. `ehFora(titulo)`: filtro de lixo (esporte, novela, loteria…). |
| `motor/paises.json` | Os 175 países (código → nome). |
| `motor/calor.js` | **Termômetro:** 16 buscas mundiais a cada 15 min, contagem por país e histórico de 100 leituras. `esquentou(cod)` e `maisAquecidos()`. Se a medição falha, tenta de novo em 30 s, 1 min, 2 min e depois a cada 5 min. |
| `motor/sentinela.js` | **Vigiados:** confere os países e palavras do dono a cada 15 min (pode ser 10, 30 ou 60). Na 1ª vez de cada vigiado só "semeia", sem avisar. Só avisa notícia de até 6 h. Também recebe na hora o que chega pelo Plantão (`doPlantao`). |
| `motor/plantao.js` | **Plantão:** 8 fontes rápidas a cada 2–4 min, com ETag, recuo em 429 e tradução. Agrupa as notícias da mesma história numa janela de 3 h. Com 3 ou mais fontes e urgência, vira plantão. Alimenta a faixa e o AO VIVO de 12 h (`fontes`, `grupo`, `vistoEm`). |
| `motor/fontes-pais.js` | O país de cada veículo, para o "visto em". **Sem certeza, fica sem país.** |
| `motor/traduzir.js` | Traduz as manchetes em inglês (Google `client=gtx`), no máximo 60 a cada 10 min, com cache. |
| `motor/resumo.js` | **Resumo do dia:** 10 histórias do Mundo e 5 do Brasil. Manda no Telegram 1 vez por dia, no horário escolhido. |
| `motor/avisos.js` | Toast do Windows e Telegram (`sendMessage`). O toast sai num PowerShell que recebe o script em texto aberto pela entrada (`-Command -`), **nunca** com `-EncodedCommand` ou `-WindowStyle Hidden`, porque antivírus desconfia. O AUMID `VigiaGlobal` é gravado no registro só uma vez por pasta (marca em `dados/avisos-registrado.txt`). O clique no toast abre o link. |
| `motor/brave.js` + `trazer-brave.cs` | Abre o link no Brave e traz a janela dele para a frente. O `.exe` é compilado sozinho no 1º uso pelo `csc.exe` do .NET Framework do Windows (não vai para o git nem para a pasta portátil; sem o `.cs`, o motor não compila nada). |
| `motor/tv.js` | **TV ao vivo:** `LISTA` com 35 países e 68 canais (id `UC…` fixo). `aoVivo(id)` lê `youtube.com/channel/<id>/live` e devolve `videoId`, título, quantos assistem e se toca fora do YouTube. Cache de 10 min (2 min se estava fora do ar). |
| `motor/historias.js` · `motor/atores.json` | **Robô analista, sem IA:** junta as manchetes do plantão, do resumo e do termômetro em histórias (id estável, países, organizações, fontes, tendência e tom obrigatório: sério em tragédia). |
| `motor/ia.js` · `motor/env.js` | IA **grátis** e trocável: `claude-cli` (Claude Code do PC, prompt enxuto com esquema JSON), `gemini` e `groq` (cotas grátis, chave no `.env`, fora do git). Corrente de reservas, cota por dia, cache, um pedido por vez. Nunca usa nada pago. |
| `motor/analista.js` | **ÓRBITA:** comentários do ambiente em lote, do país no clique, panorama de 8 em 8 h, memória de 7 dias (`dados/analista/`). A conferência sem IA recusa fonte, número, citação ou nome fora das manchetes e leitura sem marca de hipótese. O motor decide o tom e monta a fala. |
| `orbita.js` | O ÓRBITA na janela: cartão com voz (Web Speech, voz Natural do Edge) e legenda FATO/LEITURA, bloco no painel do país, painel na tecla `I` e `S` para calar. Plano e medições em `docs/ROBO_ANALISTA.md`. |
| `estados/XX.json` | Contornos dos estados de 175 países (Natural Earth, domínio público, 3,9 MB). |
| `ferramentas/gerar-pacote.js` · `ferramentas/lancador.cs` | Montam a **pasta portátil** `dist/VigiaGlobal/` e o `dist/VigiaGlobal.zip` (~39 MB, fora do git) para levar o Vigia a outro PC com Windows. A pasta tem o `Vigia Global.exe` (um lançador que só roda `app\node.exe app\abrir.js`), um `LEIA-ME.txt` e a `app/`, com o Node assinado dentro. Não instala nada. Era um .exe que se instalava sozinho, mas o Kaspersky acusou como vírus (falso positivo; ver `CLAUDE.md`, 17/11/2026). |
| `cidades.js` · `ferramentas/gerar-cidades.js` | As 1.251 cidades que brilham no globo (Natural Earth populated places, domínio público, 23 KB) e o script que gera o arquivo. |
| `ferramentas/gerar-relevo.js` | Do globo em relevo (**desligado** em 13/11/2026): gera curvas de nível a partir do Terrain Tiles (AWS Open Data / Mapzen) na pasta `relevo/`, que fica só no PC (`.gitignore`). Guardado para o caso de o dono querer de volta. |
| `ferramentas/reiniciar-motor.js` | Para o motor, liga de novo e confere `/api/saude`. |
| `ferramentas/conferir-tv.js` | Confere se as 68 emissoras estão no ar e tocam fora do YouTube. |
| `ferramentas/converter-estados.js` | Gera os `estados/*.json` de novo a partir do Natural Earth. |
| `config.exemplo.json` | Modelo do `dados/config.json`. |
| `CLAUDE.md` | Contexto completo para o Claude Code: regras, medições de desempenho e linha do tempo. **Leia junto com este arquivo.** |
| `melhorias-portal.md` | O plano em 4 fases, com as regras de cada uma. |
| `motor/dados.js` | Onde fica a pasta `dados/`. Com `VIGIA_DADOS`, a versão web usa uma pasta temporária e nunca toca a de verdade. |
| `netlify/functions/api.js` · `netlify.toml` · `ferramentas/gerar-web.js` | **Versão web** na Netlify, só leitura: https://vigia-global-3abeedf6.netlify.app. A função responde o `/api/*` com o mesmo `motor/`, com `VIGIA_WEB=1` (sem avisos nem Telegram) e prazo de 10 s. O `gerar-web.js` monta a `dist/web` só com a janela, a TV, as cidades e os mapas. Publicar: `npx netlify-cli deploy --prod`. A janela e a TV têm o modo `WEB` (fora do localhost ou com `?web`): links em aba nova, sem vigiados. Detalhes no `CLAUDE.md`. |

**Fora do git** (veja o `.gitignore`):
- `dados/`, que tem os segredos e o estado;
- `versoes/`, com os backups locais;
- `motor/trazer-brave.exe`;
- `dist/`, com a pasta portátil e a versão web;
- `.netlify/`;
- `netlify/functions/estados-nomes.json`, gerado.

## 4. Os ciclos do motor (o que roda sozinho)

| Quem | Quando | O que faz |
|---|---|---|
| Termômetro (`calor.js`) | 3 s depois de ligar, depois a cada 15 min | 15 buscas por assunto + seção Mundo, conta os países e grava em `dados/calor-*.json` |
| Vigiados (`sentinela.js`) | 1 min depois de ligar, depois a cada N min (padrão 15) | Busca cada palavra e país (com termos urgentes) e avisa o que é novo |
| Plantão (`plantao.js`) | Confere a cada 30 s quais fontes já "venceram" (2–4 min cada) | Lê as fontes, traduz, agrupa e decide se é plantão. Repassa o que chegou para os Vigiados |
| Resumo (`resumo.js`) | Monta 90 s depois de ligar e confere o horário a cada 1 min | Manda no Telegram no horário (até 6 h depois, se o PC ligou tarde) |
| TV (`tv.js`) | **Só quando alguém escolhe uma emissora** | Lê a página `/live` do canal. Parado, não gasta nada |

O motor ocupa de 45 a 82 MB de RAM e quase 0% de CPU.

## 5. Rotas da API

Todas ficam em `http://127.0.0.1:8788`. Os `POST` só aceitam `Origin` do próprio Vigia e `Content-Type: application/json`.

| Rota | O que devolve ou faz |
|---|---|
| `GET /api/saude` | `{ok, app, assuntos, brave}` |
| `GET /api/noticias?p=JP&cats=economia,tecnologia[&e=Estado]` | Manchetes do país ou do estado, por assunto (o estado precisa existir no mapa) |
| `GET /api/calor` | Termômetro: `{em, paises: {US: {total, cats, top}}, max, falhas}` |
| `GET /api/plantao?p=&e=` | Faixa, plantões e estado das fontes rápidas (filtrado por país ou estado) |
| `GET /api/aovivo` | Lista AO VIVO das últimas 12 h |
| `GET /api/resumo` · `POST /api/resumo/enviar` | Resumo do dia · manda agora no Telegram |
| `GET`/`POST /api/vigiados` · `POST /api/vigiados/testar` | Lê e grava os vigiados · manda um aviso de teste |
| `POST /api/abrir` `{link}` | Abre no Brave. Só aceita links que passam por `linkSeguro` (manchetes conhecidas e `youtube.com/watch?v=<id>`) |
| `GET /api/tv` · `GET /api/tv/aovivo?c=<UC…>[&denovo=1]` | Lista de emissoras · o vídeo ao vivo de um canal (só canais da lista) |
| `GET /api/quadros` | `{BR: [lon, lat, raio], ...}`: o enquadramento de cada país, para a câmera do mergulho |
| `GET /api/analista/historias[?p=XX]` | As histórias do robô (sem IA) |
| `GET /api/analista/estado` · `/proximo` · `/pais?p=XX` · `/historico` | ÓRBITA: provedores e fila · o próximo comentário do ambiente · o comentário do país (`{pendente}` enquanto prepara) · o que ele já falou |
| `GET`/`POST /api/analista/panorama` | O último panorama · `POST` faz um novo (só da janela do Vigia) |
| `/`, `/tv`, `/estados/XX.json`, ícones | Arquivos públicos. Qualquer outro caminho devolve 404 |

## 6. A janela (`vigia-global.html`)

- **Globo:** projeção ortográfica com ~31.500 pontos em canvas, desenhados em "baldes" por profundidade, luz (dia e noite) e calor (`BALDES`).
  - Os pontos são a grade de terra a cada 0,8° mais as cidades de `cidades.js`, em aglomerados claros (`PCI`, `B_CID`).
  - Tem atmosfera na borda, satélite e disco voador em pixel art (`SPRITES`, `desenharSatelite`, `desenharMarcador`), chuva Matrix, varredura e viagem automática entre países.
  - Um **globo em relevo** (curvas de nível do relevo real) foi testado em 12 e 13/11/2026 e desligado a pedido do dono. A versão completa está guardada em `versoes/vigia-global-2026-11-13-com-relevo.html`, com a pasta `relevo/` (fora do git) e o `ferramentas/gerar-relevo.js`. As lições estão no `CLAUDE.md`.
- **Quadros por segundo controlados:**
  - em uso, 30; com outro programa na frente, 12; minimizado, 0;
  - 60 arrastando, mergulhando ou com o mouse passando pelo globo;
  - no modo leve, 20 e 6.
  - Os efeitos de DOM andam no mesmo relógio do globo (`efeito()` / `rodarEfeitos()` / `animacoesPequenas`).
  - **Nunca leia `offsetWidth`/`clientWidth` dentro do quadro:** use `largura()` (`ResizeObserver`). Ler a cada quadro forçava o navegador a recalcular a página e engasgava.
- **Fase 1 (portal ao vivo):** ping de notícia nova (`/api/aovivo`), marca `[JP]` na borda, etiqueta de alvo, plantão com câmera (`girarAte`) e teletipo, selo de tempo (`selo()`), cartão "enquanto você estava fora" e separadores de hora no AO VIVO.
- **Fase 2 (credibilidade):** "visto em" (`vistoEmEl`), dia e noite (`calcularLuz`, `posicaoDoSol`), hora local com a capital (`CAPITAL`, `horaLocal`), relógios no topo, ajuda `?` e **arcos entre países (prontos, mas desligados)**.
- **Mergulho:** ao clicar num país, carrega `estados/XX.json`, desenha os estados com efeito de radar e busca as notícias do estado.
  - O mapa é pedido antes das 15 buscas de notícias do painel e já começa a carregar com o mouse parado 250 ms em cima do país (`preCarga`). O navegador só abre 6 conexões por vez.
- **TV:** `abrirTV(cod)` reaproveita a janela `vigia-tv` (`window.open('', 'vigia-tv', …)`). Se ela já está aberta, só troca o `#BR`.
- **Motor de cor** (tecla `K`, `<script>` no `<head>`): troca só os verdes da interface pelo matiz escolhido, no CSS (texto do `<style>` reescrito) e no canvas (setters de `fillStyle`/`strokeStyle` passam por `corTema`). Plantão, vigiados, calor e cores de assunto não mudam. A TV segue a mesma cor (`vigia.cor`).
- **O que fica salvo no navegador** (`localStorage`): `vigia.cor` (cor da interface), `vigia.leve`, `vigia.som`, `vigia.filtro`, `vigia.calor`, `vigia.arcos`, `vigia.relogios`, `vigia.tv`, `vigia.ultimaVisita`, `vigia.vistoAte`, `vigia.plantoes`, `vigia.resumoVisto`, `vigia.aovivoAba` e `vigia.aovivoVisto`.

### TV ao vivo (`tv.html` + `motor/tv.js`)

- O jeito antigo de embutir "o ao vivo de um canal" (`embed/live_stream?channel=`) **dá erro 150 desde 2025**. Por isso o motor lê a página `/live` do canal, tira o `videoId` de `ytInitialPlayerResponse` e a janela embute `youtube-nocookie.com/embed/<videoId>`.
- A página fala com o player por `postMessage` (`listening`, `mute`/`unMute`, `infoDelivery`, `onError`), sem a biblioteca do YouTube.
- O navegador só deixa tocar com som depois de um clique. Por isso a TV começa muda, com o botão "🔊 Ligar o som".
- **Ficaram de fora:** Globo e GloboNews (só Globoplay, com login), RT e Rossiya 24 (saíram do YouTube), Sky TG24 (bloqueada no Brasil) e alguns países sem ao vivo aberto. No Brasil, o padrão é a CNN Brasil.
- **Manutenção:** canais mudam. Rode `node ferramentas/conferir-tv.js`. Para trocar um canal, edite a `LISTA` em `motor/tv.js`, usando o id `UC…` e não o @nome.

## 7. A pasta `dados/` (não vai para o git)

Ela é criada sozinha. Num PC novo, só o `config.json` precisa ser feito à mão, e só se quiser o Telegram.

| Arquivo | Conteúdo | Segredo? |
|---|---|---|
| `config.json` | `{telegram: {token, chatId}, gpuDedicada}` | **SIM.** Nunca mostre, imprima nem mande para a janela |
| `vigiados.json` | Países, palavras, avisos, intervalo, plantão e resumo do dono | Pessoal |
| `vistos.json` / `achados.json` | O que os Vigiados já viram e os avisos já dados | Não |
| `calor-historico.json` / `calor-atual.json` | Leituras do termômetro e a última medição | Não |
| `plantao.json` / `resumo.json` | Estado do Plantão e do Resumo | Não |
| `motor.log` | Saída do motor | Não |

## 8. Regras que não podem ser quebradas

1. **Segurança:**
   - O token e o chatId do Telegram ficam **só** em `dados/config.json`: nunca no código, na janela, em log ou no git.
   - Mensagem no Telegram, inclusive de teste, **só com o OK do dono**.
   - Pergunte antes de baixar arquivos e antes de mexer em inicialização, registro ou atalhos do Windows.
2. **Desempenho:**
   - Nada de animação CSS infinita e nada de `backdrop-filter`: eles forçavam a tela a ser recomposta 60 vezes por segundo.
   - Tudo anima pelo relógio do globo, e **parado não gasta nada**.
   - Meta: o globo em uso custa no máximo ~5% de CPU e ~+2,3 W na RTX.
   - Meça antes e depois. As tabelas estão no `CLAUDE.md`.
3. **Cores com significado:**

   | Cor | Significado |
   |---|---|
   | Vermelho | **Só plantão** |
   | Verde | Notícia comum |
   | Âmbar | Vigiado |
   | Ciano | Natureza (Fase 3) |

4. **Teclas:** confira se a tecla está livre antes de usar. `K` é o motor de cor. `H` está reservada para o replay (Fase 3) e `F` para o modo TV (Fase 4).
5. **Plano:** uma fase de `melhorias-portal.md` por vez, e só com a aprovação do dono.
6. **Backup:** antes de uma mudança grande, copie os arquivos para `versoes/arquivo-AAAA-MM-DD-antes-do-X.ext`. Com o git, um commit antes também serve.
7. **Edição do HTML grande:** leia o trecho antes e edite com uma ferramenta de edição exata. `sed`, heredoc e `node -e` já comeram barras invertidas de regex.
8. **Filtros de texto:** cuidado com duplo sentido. "rodada de negociações" e "jogo político" não são esporte, e "ao vivo" puxava futebol.
9. **Idioma:** tudo em português do Brasil: a interface, os comentários e as respostas ao dono.

## 9. Como testar

- **Motor:** `node ferramentas/reiniciar-motor.js`. Depois abra `http://127.0.0.1:8788/api/saude` e as outras rotas. O log fica em `dados/motor.log`.
- **Janela:** o que funcionou foi uma **cópia do Edge fora da tela**, com perfil próprio e comandada por CDP:
  - Abra com `--window-position=-2600,40 --user-data-dir=<perfil temporário> --remote-debugging-port=9333 --disable-features=CalculateNativeWinOcclusion`.
  - Comande com `Runtime.evaluate` e `Page.captureScreenshot`. O Node 26 já tem `WebSocket`.
  - Use `#foco` na URL para medir como "em uso" e `#foco-leve` para o modo leve.
  - Apague o perfil depois.
  - O painel de navegador embutido do app Claude falha quando está escondido.
- **TV:** `node ferramentas/conferir-tv.js` (68/68 em 09/11/2026). Nos testes automáticos, substitua o `window.open` para não abrir uma janela de verdade.
- **Desempenho:** CPU e placa 3D por processo (contador `\GPU Engine(*engtype_3D)\Utilization Percentage`, filtrado pelos PIDs do Edge), mais `nvidia-smi --query-gpu=power.draw`.

## 10. Estado atual e próximos passos

**Pronto:**
- globo;
- motor de cor (tecla `K`);
- notícias por país e estado, com 15 assuntos;
- Termômetro, Vigiados, Plantão, AO VIVO e Resumo do dia;
- avisos do Windows e do Telegram;
- modo leve;
- Fase 1 e Fase 2 do plano;
- TV ao vivo (68 emissoras);
- recuperação depois de ligar o PC sem internet.

**Esperando o dono:**
- **Ligar os arcos entre países** (`vigia.arcos`, hoje desligados). Se ele aprovar, tirar os arcos decorativos aleatórios (`novoArco`), que podem ser confundidos com os de verdade.
- **Fase 3:** replay das últimas 24 h (tecla `H`), terremotos e alertas (USGS / GDACS, em ciano) e "seguir uma história".
- **Fase 4** (opcional): visão de dentro, modo TV (tecla `F`) e fotos em verde.

**Ideias guardadas** (oferecer só se o dono pedir): "onde o mundo fala de X", ficha do país, a mesma história em várias fontes lado a lado e salvar para ler depois. Mercado (dólar, bolsa, cripto) é assunto de outro projeto do dono e ficou de fora de propósito.

## 11. Armadilhas já conhecidas

| Problema | O que fazer |
|---|---|
| O PC liga e o motor sobe antes do Wi-Fi | Já resolvido: termômetro e vigiados tentam de novo logo, e a última medição volta do disco. |
| Reddit devolve 429 | O Plantão espera mais (até 20 min) para aquela fonte. Não diminua os intervalos. |
| O Google Tradutor limita | No máximo 60 traduções a cada 10 min, com cache. |
| Emissora some ou para de deixar embutir | `conferir-tv.js` e trocar na `LISTA`. Erro 150/101 = o canal não deixa tocar fora do YouTube. |
| O YouTube nem sempre manda quantos assistem | A janela só esconde o número. |
| Reiniciar o motor | Apaga da memória o Plantão e o AO VIVO. Eles voltam em 1 a 2 minutos. |
| O tradutor escreve em português de Portugal ("Irão", "Benim") | Já está em `paises-texto.js`. Ao ver outro caso, acrescente lá. |

---

*Mantenha este arquivo, o `README.md` e o `CLAUDE.md` atualizados a cada mudança, com data, na linha do tempo do `CLAUDE.md`.*
