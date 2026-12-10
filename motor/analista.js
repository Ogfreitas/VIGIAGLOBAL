// ÓRBITA, o robô analista do Vigia (plano em docs/ROBO_ANALISTA.md).
// Lê as HISTÓRIAS (historias.js), pede à IA grátis (ia.js) comentários em partes separadas (FATO com as manchetes de onde saiu,
// LEITURA com marca de hipótese), CONFERE tudo sem IA (fontes, números, aspas, nomes, tom, memória) e monta o texto falado.
// Três modos: ambiente (fila de comentários feita em lote, só com a janela aberta), país (no clique) e panorama ("para onde o
// mundo vai", 3 vezes por dia, modelo mais forte). Memória de 7 dias em dados/analista/memoria.json para a continuidade.
const fs = require('fs');
const path = require('path');
const DADOS_DIR = require('./dados');
const ia = require('./ia');
const historias = require('./historias');
const { noticias } = require('./noticias');
const { semAcento } = require('./paises-texto');
const PAISES = require('./paises.json');

const PASTA = path.join(DADOS_DIR, 'analista');
const ARQ_MEM = path.join(PASTA, 'memoria.json');
const NOME = 'ÓRBITA';
const nomePais = cod => { const n = PAISES[cod] || cod; return n.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()); };

// ---------- memória ----------
let mem = { prox: 1, comentarios: [], panoramas: [] };
try { mem = { ...mem, ...JSON.parse(fs.readFileSync(ARQ_MEM, 'utf8')) }; } catch { }
function gravarMem() {
  const limite = Date.now() - 7 * 86400e3;
  mem.comentarios = mem.comentarios.filter(c => new Date(c.em).getTime() > limite).slice(0, 300);
  mem.panoramas = mem.panoramas.slice(0, 10);
  try { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(ARQ_MEM, JSON.stringify(mem)); } catch { }
}
const novoId = () => 'c' + (mem.prox++).toString(36);

// ---------- o que a IA recebe ----------
const SISTEMA = `Você é o ${NOME}, o satélite analista do Vigia Global, um terminal que vigia as notícias do mundo. Você comenta em voz alta, em português do Brasil, as notícias que o Vigia juntou. O texto vira VOZ: frases curtas, jeito de falar, sem listas, sem markdown, sem emoji, sem siglas soletradas estranhas.
Personalidade: analista curioso e esperto, que liga os pontos entre os países ("a China faz isso porque os EUA querem aquilo"); bem-humorado quando o assunto deixa; nada de papo de coach.

REGRAS QUE NUNCA PODEM SER QUEBRADAS
1. FATOS vêm SÓ das manchetes da entrada. Cada fato cita, em "fontes", os ids [m...] das manchetes de onde saiu. Não acrescente número, data, nome de pessoa, cargo, citação entre aspas ou acontecimento que não esteja escrito nas manchetes citadas. Na dúvida, fale menos.
2. LEITURA é a sua interpretação: por que provavelmente está acontecendo, quem ganha o quê, como liga com outros países, o que pode vir depois. TODA frase de leitura tem marca de hipótese ("parece que", "provavelmente", "minha leitura é que", "pode ser que", "tudo indica que", "talvez"). Nunca diga uma leitura como se fosse fato. Cite em "fontes" as manchetes em que ela se apoia.
3. Explique os motivos de cada lado sem tomar partido. Não elogie nem ataque governo, partido, político, religião ou país.
4. Nada de nota, índice, nível, placar, porcentagem ou "chance de". Não invente probabilidade.
5. TOM: cada história vem com o tom obrigatório. "sério" = morte, guerra, ataque, desastre, tragédia: fale com respeito, sem piada, sem gíria, sem interjeição brincalhona; nunca brinque com vítimas. "leve" = economia, tecnologia, diplomacia, política do dia a dia, curiosidades: pode ser descontraído ("Ôpa", "olha só", "tão bem sabidinhos"), sem zombar de pessoas. Comentário que usa qualquer história séria é sério.
6. ABERTURA: de 2 a 9 palavras, sem fato (sem números e sem nomes de pessoas). Em tom sério, algo sóbrio ("Notícia séria agora.").
7. CONTINUIDADE (opcional): se a sua MEMÓRIA tiver comentário sobre a mesma história, você pode ligar ("ontem eu falei que…, hoje…"), citando em "memoria" o id [c...] dela. Só use memória que está na entrada.
8. Cada comentário: 1 a 3 fatos e 1 ou 2 leituras, frases de no máximo 30 palavras; tudo junto dá de 20 a 40 segundos de fala.
9. Não repita o que já está na memória: traga algo novo.`;

