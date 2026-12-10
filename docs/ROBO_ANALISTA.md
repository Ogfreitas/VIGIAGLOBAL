# Robô analista do Vigia: plano (03/12/2026)

> **Estado (10/12/2026):** **construído**, nas fases 0 a 4, com o plano grátis (seção 4). Resultados, medições e exemplos reais estão na seção 11, no fim.
> Leia junto com o `CLAUDE.md` e o `melhorias-portal.md`, que continuam valendo (desempenho, cores com significado, andares da tela).

## 1. O que é

Um personagem de IA, o **analista**, que:
- lê as notícias que o Vigia já junta;
- liga os pontos ("a China faz X porque os EUA querem Y");
- fala em voz alta, em português do Brasil, com legenda num painel de terminal.

Ele tem três modos:

| Modo | Quando | O que faz |
|---|---|---|
| **Ambiente** | ninguém mexendo na janela | comenta sozinho a cada X minutos (padrão 5) uma história do mundo; nunca repete; espera você parar de mexer |
| **País** | você clica num país | fala na hora sobre aquele país, no tom certo, e explica as ligações com outros países |
| **Panorama** | de tempos em tempos (padrão 3 vezes ao dia) ou no botão | "para onde o mundo vai": os fios principais, quem empurra o quê, próximos passos *possíveis* |

Regras que não mudam:
- toda frase vem das notícias do Vigia e mostra a lista **"baseado em"**;
- **FATO** (o que a notícia diz) fica separado de **LEITURA** (a interpretação dele, com "parece que", "provavelmente", "minha leitura é");
- nunca inventa notícia, número, citação ou evento;
- explica os motivos de cada lado, sem tomar partido;
- tom leve em economia, tecnologia, diplomacia e curiosidades; **sério** em mortes, guerras, desastres, atentados e tragédias, sem piada com vítima;
- nada de índice de tensão ou nota de risco (decisão do `melhorias-portal.md`, "Fica de fora");
- etiqueta fixa: **"Análise gerada por IA — pode errar"**.

## 2. O que já existe no Vigia (lido em 03/12/2026)

- **Estrutura:**
  - motor em Node puro (`servidor.js` + `motor/*.js`), sem dependências;
  - janela em um HTML só (`vigia-global.html`), aberta no Edge `--app`;
  - versão web na Netlify (função `netlify/functions/api.js`, só leitura).
- **Fontes de notícia:**
  - Google Notícias por país e assunto (`noticias.js`, cache 15 min);
  - 8 fontes rápidas a cada 2–4 min (`plantao.js`): Reddit, Al Jazeera, BBC, g1, CNN Brasil, DW e Google Notícias da última hora. Elas trazem as manchetes de 24 h, a tradução das urgentes, os países citados e a "urgência".
- **Histórias e cobertura:** o `plantao.js` já agrupa as manchetes em histórias:
  - `gruposDaLista`: mesmo país e 2 raízes de palavra em comum, ou 3 raízes, em até 3 h;
  - para cada história: quantas fontes deram e de que países veio a cobertura ("visto em").
- **Termômetro:**
  - `calor.js`: manchetes por país e assunto nas últimas 24 h;
  - histórico de ~25 h em `dados/calor-historico.json` (leituras de 15 min);
  - já calcula "esquentou" e os países que mais subiram.
- **Resumo do dia:** `resumo.js` monta as 10 maiores histórias do mundo e as 5 do Brasil, com o número de fontes.
- **Clique no país:** `abrirDetalhe(p)` abre o painel da direita e busca `/api/noticias` (15 assuntos) e `/api/plantao?p=`.
- **Desempenho:**
  - meta de ~5% de CPU e +2,3 W com o globo em uso;
  - toda animação roda no laço do globo (`animacoesPequenas`), sem animação CSS infinita;
  - 0 fps minimizado.
- **Teclas livres:** B, I, O, P, Q, S, U, W, X, Y, Z (H e F estão reservadas).

**Não existem ainda:**
- **os feeds de desastre (USGS, GDACS):** são o item 3.2 do plano do portal, não feito. O robô funciona sem eles e passa a usá-los quando existirem (sempre em tom sério);
- **o "modo TV":** o item 4.2, também não feito. Existe só a janela "TV ao vivo".