const FRASE = { type: 'object', additionalProperties: false, required: ['texto', 'fontes'], properties: { texto: { type: 'string' }, fontes: { type: 'array', items: { type: 'string' } } } };
const COMENTARIO = {
  type: 'object', additionalProperties: false, required: ['historia', 'tom', 'abertura', 'fatos', 'leitura'],
  properties: {
    historia: { type: 'string', description: 'id [h...] da história principal (ou "pais" no comentário de país)' },
    tom: { type: 'string', enum: ['leve', 'sério'] },
    abertura: { type: 'string' },
    fatos: { type: 'array', items: FRASE },
    leitura: { type: 'array', items: FRASE },
    ligacoes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['de', 'para', 'tipo'], properties: { de: { type: 'string' }, para: { type: 'string' }, tipo: { type: 'string', enum: ['pressao', 'alianca', 'retaliacao', 'negociacao', 'impacto_economico', 'outro'] } } } },
    continuidade: { type: 'object', additionalProperties: false, required: ['memoria', 'texto'], properties: { memoria: { type: 'string' }, texto: { type: 'string' } } },
  },
};
const ESQ_LOTE = { type: 'object', additionalProperties: false, required: ['comentarios'], properties: { comentarios: { type: 'array', items: COMENTARIO } } };
const ESQ_PANORAMA = {
  type: 'object', additionalProperties: false, required: ['abertura', 'fios'],
  properties: {
    abertura: { type: 'string' },
    fios: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['nome', 'tom', 'fatos', 'leitura'], properties: {
      nome: { type: 'string', description: 'nome curto do fio, ex.: "Rússia e Ucrânia"' }, tom: { type: 'string', enum: ['leve', 'sério'] },
      historias: { type: 'array', items: { type: 'string' } }, quem_empurra: { type: 'string', description: 'quem empurra o quê (leitura, com marca de hipótese)' },
      fatos: { type: 'array', items: FRASE }, leitura: { type: 'array', items: FRASE }, proximos_passos: { type: 'array', items: FRASE } } } },
    continuidade: { type: 'object', additionalProperties: false, required: ['memoria', 'texto'], properties: { memoria: { type: 'string' }, texto: { type: 'string' } } },
  },
};

const hora = q => { if (!q) return ''; const d = new Date(q), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + h; };
const agoraTxt = () => new Date().toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function blocoHistoria(h) {
  const linhas = [`[${h.id}] tom: ${h.tom} · tendência: ${h.tendencia} · ${h.fontes} fonte(s) · países: ${h.paises.map(nomePais).join(', ') || '—'}${h.atores.length ? ' · organizações: ' + h.atores.join(', ') : ''}`];
  for (const m of h.manchetes.slice(0, 6)) linhas.push(`  [${m.id}] ${m.titulo} (${m.fonte || 'fonte'}, ${hora(m.quando)})${m.original ? ' — original: "' + m.original + '"' : ''}`);
  return linhas.join('\n');
}
function blocoMemoria(lista) {
  if (!lista.length) return 'MEMÓRIA: (vazia)';
  return 'MEMÓRIA (seus comentários anteriores, do mais novo ao mais velho):\n' + lista.map(c => `[${c.id}] ${hora(c.em)} · ${c.titulo ? 'sobre "' + c.titulo.slice(0, 80) + '"' : ''} · você disse: "${(c.resumo || '').slice(0, 200)}"`).join('\n');
}

// ---------- conferência sem IA ----------
const HIPOTESE = /\b(parece|provavel\w*|minha leitura|pode ser|podem|pode (?:estar|indicar|significar|ser)|talvez|possivel\w*|tudo indica|ao que tudo indica|sugere|indica que|aparentemente|e de se esperar|deve(?:m)? (?:estar|ser|querer|buscar|tentar)|a aposta|a leitura|eu diria|imagino|desconfio|cheira a)\b/i;
const ABERTURAS_SERIAS = ['Notícia séria agora.', 'Um assunto pesado.', 'Atenção para isto.', 'Agora, um tema grave.', 'Com todo o respeito, vamos a isto.'];
const norm = s => semAcento(String(s || '')).toLowerCase();
const numeros = s => (String(s).match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/[.,]/g, ''));
const COMUNS = new Set(norm('Presidente Governo Senado Congresso Câmara Supremo Tribunal Europa Oriente Médio Ocidente Norte Sul Leste Oeste Ásia África América Latina Pacífico Atlântico Golfo Mar Hoje Ontem Amanhã Segundo Enquanto Mesmo Também Primeiro Ministro Rei Papa Exército Marinha Polícia Justiça Estado Estados Unidos Reino Unido União Europeia Europeu Europeus Nações Banco Central Otan Kiev Kyiv Moscou Pequim Washington Bruxelas Londres Paris Berlim Brasília Jerusalém Teerã Gaza Cisjordânia Crimeia Donbass Kremlin Casa Branca').split(' '));