**Pendência de git:** as mudanças de 17/11 ainda não foram commitadas: pasta portátil, versão web na Netlify, correções do Telegram e do motor. Vão num commit próprio, antes da fase 1.

## 3. Arquitetura e caminho dos dados

```mermaid
flowchart LR
  F[fontes rápidas<br/>plantao.js] --> H
  G[Google Notícias<br/>noticias.js / resumo.js] --> H
  T[termômetro + histórico 24 h<br/>calor.js] --> H
  H[historias.js<br/>histórias, atores, tendência<br/>sem IA] --> A
  M[(memória do analista<br/>dados/analista/)] --> A
  A[analista.js<br/>escolhe o que comentar,<br/>monta o pedido] --> I[ia.js<br/>provedor trocável]
  I --> V[conferência sem IA<br/>fontes, números, citações, tom]
  V -->|aprovado| M
  V --> R[/api/analista/*/]
  R --> J[janela: painel terminal<br/>+ voz Web Speech + legenda]
```

### 3.1 Histórias (`motor/historias.js`, sem IA, custo quase zero)

- Junta numa lista só as manchetes do plantão (24 h), as do resumo do dia e as manchetes do termômetro.
- Agrupa em **histórias** com a mesma regra do plantão: país + raízes de palavras. O mesmo fato em várias fontes vira uma história só.
- A história mantém o **mesmo id** de um ciclo para o outro: ela é casada com a anterior quando metade das manchetes ou das raízes coincide.
- **Cada história tem:**
  - título principal, de preferência em português;
  - as manchetes com id curto (`m12`), fonte, hora, link e original em inglês;
  - países, número de fontes e "visto em";
  - urgência e assunto.
- **Atores:**
  - os países, pelo `paisesNoTexto`;
  - as organizações, por uma lista fixa (`motor/atores.json`: ONU, OTAN, UE, OPEP, FMI, OMS, BRICS, G7, G20, Fed, BCE, Hamas, Hezbollah…);
  - pessoas: não há lista fixa, porque líderes mudam. O modelo tira os nomes das próprias manchetes, e a conferência exige que eles estejam lá.
- **Tendência**, sem nota nem índice:
  - **nova:** primeira manchete há menos de 3 h;
  - **crescendo:** mais manchetes nas últimas 3 h que nas 9 h anteriores, ou mais fontes;
  - **esfriando:** o contrário;
  - **estável.**
  - Para países, usa também o histórico de 24 h do termômetro ("esquentou").
- **Tom obrigatório, decidido pelo motor antes da IA:** se a história tem urgência forte ou palavras como mortos, guerra, atentado, terremoto, enchente ou massacre, o tom é **sério** e a IA não pode trocar.

### 3.2 Provedor de IA trocável (`motor/ia.js`)

Uma função só: `gerar({ tarefa, modelo: 'rapido' | 'forte', sistema, entrada, esquema })`, que devolve JSON.

| Provedor | Como | Para quê |
|---|---|---|
| `claude-cli` | `claude -p --model haiku/sonnet --output-format json` (o Claude Code que já está neste PC, na sua assinatura) | **grátis e já funciona hoje**: panorama, lote do ambiente e reserva de tudo |
| `gemini` | API do Google (Gemini Flash-Lite), cota grátis, chave grátis do AI Studio, por `fetch` | **grátis e rápido**: o clique no país |
| `groq` | API do Groq (gpt-oss-120b), cota grátis, por `fetch` | reserva grátis e rápida |
| `anthropic` | API paga do Claude (Haiku 5.5), pelo SDK oficial | só se você quiser pagar (~US$ 2/mês) |
| `ollama` | modelo local em `localhost:11434` | não recomendado neste PC (ver 4.3) |
| `nenhum` | sem IA | o Vigia segue igual; o robô fica desligado |

**Corrente de reservas:** cada tarefa tem uma ordem de provedores, e o motor passa para o próximo quando um falha ou esgota a cota grátis do dia. Ele conta os pedidos por provedor em `dados/analista/uso.json`. As cotas grátis mudam sem aviso (o Gemini Flash caiu para 20 pedidos/dia em outubro de 2026), e a corrente evita que o robô quebre por isso. **Acabou tudo:** ele diz "por hoje chega de análise" e volta no outro dia, **sem nunca passar a cobrar**.

- **Configuração:**
  - `.env` na pasta do Vigia, com a ordem dos provedores por tarefa (`ANALISTA_ORDEM_PAIS=gemini,claude-cli,groq`…) e as chaves que existirem (`GEMINI_API_KEY`, `GROQ_API_KEY` e, se um dia quiser, `ANTHROPIC_API_KEY`);
  - sem nenhuma chave, tudo vai pelo `claude-cli`;
  - um leitor de `.env` de 15 linhas, sem biblioteca;
  - o `.env` entra no `.gitignore` antes de tudo, e o `gerar-pacote.js` e o `gerar-web.js` nunca o copiam.
- **Saída estruturada:** JSON com esquema, por `output_config.format`.
- **Recusa:** se o modelo recusar, tenta o modelo reserva (`fallbacks`).
- **Gastar pouco** (cota grátis e a sua assinatura):
  - cache por entrada: a mesma lista de manchetes não é pedida duas vezes;
  - contador por provedor, que respeita o limite do dia e o limite por minuto de cada cota grátis;
  - o modo ambiente só gera **com a janela aberta e visível**;
  - no `claude-cli`, os comentários vão no Haiku, que gasta menos da sua assinatura; só o panorama usa um modelo mais forte;
  - o lote do ambiente junta 5 comentários num pedido só.
- **Só no provedor pago** (se um dia for ligado): teto diário em dólares (padrão US$ 0,50) e Batch API no panorama.
- **Nunca trava o globo:** tudo roda no motor, em segundo plano. A janela só pede o resultado pronto.

### 3.3 Analista (`motor/analista.js`)

- **Ambiente, em lote:**
  - a cada 30 min, se a janela está aberta e as histórias mudaram, **um pedido** ao modelo rápido traz até 5 comentários, cada um sobre uma história diferente;
  - os comentários vão para uma fila, e a janela pega um a cada X minutos;
  - comentário cuja história esfriou sai da fila;
  - **nunca repete:** a memória guarda as histórias e as frases já ditas.
- **País:**
  - `/api/analista/pais?p=RU` usa as manchetes rápidas do país, o Google Notícias dele (o mesmo cache do painel), o termômetro e as histórias que o ligam a outros países;
  - guarda 30 min, ou até chegar manchete nova;
  - antes de cada lote ambiente, já prepara os 5 países mais quentes, para o clique responder na hora.
- **Panorama:**
  - modelo forte, com as 20 maiores histórias, as tendências e o panorama anterior;
  - devolve os fios principais, os atores, "quem empurra o quê", os próximos passos *possíveis* (sempre como hipótese) e **o que mudou desde o último**.
- **Memória:**
  - `dados/analista/memoria.json` guarda os comentários de 7 dias (resumo curto, histórias, leitura) e os últimos 10 panoramas;
  - o modelo recebe um resumo compacto. "Ontem eu falei que…" só vale citando o id de uma memória que existe de verdade, e a conferência checa isso.

### 3.4 Formato do comentário e a conferência (sem IA)

O modelo devolve partes separadas. O texto falado é montado pelo motor, não escrito solto pela IA:

```json
{
  "historia": "h7", "tom": "leve",
  "abertura": "Ôpa, essa Rússia hoje…",
  "fatos":   [{ "texto": "O Kremlin anunciou ...", "fontes": ["m12", "m15"] }],
  "leitura": [{ "texto": "Minha leitura é que isso provavelmente ...", "fontes": ["m12"] }],
  "ligacoes": [{ "de": "RU", "para": "UA", "tipo": "pressao", "fontes": ["m12"] }],
  "continuidade": { "memoria": "c41", "texto": "Ontem eu falei que ...; hoje confirmou." }
}
```

**A conferência joga fora** (e pede de novo 1 vez) o comentário que:
- cita fonte que não estava na lista;
- tem **número** no FATO que não aparece nas manchetes citadas (isso também barra "70% de chance", "nível 8 de tensão");
- tem **citação entre aspas** que não está, palavra por palavra, numa manchete;
- tem **nome próprio** no FATO que não está nas manchetes citadas;
- tem LEITURA sem marca de hipótese ("parece", "provavelmente", "minha leitura", "pode ser"…);
- é de tom sério e usa abertura brincalhona (as aberturas sérias vêm de uma lista fechada);
- cita memória que não existe.