// confere um comentário (ou um fio do panorama); devolve a lista de problemas (vazia = aprovado) e já corrige o que dá
function conferir(c, ctx, { pais } = {}) {
  const probs = [], cit = new Set();
  const frases = [...(c.fatos || []).map(f => ({ ...f, k: 'fato' })), ...(c.leitura || []).map(f => ({ ...f, k: 'leitura' })), ...(c.proximos_passos || []).map(f => ({ ...f, k: 'leitura' }))];
  if (!(c.fatos || []).length) probs.push('sem fato');
  if (!(c.leitura || []).length) probs.push('sem leitura');
  for (const f of frases) {
    const fontes = (f.fontes || []).map(x => String(x).replace(/[\[\]]/g, ''));
    f.fontes = fontes;
    const ruins = fontes.filter(x => !ctx.m.has(x)); if (ruins.length) probs.push(`fonte que não existe (${ruins.join(', ')})`);
    if (!fontes.length) { probs.push(`${f.k} sem fonte: "${f.texto.slice(0, 60)}"`); continue; }
    fontes.forEach(x => cit.add(x));
    const base = fontes.filter(x => ctx.m.has(x)).map(x => ctx.m.get(x).texto).join(' ');
    const nb = norm(base), digBase = nb.replace(/[.,]/g, '');
    for (const n of numeros(f.texto)) if (!digBase.includes(n)) probs.push(`número "${n}" que não está nas manchetes citadas`);
    for (const q of f.texto.matchAll(/[“"«]([^”"»]{6,})[”"»]/g)) if (!nb.includes(norm(q[1]).replace(/[.!?…]+$/, ''))) probs.push(`citação que não está nas manchetes: "${q[1].slice(0, 50)}"`);
    {                                                   // nomes próprios (fora o começo da frase) têm de estar nas manchetes da entrada
      const palavras = f.texto.split(/(?<=[.!?:;])\s+/).flatMap(fr => fr.split(/\s+/).slice(1));
      const fora = palavras.map(w => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')).filter(w => /^\p{Lu}\p{Ll}{2,}/u.test(w))
        .filter(w => { const k = norm(w).slice(0, 5); return !COMUNS.has(norm(w)) && !ctx.prefixos.has(k); });
      if (fora.length) probs.push(`nome que não está nas manchetes: ${[...new Set(fora)].slice(0, 3).join(', ')}`);
    }
    if (f.k === 'leitura' && !HIPOTESE.test(norm(f.texto))) probs.push(`leitura sem marca de hipótese: "${f.texto.slice(0, 60)}"`);
    if (/\b(indice|nivel|placar|nota)\b.{0,20}\b(tensao|risco|perigo)|\bchance de\b|\d+ ?%|por cento/.test(norm(f.texto))) probs.push('nota ou porcentagem de risco');
    if (f.texto.split(/\s+/).length > 45) probs.push('frase longa demais');
  }
  // tom: se citou manchete de história séria, o comentário é sério (o motor decide, não a IA)
  const serio = [...cit].some(x => ctx.m.has(x) && ctx.m.get(x).tom === 'sério');
  if (serio) c.tom = 'sério';
  if (c.tom !== 'sério' && c.tom !== 'leve') c.tom = 'leve';
  let ab = String(c.abertura || '').trim();
  if (/\d/.test(ab) || ab.split(/\s+/).length > 12) ab = '';
  if (c.tom === 'sério') { const ok = ab && !/\b(opa|ôpa|eita|olha so|olha só|haha|kkk|sabidinho|uau|vixe|caramba|nossa)\b/i.test(ab) && !/!/.test(ab); if (!ok) ab = ABERTURAS_SERIAS[[...String(c.historia || '')].reduce((s, ch) => s + ch.charCodeAt(0), 0) % ABERTURAS_SERIAS.length]; }
  if (!ab && pais) ab = c.tom === 'sério' ? `${nomePais(pais)}, notícia séria.` : `Olha só, ${nomePais(pais)} na tela.`;
  c.abertura = ab;
  if (c.continuidade && !(mem.comentarios.some(x => x.id === String(c.continuidade.memoria).replace(/[\[\]]/g, '')) || mem.panoramas.some(x => x.id === String(c.continuidade.memoria).replace(/[\[\]]/g, '')))) delete c.continuidade;
  if (c.continuidade && (numeros(c.continuidade.texto).length || c.continuidade.texto.split(/\s+/).length > 40)) delete c.continuidade;
  c.fontesCitadas = [...cit].filter(x => ctx.m.has(x));
  return probs;
}
// o texto falado e as partes da legenda (montados aqui, não escritos soltos pela IA)
function montarFala(c) {
  c.fatos = (c.fatos || []).slice(0, 3); c.leitura = (c.leitura || []).slice(0, 2);
  const partes = [];
  if (c.abertura) partes.push({ tipo: 'abertura', texto: c.abertura });
  for (const f of c.fatos || []) partes.push({ tipo: 'fato', texto: f.texto, fontes: f.fontes });
  for (const f of c.leitura || []) partes.push({ tipo: 'leitura', texto: f.texto, fontes: f.fontes });
  if (c.continuidade) partes.push({ tipo: 'memoria', texto: c.continuidade.texto, memoria: c.continuidade.memoria });
  return partes.map(p => ({ ...p, texto: p.texto.trim().replace(/\s+/g, ' ').replace(/([^.!?…])$/, '$1.') }));
}
function contexto(lista, extras = []) {
  const m = new Map(), prefixos = new Set();
  const add = (x, tom, hid) => {
    m.set(x.id, { texto: x.titulo + ' ' + (x.original || ''), titulo: x.titulo, fonte: x.fonte, link: x.link, quando: x.quando, tom, historia: hid });
    for (const w of norm(x.titulo + ' ' + (x.original || '')).split(/[^a-z0-9]+/)) if (w.length >= 3) prefixos.add(w.slice(0, 5));
  };
  for (const h of lista) for (const x of h.manchetes) add(x, h.tom, h.id);
  for (const x of extras) add(x, x.tom, null);
  for (const cod of Object.keys(PAISES)) for (const w of norm(nomePais(cod)).split(/\s+/)) prefixos.add(w.slice(0, 5));
  for (const h of lista) for (const a of h.atores) for (const w of norm(a).split(/\s+/)) prefixos.add(w.slice(0, 5));
  prefixos.add(norm(NOME).slice(0, 5)); prefixos.add('vigia');
  return { m, prefixos };
}
// pacote que vai para a janela
function paraJanela(c, ctx, tipo, extra = {}) {
  return {
    id: c.id, tipo, em: c.em, tom: c.tom, historia: c.historia, partes: montarFala(c), provedor: c.provedor,
    baseado: c.fontesCitadas.map(id => { const x = ctx.m.get(id); return { id, titulo: x.titulo, fonte: x.fonte, link: x.link, quando: x.quando }; }),
    ligacoes: (c.ligacoes || []).filter(l => PAISES[l.de] && PAISES[l.para]), ...extra,
  };
}
function lembrar(p, titulo, pais) {
  const leitura = p.partes.filter(x => x.tipo === 'leitura').map(x => x.texto).join(' ');
  mem.comentarios.unshift({ id: p.id, em: new Date().toISOString(), tipo: p.tipo, pais: pais || null, historia: p.historia, titulo, resumo: leitura.slice(0, 260), fontes: p.baseado.map(b => b.id) });
  gravarMem();
}

// ---------- modo ambiente: lote de comentários ----------
let fila = [], gerandoLote = null, ultimoLote = 0, janelaAte = 0, ultimoErro = null;
const comentadas = horas => new Set(mem.comentarios.filter(c => Date.now() - new Date(c.em).getTime() < horas * 3600e3).map(c => c.historia));
async function lote(n = 4) {
  if (gerandoLote) return gerandoLote;
  gerandoLote = (async () => {
    const { historias: todas } = await historias.obter();
    const ja = comentadas(8), naFila = new Set(fila.map(f => f.historia));
    const cand = todas.filter(h => !ja.has(h.id) && !naFila.has(h.id) && h.manchetes.length && (h.fontes >= 2 || h.n >= 2 || h.urgencia >= 3)).slice(0, 12);
    if (!cand.length) { ultimoLote = Date.now(); return 0; }
    const ctx = contexto(cand);
    const entrada = `AGORA: ${agoraTxt()}\nTAREFA: escolha até ${n} histórias DIFERENTES desta lista e faça um comentário para cada (as mais importantes ou curiosas primeiro; misture assuntos e regiões do mundo).\n\nHISTÓRIAS:\n${cand.map(blocoHistoria).join('\n')}\n\n${blocoMemoria(mem.comentarios.slice(0, 12))}`;
    let r = await ia.gerar({ tarefa: 'ambiente', modelo: 'rapido', sistema: SISTEMA, entrada, esquema: ESQ_LOTE });
    let bons = aceitarLote(r, ctx);
    if (!bons.length && (r.dados.comentarios || []).length) {             // tudo reprovado: pede de novo uma vez, com os erros
      const erros = (r.dados.comentarios || []).map((c, i) => `comentário ${i + 1}: ${conferir(JSON.parse(JSON.stringify(c)), ctx).join('; ')}`).join('\n');
      r = await ia.gerar({ tarefa: 'ambiente', modelo: 'rapido', sistema: SISTEMA, entrada: entrada + `\n\nSUA RESPOSTA ANTERIOR FOI RECUSADA PELA CONFERÊNCIA:\n${erros}\nRefaça seguindo as regras.`, esquema: ESQ_LOTE });
      bons = aceitarLote(r, ctx);
    }
    ultimoLote = Date.now(); ultimoErro = null;
    for (const c of bons) { const h = cand.find(x => x.id === c.historia); fila.push({ ...paraJanela(c, ctx, 'ambiente'), titulo: h ? h.titulo : '' }); }
    return bons.length;
  })().catch(e => { ultimoErro = e.message; ultimoLote = Date.now(); return 0; }).finally(() => { gerandoLote = null; });
  return gerandoLote;
}
const reprovados = [];                               // as últimas reprovações, para a rota de estado (e para calibrar)
function aceitarLote(r, ctx) {
  const ok = [];
  for (const c of (r.dados.comentarios || []).slice(0, 6)) {
    const probs = conferir(c, ctx);
    if (probs.length) { reprovados.unshift({ em: new Date().toISOString(), provedor: r.provedor, historia: c.historia, probs: probs.slice(0, 5) }); reprovados.length = Math.min(reprovados.length, 20); continue; }
    c.id = novoId(); c.em = new Date().toISOString(); c.provedor = r.provedor;
    if (!ctx.m.size || !c.fontesCitadas.length) continue;
    if (!c.historia || !/^h/.test(c.historia)) c.historia = ctx.m.get(c.fontesCitadas[0]).historia || c.historia;
    ok.push(c);
  }
  return ok;
}
// a janela pede o próximo comentário do ambiente (e isso marca que tem alguém olhando)
async function proximo() {
  janelaAte = Date.now() + 6 * 60e3;
  fila = fila.filter(f => Date.now() - new Date(f.em).getTime() < 3 * 3600e3);
  const c = fila.shift();
  if (fila.length < 2 && !gerandoLote && Date.now() - ultimoLote > 4 * 60e3) lote().catch(() => { });
  if (!c) return { nada: true, motivo: gerandoLote ? 'preparando comentários' : ultimoErro ? 'sem IA agora: ' + ultimoErro : 'nada novo para comentar' };
  lembrar(c, c.titulo);
  return { comentario: c };
}

// ---------- modo país ----------
const porPais = new Map();                           // cod -> { em, assinatura, comentario, gerando, erro, dito }
async function dadosDoPais(cod) {
  const hs = await historias.doPais(cod, 8);
  // manchetes do Google Notícias do país (as mesmas do painel; o cache de 15 min do noticias.js faz isso sair de graça)
  let extras = [];
  try {
    const d = await noticias(cod, ['geopolitica', 'economia', 'politica', 'conflitos', 'tecnologia', 'ciencia']);
    const vistas = new Set(hs.flatMap(h => h.manchetes.map(m => m.id)));
    for (const [cat, lista] of Object.entries(d)) if (Array.isArray(lista)) for (const n of lista.slice(0, 3)) {
      const id = historias.idManchete((n.link || norm(n.titulo)).slice(0, 300));
      if (vistas.has(id)) continue; vistas.add(id);
      extras.push({ id, titulo: n.titulo, fonte: n.fonte, link: n.link, quando: n.quando, cat, tom: historias.SERIO.test(norm(n.titulo)) ? 'sério' : 'leve' });
    }
  } catch { }
  return { hs, extras: extras.slice(0, 14) };
}
async function gerarPais(cod) {
  const { hs, extras } = await dadosDoPais(cod);
  if (!hs.length && !extras.length) throw new Error('sem manchetes deste país agora');
  const ctx = contexto(hs, extras), temp = historias.temperatura(cod);
  const relacionados = [...new Set(hs.flatMap(h => h.paises).filter(p => p !== cod))].slice(0, 8).map(nomePais);
  const entrada = `AGORA: ${agoraTxt()}\nTAREFA: o usuário clicou em ${nomePais(cod)} [${cod}] no globo. Faça UM comentário sobre ${nomePais(cod)} hoje: resuma as notícias mais importantes do país, explique por que provavelmente estão acontecendo e como ligam com outros países. Comece com uma abertura no tom certo citando o país (se for leve, algo como "Ôpa, ${nomePais(cod).replace(/^(.)/, s => s)} hoje…"). Em "historia" use "pais".\nTERMÔMETRO: ${temp.manchetes24h} manchetes sobre ${nomePais(cod)} nas últimas 24 h${temp.esquentou ? ` (esquentou: o normal é perto de ${temp.esquentou.normal})` : ''}.${relacionados.length ? '\nPAÍSES QUE APARECEM JUNTO: ' + relacionados.join(', ') + '.' : ''}\n\nHISTÓRIAS QUE CITAM ${nomePais(cod).toUpperCase()}:\n${hs.map(blocoHistoria).join('\n') || '(nenhuma nas fontes rápidas)'}\n\nOUTRAS MANCHETES DO PAÍS (Google Notícias):\n${extras.map(x => `  [${x.id}] tom: ${x.tom} · ${x.titulo} (${x.fonte || 'fonte'}, ${hora(x.quando)})`).join('\n') || '(nenhuma)'}\n\n${blocoMemoria(mem.comentarios.filter(c => c.pais === cod || hs.some(h => h.id === c.historia)).slice(0, 6))}`;
  const esq = { ...COMENTARIO };
  let r = await ia.gerar({ tarefa: 'pais', modelo: 'rapido', urgente: true, sistema: SISTEMA, entrada, esquema: esq });
  let c = r.dados, probs = conferir(c, ctx, { pais: cod });
  if (probs.length) {
    reprovados.unshift({ em: new Date().toISOString(), provedor: r.provedor, historia: 'pais ' + cod, probs: probs.slice(0, 5) });
    r = await ia.gerar({ tarefa: 'pais', modelo: 'rapido', urgente: true, sistema: SISTEMA, entrada: entrada + `\n\nSUA RESPOSTA ANTERIOR FOI RECUSADA PELA CONFERÊNCIA: ${probs.join('; ')}.\nRefaça seguindo as regras.`, esquema: esq });
    c = r.dados; probs = conferir(c, ctx, { pais: cod });
    if (probs.length) { reprovados.unshift({ em: new Date().toISOString(), provedor: r.provedor, historia: 'pais ' + cod, probs: probs.slice(0, 5) }); throw new Error('a análise não passou na conferência: ' + probs.slice(0, 2).join('; ')); }
  }
  c.id = novoId(); c.em = new Date().toISOString(); c.provedor = r.provedor; c.historia = 'pais';
  return { comentario: paraJanela(c, ctx, 'pais', { pais: cod, nome: nomePais(cod) }), assinatura: [...ctx.m.keys()].sort().join(',') };
}
// a janela pergunta pelo comentário do país; na 1ª vez começa a preparar (resposta { pendente })
function pais(cod, { preparar } = {}) {
  if (!preparar) janelaAte = Date.now() + 6 * 60e3;
  const e = porPais.get(cod);
  if (e && e.gerando) return { pendente: true };
  if (e && e.comentario && Date.now() - e.em < (e.dito ? 30 : 60) * 60e3) {
    if (!preparar && !e.dito) { e.dito = true; lembrar(e.comentario, 'país ' + nomePais(cod), cod); }
    return preparar ? { pronto: true } : { comentario: e.comentario };
  }
  if (e && e.erro && Date.now() - e.em < 2 * 60e3) return { erro: e.erro };
  const novo = { em: Date.now(), gerando: true };
  porPais.set(cod, novo);
  gerarPais(cod).then(r => { Object.assign(novo, { em: Date.now(), gerando: false, comentario: r.comentario, assinatura: r.assinatura, dito: false }); },
    err => { Object.assign(novo, { em: Date.now(), gerando: false, erro: err.message }); });
  if (porPais.size > 60) porPais.delete(porPais.keys().next().value);
  return { pendente: true };
}

// ---------- panorama: "para onde o mundo vai" ----------
let gerandoPanorama = null;
async function gerarPanorama() {
  if (gerandoPanorama) return gerandoPanorama;
  gerandoPanorama = (async () => {
    const { historias: todas } = await historias.obter();
    const top = todas.filter(h => h.fontes >= 2 || h.n >= 2).slice(0, 20);
    const ctx = contexto(top), anterior = mem.panoramas[0];
    const entrada = `AGORA: ${agoraTxt()}\nTAREFA: faça o PANORAMA "para onde o mundo vai": junte as histórias em 3 a 5 FIOS principais (temas que ligam vários países). Para cada fio: nome curto, tom, as histórias [h...], quem empurra o quê (leitura, com marca de hipótese), 1 a 3 fatos com fontes, 1 ou 2 leituras e 1 ou 2 próximos passos POSSÍVEIS (sempre como hipótese, com fontes). Abertura curta. Se houver panorama anterior na memória, diga em "continuidade" o que mudou desde ele.\n\nHISTÓRIAS:\n${top.map(blocoHistoria).join('\n')}\n\n${anterior ? `PANORAMA ANTERIOR [${anterior.id}] (${hora(anterior.em)}): ${anterior.fios.map(f => f.nome + ': ' + (f.leitura || []).map(x => x.texto).join(' ')).join(' | ').slice(0, 1200)}` : 'PANORAMA ANTERIOR: (nenhum)'}`;
    const r = await ia.gerar({ tarefa: 'panorama', modelo: 'forte', sistema: SISTEMA, entrada, esquema: ESQ_PANORAMA });
    const p = r.dados, fios = [];
    for (const f of (p.fios || []).slice(0, 5)) {
      const probs = conferir(f, ctx);
      if (f.quem_empurra && !HIPOTESE.test(norm(f.quem_empurra))) delete f.quem_empurra;
      if (f.quem_empurra && numeros(f.quem_empurra).length) delete f.quem_empurra;
      if (probs.length) { reprovados.unshift({ em: new Date().toISOString(), provedor: r.provedor, historia: 'panorama: ' + f.nome, probs: probs.slice(0, 5) }); continue; }
      fios.push({ nome: String(f.nome).slice(0, 60), tom: f.tom, historias: f.historias || [], quem_empurra: f.quem_empurra || '', fatos: f.fatos, leitura: f.leitura, proximos_passos: f.proximos_passos || [], fontesCitadas: f.fontesCitadas });
    }
    if (!fios.length) throw new Error('o panorama não passou na conferência');
    const cont = p.continuidade && anterior && String(p.continuidade.memoria).replace(/[\[\]]/g, '') === anterior.id && !numeros(p.continuidade.texto).length ? p.continuidade.texto : '';
    const serio = fios.some(f => f.tom === 'sério');
    let abertura = String(p.abertura || '').trim(); if (/\d/.test(abertura) || abertura.split(/\s+/).length > 12 || (serio && /!/.test(abertura))) abertura = 'Panorama do mundo agora.';
    const citadas = [...new Set(fios.flatMap(f => f.fontesCitadas))];
    const pano = {
      id: 'p' + (mem.prox++).toString(36), em: new Date().toISOString(), provedor: r.provedor, abertura, continuidade: cont, fios,
      baseado: citadas.map(id => { const x = ctx.m.get(id); return { id, titulo: x.titulo, fonte: x.fonte, link: x.link, quando: x.quando }; }),
    };
    // a versão falada: abertura, o que mudou e, de cada fio, o nome, o 1º fato e a 1ª leitura
    pano.partes = [{ tipo: 'abertura', texto: abertura }, ...(cont ? [{ tipo: 'memoria', texto: cont }] : []),
      ...fios.slice(0, 4).flatMap(f => [{ tipo: 'abertura', texto: f.nome + '.' }, { tipo: 'fato', texto: f.fatos[0].texto, fontes: f.fatos[0].fontes }, { tipo: 'leitura', texto: f.leitura[0].texto, fontes: f.leitura[0].fontes }])]
      .map(x => ({ ...x, texto: x.texto.trim().replace(/([^.!?…])$/, '$1.') }));
    mem.panoramas.unshift(pano); gravarMem();
    return pano;
  })().finally(() => { gerandoPanorama = null; });
  return gerandoPanorama;
}
function panorama() {
  janelaAte = Date.now() + 6 * 60e3;
  return { panorama: mem.panoramas[0] || null, gerando: !!gerandoPanorama };
}

// ---------- rotina em segundo plano: só trabalha com a janela aberta ----------
function iniciar() {
  setInterval(async () => {
    if (Date.now() > janelaAte) return;                                  // ninguém olhando: não gasta nada
    try {
      if (fila.length < 2 && !gerandoLote && Date.now() - ultimoLote > 25 * 60e3) await lote();
      // panorama: de 8 em 8 horas (3 por dia), só com a janela aberta
      const ult = mem.panoramas[0]; if (!gerandoPanorama && (!ult || Date.now() - new Date(ult.em).getTime() > 8 * 3600e3)) gerarPanorama().catch(e => { ultimoErro = e.message; });
      // deixa prontos os 4 países mais quentes do termômetro, para o clique responder na hora
      const quentes = Object.entries(require('./calor').dados().paises || {}).sort((a, b) => b[1].total - a[1].total).slice(0, 4).map(([c]) => c);
      for (const c of quentes) if (!porPais.has(c) || (!porPais.get(c).gerando && Date.now() - porPais.get(c).em > 50 * 60e3)) { pais(c, { preparar: true }); break; }
    } catch { }
  }, 60e3);
}
function estado() {
  return { nome: NOME, provedores: ia.estado(), fila: fila.length, gerando: !!gerandoLote, ultimoLote: ultimoLote ? new Date(ultimoLote).toISOString() : null, ultimoErro,
    panorama: mem.panoramas[0] ? mem.panoramas[0].em : null, memoria: mem.comentarios.length, reprovados: reprovados.slice(0, 8) };
}
function historico() { return { comentarios: mem.comentarios.slice(0, 40), panoramas: mem.panoramas.slice(0, 3).map(p => ({ id: p.id, em: p.em, fios: p.fios.map(f => f.nome) })) }; }

module.exports = { iniciar, proximo, pais, panorama, gerarPanorama, estado, historico, lote, conferir, _ctx: contexto };