A ligação entre países (`ligacoes`) fica guardada. Depois ela pode virar arco com direção no globo: o item 2.5 do portal deixou o arco sem seta "porque sem IA não dá para saber quem fez o quê". Essa parte **não** está neste plano.

## 4. Modelo de IA: grátis em primeiro lugar

> Pedido do dono em 03/12/2026: "tenta colocar uma IA grátis… ou um modelo que consuma menos". O plano passou a ser **custo zero**. A API paga ficou só como opção.

### 4.1 O plano grátis (recomendado)

| Tarefa | Pedidos por dia | 1º provedor | Se falhar ou acabar a cota |
|---|---|---|---|
| Ambiente (lote de 5 comentários a cada 30 min) | ~16 | `claude-cli` com o **Haiku** | `gemini` → `groq` |
| País (clique + os 5 mais quentes já preparados) | ~30 + ~40 | `gemini` Flash-Lite (~1–2 s) | `claude-cli` Haiku → `groq` |
| Panorama | 3 | `claude-cli` com o **Sonnet** | `claude-cli` Haiku → `gemini` |

**Cotas grátis.** O total fica em ~90 a 130 pedidos por dia, dentro das cotas lidas em outubro e novembro de 2026:

| Provedor | Cota grátis | Observação |
|---|---|---|
| Gemini Flash-Lite | ~500 pedidos/dia, 15 por minuto | o Flash comum caiu para 20/dia |
| Groq gpt-oss | ~1.000 pedidos/dia, 30 por minuto | um blog diz que cai para 100/dia em 14/12 |
| `claude-cli` | sem cota fixa | divide o limite da sua assinatura |

**Medido neste PC em 03/12/2026:** `claude -p --model haiku` respondeu em **6,0 s**: 1,3 s do modelo e ~4,7 s para o Claude Code abrir.

**Contas:**
- **Gemini:** chave grátis no Google AI Studio, com conta Google e sem cartão.
- **Groq:** conta grátis.
- As duas são **opcionais**. Sem elas, tudo vai pelo `claude-cli`. Aí o clique no país leva ~6 s, mas a linha sem IA aparece na hora e os 5 países mais quentes já ficam prontos.
- Criar as contas é com você: eu não crio contas. As chaves vão no `.env`, que eu crio vazio.

**Cuidados:**
- A cota grátis do Google pode usar o que é mandado para treinar os modelos deles. O robô só manda **manchetes públicas**, nunca os seus vigiados nem nada do Telegram.
- O `claude-cli` divide o limite da assinatura com o Escritório Dark. Por isso os comentários vão no Haiku, que gasta menos.

**Peso no PC:**
- Gemini e Groq: praticamente nada, é só um pedido pela internet.
- `claude-cli`: abre um processo do Claude Code por ~5 s, de 20 a 50 vezes por dia. O peso real será medido na fase 2.

### 4.2 Se um dia quiser pagar (opcional)

Preços da tabela da Anthropic de 03/11/2026, por milhão de tokens:

| Modelo | Entrada | Saída |
|---|---|---|
| Claude Haiku 5.5 (`claude-haiku-5-5`) | US$ 0,10 | US$ 0,50 |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | US$ 2 | US$ 10 |
| Claude Opus 5.5 (`claude-opus-5-5`) | US$ 4 | US$ 20 |

Para o mesmo uso (16 lotes, ~30 países e 3 panoramas por dia):

| Combinação | Custo por mês |
|---|---|
| Haiku em tudo | ~US$ 2 |
| Haiku + panorama no Opus (Batch) | ~US$ 10 |

- Teto diário de US$ 0,50.
- A API é cobrada **à parte da assinatura** do Claude: precisa de conta no Console da Anthropic, crédito e chave.
- Só entra se você pedir.

### 4.3 As outras opções

**Ollama (modelo local na RTX 3050 6 GB)**
- O que cabe:
  - Qwen3.5 4B Q4 (~3,3 GB);
  - Qwen3 8B (~5,2 GB), apertado;
  - Gemma 4 E2B QAT (~4,3 GB).
- Velocidade de ~25–80 tokens por segundo.
- Contras:
  - nenhum teste público de português;
  - raciocínio mais fraco e mais risco de inventar, justamente o que as regras proíbem;
  - na hora de gerar, a placa vai a dezenas de watts, o que quebra a meta de +2,3 W;
  - **briga pela memória da placa com o Escritório Dark** (imagens, Blender, Whisper, nos mesmos 6 GB).
- **Não recomendado como padrão.** Mesmo o menor que presta (Qwen3.5 4B) pesa mais no PC do que qualquer opção pela internet. Fica como provedor possível.

**Recomendação:**
- O plano grátis da 4.1.
- Começa **só com o `claude-cli`**, que já funciona hoje, sem conta nova.
- Se você criar as chaves grátis do Gemini e do Groq, elas entram como primeiro provedor do clique no país e como reservas.

### 4.4 Biblioteca nova

**No plano grátis, nenhuma.**
- O `claude-cli` é o Claude Code que já está instalado.
- O Gemini e o Groq são pedidos HTTP por `fetch`, como o motor já faz com as notícias.
- A regra "nenhuma biblioteca nova" do `melhorias-portal.md` continua valendo.

O SDK oficial `@anthropic-ai/sdk` só entra se um dia você ligar a API paga do Claude.

## 5. Voz: comparação e recomendação

**Conferido neste PC em 03/12/2026:** o Edge (que abre a janela do Vigia) oferece, pela Web Speech API, as vozes neurais **Microsoft Francisca, Antônio e Thalita multilíngue Online (Natural), pt-BR**.

| Opção | Qualidade em pt-BR | Custo | Atraso | Observações |
|---|---|---|---|---|
| **Web Speech API no Edge (vozes Natural)** | alta: são as mesmas vozes neurais da Azure | grátis | ~0,3–0,8 s | precisa de internet; o texto vai para a Microsoft (são notícias públicas); no Chrome usa a voz do Google pt-BR |
| Piper (local) | média (`pt_BR-faber-medium`) | grátis | baixo | precisa baixar ~25 MB do programa + ~60 MB da voz; usa a CPU ao falar; funciona sem internet |
| Azure Neural TTS | alta (as mesmas vozes) | US$ 15 por milhão de caracteres (500 mil grátis/mês) | ~0,5 s | conta Azure |
| Google Cloud TTS | WaveNet média-alta; Chirp 3 HD alta | WaveNet US$ 4/milhão (4 milhões grátis/mês); Neural2 US$ 16; Chirp 3 HD US$ 30 | ~0,5 s | conta Google Cloud |
| Pagas premium (ElevenLabs e afins) | muito alta | bem mais cara | ~0,5 s | desnecessário aqui |

- **Volume estimado:** ~1,5 milhão de caracteres por mês. Isso daria ~US$ 15 na Azure e ~US$ 0 a 2 no Google WaveNet.
- **Recomendação:** Web Speech API com a voz **Francisca** ou **Antônio** Natural: grátis, sem instalar nada, ótima em português. O Piper fica para uma fase opcional, se você quiser falar sem internet.

**Regras do navegador:**
- O Chrome e o Edge só deixam a página falar depois de **um clique** nela. Antes disso, o robô mostra só a legenda e um aviso "🔊 clique para ouvir".
- Na janela do PC dá para abrir o Edge com `--autoplay-policy=no-user-gesture-required` no `abrir.js`. A janela é sua, e o robô fala desde o começo. Isso precisa de teste.

## 6. Na tela

**Nome.** Cinco opções:
1. **ÓRBITA** (recomendado): ele *é* o satélite de pixel art que já gira em volta do globo, e a luz do satélite pisca quando ele fala;
2. **ATLAS:** o titã que segura o mundo;
3. **MIRANTE:** o posto de onde se vigia;
4. **FAROL:** a luz que orienta;
5. **ZÉ RADAR:** o mais descontraído.

**Onde fica.** Segue os andares do `melhorias-portal.md`:
- **Cartão do analista** na coluna da direita, no espaço vazio entre "Últimos alertas" e o termômetro (~360×200 px), com:
  - **avatar** em pixel art, no mesmo sistema de sprites do disco voador e do satélite. O olho acende quando ele fala;
  - **status:** "ouvindo o mundo…", "falando", "pausado";
  - **onda de som:** 12 barrinhas desenhadas só enquanto ele fala, no laço do globo, puxadas pelas palavras faladas (o evento `boundary` da voz);
  - **legenda:** a frase atual aparecendo no ritmo da voz, com as etiquetas **FATO** e **LEITURA**. A LEITURA vai em itálico, na cor do tema mais apagada. Âmbar, vermelho e ciano têm significado próprio e não são usados aqui;
  - **"baseado em (N)":** abre a lista de manchetes com fonte e hora, cada uma clicável;
  - a etiqueta **"Análise gerada por IA — pode errar"**;
  - botões 🔊/🔇, ⏭ pular e ⏻ liga/desliga.
- **Modo país:** um bloco **"🛰 ÓRBITA comenta"** no alto do painel do país, com as mesmas partes. A voz começa assim que o comentário chega:
  - enquanto ele não chega (1–3 s), aparece uma linha sem IA: "Rússia na tela… deixa eu ler as manchetes";
  - fechar o país ou trocar de país corta a fala.
- **Painel completo (tecla `I`):**
  - os comentários de hoje;
  - o **panorama** "Para onde o mundo vai";
  - os ajustes: intervalo de 3/5/10/15 min, voz, velocidade, volume, falar com a janela minimizada (desligado por padrão), provedor e gasto do mês.
- **Tecla `S`:** cala ou solta a voz.
- **Plantão:** quando entra o banner de plantão, o robô para de falar, para não brigar com a sirene.
- **Interação:**
  - o modo ambiente só começa depois de 45 s sem você mexer e com os painéis fechados (o cartão não conta);
  - um clique num país corta o comentário do ambiente e passa para o modo país.

**Desempenho:**
- **Parado entre falas:** custo zero. São só uns pedidos ao motor a cada X minutos.
- **Falando:** a onda e a legenda andam no `animacoesPequenas` (nada de `setInterval` nem animação CSS infinita).
- **Modo leve:** sem a onda, e a frase aparece inteira.
- **Minimizado:** não fala (a não ser que você ligue essa opção) e não acumula fila.

**Medição:**
- antes da fase 1 e no fim de cada fase, igual a 08/11: CPU e placa 3D por processo, mais `nvidia-smi power.draw`, no modo normal e no leve, parado e falando;
- meta: nada visível parado, e no máximo +1 ponto de CPU falando. Se passar disso, eu aviso antes de seguir.

## 7. Fases (um commit em cada fase que funcionar)

| Fase | O que entra | Como saber que funciona |
|---|---|---|
| **0** | commit das mudanças de 17/11; `.env` no `.gitignore`; backup em `versoes/`; **medição de base** | tabela de base |
| **1. Histórias** (sem IA, sem voz) | `historias.js`, `atores.json`, rota `/api/analista/historias` | 10 histórias reais mostradas a você: o agrupamento e a tendência fazem sentido? |
| **2. Cérebro** (sem voz) | `ia.js` (claude-cli, gemini e groq, com a corrente de reservas e as cotas), `.env`, cache, memória, conferência, comentários de ambiente e de país | exemplos reais (1 ambiente + 2 países, um leve e um sério), todos com "baseado em" e FATO/LEITURA |
| **3. Voz e tela** | cartão, bloco do país, painel `I`, Web Speech com voz Natural, legenda no ritmo da voz, mute/volume/liga-desliga, tecla `S`, avatar e onda | ele fala sozinho e no clique; medição de desempenho |
| **4. Panorama e continuidade** | panorama pelo Sonnet no `claude-cli`, "ontem eu falei…", ajustes finos, documentação (`CLAUDE.md`, `HANDOFF.md`, `README.md`) | panorama real com "o que mudou"; medição final |
| **5. Opcional** | robô na versão web (Netlify: custo protegido por cache e teto); voz Piper sem internet; narrar o plantão em tom sério; arcos com direção | só se você quiser |

## 8. Riscos e como cada um é tratado

| Risco | Tratamento |
|---|---|
| Inventar fato, número ou citação | saída em partes, conferência sem IA (fontes, números, aspas, nomes, memória) e o texto falado montado pelo motor |
| Piada em tragédia | o tom sério é decidido pelo motor, por palavras, antes da IA; aberturas sérias vêm de lista fechada; testes com manchetes trágicas reais |
| Tomar partido | regra no prompt ("explique os motivos de cada lado") e revisão dos exemplos com você |
| Tradução errada de manchete em inglês | o FATO mostra o original ao lado no "baseado em" |
| Cota grátis acabar ou encolher | corrente de reservas, contador por provedor, cache, só com a janela visível e lote no ambiente; nunca passa a cobrar |
| Gastar a assinatura do Claude (que o Escritório Dark também usa) | Haiku nos comentários, lote de 5 e o Gemini primeiro no clique, quando houver a chave |
| Demora no clique | linha sem IA na hora, Gemini em ~1–2 s (ou `claude-cli` em ~6 s) e os 5 países mais quentes já preparados |
| Voz natural indisponível (sem internet, outro navegador) | usa a melhor voz pt-BR que houver; sem nenhuma, só a legenda |
| Política de som do navegador | primeiro clique libera; na janela do PC, a opção do Edge (a testar) |
| Pesar no PC | nada de animação contínua, medição a cada fase, modo leve |
| Pedido sem IA configurada | o Vigia continua igual; o robô fica desligado, com um aviso de como ligar |
| README promete "não usa IA nem chave" | o robô é opcional e desligado sem `.env`; o README passa a dizer isso |

## 9. O que vou instalar (só com a sua aprovação)

- **No plano grátis: nada.**
  - O `claude-cli` já está instalado.
  - O Gemini e o Groq vão por `fetch`.
  - A voz é a Web Speech API, que já vem no Edge.
- **Opcional, depois:**
  - Ollama (~1 GB + 3–5 GB por modelo), se quiser testar o modo local;
  - Piper (~25 MB + ~60 MB por voz), se quiser voz sem internet.
- **Com você, opcional:** as chaves grátis do Gemini (Google AI Studio) e do Groq, no `.env`. A conta paga da Anthropic só se um dia quiser pagar.

## 10. Fontes da pesquisa (03/12/2026)

- Preços do Claude: tabela da Anthropic de 03/11/2026, na documentação oficial que acompanha o Claude Code.
- Vozes do Edge: listadas neste PC com `speechSynthesis.getVoices()` (5 vozes em português, 3 delas Natural pt-BR).
- Azure TTS: [texttolab.com](https://texttolab.com/blog/azure-text-to-speech-pricing), [cartesia.ai](https://www.cartesia.ai/learn/top-microsoft-azure-text-to-speech-alternatives). Confira na página da Microsoft antes de contratar.
- Google Cloud TTS: [texttolab.com](https://texttolab.com/blog/google-cloud-tts-pricing), [assemblyai.com](https://www.assemblyai.com/blog/tts-api-pricing).
- Piper pt-BR: [cartão do modelo faber](https://huggingface.co/rhasspy/piper-voices/blob/refs%2Fpr%2F11/pt/pt_BR/faber/medium/MODEL_CARD).
- Modelos locais em 6 GB: [promptquorum.com](https://www.promptquorum.com/prompt-bites/best-local-llm-6gb-vram), [localaimaster.com](https://localaimaster.com/vram/best-ollama-models-6gb-vram), [llamaperf.com](https://llamaperf.com/gpu/rtx-3050-6gb). São blogs com números variados: tome como estimativa.
- Cotas grátis do Gemini: [imisofts.com (outubro de 2026)](https://imisofts.com/blog/gemini-api-free-tier-limits/) e [aifreeapi.com](https://www.aifreeapi.com/en/posts/gemini-api-rate-limits-per-tier).
- Cotas grátis do Groq: [fireplexity.org](https://fireplexity.org/groq-free-tier/) e [klymentiev.com](https://klymentiev.com/blog/groq-pricing), este com o possível corte em 14/12.
- Panorama de APIs grátis: [openrouter.ai](https://openrouter.ai/blog/tutorials/free-llm-apis-compared/).
- As cotas grátis mudam sem aviso: confira na página de cada uma ao criar a chave.

## 11. Resultados (10/12/2026)

**O que foi feito, por fase (um commit em cada):**
- **Fase 0:** commit das mudanças de 17/11 (`bcdb915`), `.env` no `.gitignore`, backups em `versoes/*-2026-12-10-antes-do-robo.*` e a medição de base.
- **Fase 1:** histórias (`77af746`). Na hora do teste: 372 manchetes viraram 277 histórias, 43 delas com 2 ou mais fontes.
- **Fase 2:** cérebro (`212910f`).
- **Fase 3:** tela, voz e legenda (`8cccad9`).
- **Fase 4:** panorama automático, continuidade, ajustes da conferência e esta documentação.

**IA usada:**
- Tudo saiu pelo `claude-cli`, que custa **R$ 0**: o Claude Code do PC, na assinatura do dono.
  - O Haiku faz os comentários e o Sonnet faz o panorama.
  - O dia de testes usou 18 pedidos.
  - Pedido enxuto: ~1 mil tokens de base, 3 a 5 s.
- O Gemini e o Groq estão prontos no código, mas **não foram testados**: falta o dono criar as chaves grátis.

**Exemplos reais gerados:**

*Ambiente, tom sério:*
> Notícia séria agora.
> **FATO:** O presidente da Colômbia foi alvo de um atentado com drone, segundo as manchetes. O ataque deixou 2 mortos.
> **LEITURA:** Minha leitura é que o telefonema pode ser um sinal de apoio diplomático, mas isso ainda é hipótese.
>
> *Baseado em R7, Terra, UOL, O Liberal, Jovem Pan e DW Brasil.*

*Ambiente, tom leve:*
> Olha só essa reviravolta.
> **FATO:** A Coreia do Sul aprovou o primeiro impeachment de um chefe do Supremo da história do país.
> **LEITURA:** Minha leitura é que um impeachment inédito assim chama atenção fora do país, porque mexe com o topo da Justiça.
>
> *Baseado em VEJA, CNN Brasil e Folha.*

*País (clique no Japão):*
> Ôpa, Japão hoje.
> **FATO:** A economia do Japão contraiu mais do que a estimativa inicial no terceiro trimestre… O Japão exige a libertação de um jornalista detido pela Rússia…
> **LEITURA:** Minha leitura é que a queda da economia com exportações fracas pode indicar que a demanda vinda de fora está mais fraca do que se esperava.

*País (clique na Rússia, com continuidade):*
> Rússia hoje, assunto sério.
> **LEITURA:** … **MEMÓRIA:** Mais cedo eu falei das bases e da Crimeia; agora o quadro ganhou mais peças…

*Panorama:* 4 fios:
- Rússia, Ucrânia e a Otan;
- Israel, Gaza e a pressão de fora;
- Colômbia e o atentado com drone;
- Ajuste fiscal no Brasil.

Cada fio traz "quem empurra" e "pode vir", sempre como hipótese.

**A conferência recusou** 2 respostas no dia. As duas vinham de nomes que a lista ainda não conhecia: "Europeia" (de União Europeia) e "Kiev". As capitais e a UE entraram na lista `COMUNS`.

**Desempenho:** A/B intercalado com a versão de antes num 2º motor. Um jogo (Unity) usava a placa, e os watts não serviram.

| Situação | CPU antes | CPU agora |
|---|---|---|
| Robô quieto | 5,9% | 5,4% (igual) |
| Falando sem parar | 5,6% | 6,2% (+0,6 ponto) |
| Modo leve, falando | — | +0,9 ponto |

A placa 3D ficou igual, e a meta (no máximo +1 ponto falando) foi cumprida.

**Limites e próximos passos:**
- **A conferência:**
  - não pega números por extenso;
  - deixa passar o nome de alguém que está noutra manchete da mesma lista;
  - não julga se a leitura é boa: só exige a marca de hipótese.
- **O tom** vem de palavras, e uma tragédia escrita sem nenhuma delas sai leve.
- **Desastres:** os feeds de desastre (USGS e GDACS, item 3.2 do portal) ainda não existem. Quando existirem, entram como histórias de tom sério.
- **Gemini e Groq:** testar quando o dono criar as chaves. O clique no país fica mais rápido (~1–2 s em vez de 3–10 s).
- **Fase 5 (opcional):**
  - robô na versão web;
  - voz Piper sem internet;
  - narrar o plantão;
  - arcos com direção pelas `ligacoes`.
