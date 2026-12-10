// HISTÓRIAS do robô analista (sem IA, custo quase zero): junta as manchetes que o Vigia já tem
// (fontes rápidas do plantão, os destaques do resumo do dia e as manchetes do termômetro) em HISTÓRIAS:
// o mesmo fato contado por várias fontes vira uma história só, com os países e organizações envolvidos,
// a tendência (nova, crescendo, esfriando, estável) e o tom que o robô é OBRIGADO a usar (sério em tragédia).
// Nada de nota de "tensão" ou de risco: só contagem de manchetes, fontes e horário (veja melhorias-portal.md, "Fica de fora").
const fs = require('fs');
const path = require('path');
const DADOS_DIR = require('./dados');
const plantao = require('./plantao');
const calor = require('./calor');
const resumo = require('./resumo');
const { paisesNoTexto, semAcento } = require('./paises-texto');
const { paisDaFonte } = require('./fontes-pais');
const PAISES = require('./paises.json');

const ATORES = Object.entries(require('./atores.json')).filter(([k]) => !k.startsWith('_')).map(([nome, re]) => [nome, new RegExp(re, 'i')]);
const ARQ = path.join(DADOS_DIR, 'analista', 'historias.json');      // só os ids, para sobreviverem ao reinício do motor

// Tragédia, morte, guerra, desastre: o robô fala sério, sem brincadeira (decidido aqui, antes da IA)
const SERIO = /\b(mort[oa]s?|morre\w*|morreu|mata\w*|matou|feridos?|vitimas?|guerra|ataques?|atentados?|bombarde\w*|misseis|missil|drones?|explos\w*|terremotos?|sismo|tsunami|enchentes?|inundac\w*|furac\w*|tufao|ciclone|deslizamento|incendios?|massacre|tiroteio|chacina|assassin\w*|sequestr\w*|refens?|estupr\w*|abuso|suicid\w*|genocid\w*|fome|epidemia|surto|pandemia|desaparecid\w*|naufragio|queda de aviao|acidente|tragedia|desastre|conflito|combates?|tropas|invas\w*|invad\w*|ocupad\w*|nuclear\w*|armas|crimes? de guerra|ofensiva|soldados?|killed|dead|deaths?|dies|wounded|victims?|war|attacks?|strikes?|missiles?|bomb\w*|earthquake|flood\w*|hurricane|wildfire|massacre|shooting|hostages?|famine|outbreak|crash|disaster|troops|invasion|invade\w*|nuclear|weapons|offensive)\b/i;
const ASSUNTOS = [
  ['conflito', /\b(guerra|ataque|tropas|missil|misseis|bombarde\w*|drones?|militar\w*|exercito|cessar-fogo|ofensiva|war|troops|military|ceasefire)\b/i],
  ['desastre', /\b(terremoto|tsunami|enchente|furacao|tufao|ciclone|incendio florestal|seca|onda de calor|earthquake|flood|hurricane|wildfire)\b/i],
  ['economia', /\b(economia|inflacao|juros|pib|bolsa|dolar|mercado|tarifa\w*|exporta\w*|importa\w*|imposto\w*|petroleo|comercio|recessao|banco central|trade|tariffs?|economy|inflation|oil|taxes?)\b/i],
  ['diplomacia', /\b(acordo|cupula|negocia\w*|diplomat\w*|sancoes|embaixad\w*|chanceler|visita oficial|summit|talks|sanctions|deal)\b/i],
  ['politica', /\b(eleic\w*|presidente|governo|congresso|parlamento|ministro|partido|votac\w*|protestos?|election|government|president|parliament|protest\w*)\b/i],
  ['tecnologia', /\b(tecnologia|inteligencia artificial|\bia\b|chips?|semicondutor\w*|big tech|ciberataque|hacker\w*|satelite|foguete|nasa|spacex|technology|ai|cyber\w*)\b/i],
  ['saude', /\b(saude|vacina|virus|doenca|hospital|oms|health|vaccine)\b/i],
  ['justica', /\b(justica|tribunal|julgamento|condenad\w*|preso|prisao|corrupcao|stf|court|trial|arrest\w*|corruption)\b/i],
];

const chaveDe = n => (n.link || semAcento(n.titulo).toLowerCase()).slice(0, 300);
// id curto e estável de cada manchete (o "m12" que o robô cita e a tela mostra em "baseado em")
function idManchete(chave) { let h = 5381; for (let i = 0; i < chave.length; i++) h = ((h << 5) + h + chave.charCodeAt(i)) >>> 0; return 'm' + h.toString(36); }
const STOP = new Set('para pela pelo pelos pelas como mais apos sobre entre contra quando onde depois antes ainda diz dizem afirma segundo esta este essa esse isso pode podem deve devem sera foram sao novo nova novos novas from with that this after over into amid says said will have been were their about than what when where which while news world live video'.split(' '));
const raizesDe = t => new Set(semAcento(t).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !STOP.has(w)).map(w => w.slice(0, 6)));

let ids = { prox: 1, ultimas: [] };              // ultimas: [{ id, raizes: [...] }] das histórias do ciclo anterior
try { ids = { prox: 1, ultimas: [], ...JSON.parse(fs.readFileSync(ARQ, 'utf8')) }; } catch { }
let atual = { em: null, historias: [] }, montando = null;

// todas as manchetes que o Vigia tem agora, num formato só
async function manchetes() {
  const lista = [], vistas = new Set();
  const por = (n, extra) => {
    const titulo = String(n.titulo || '').trim(); if (!titulo) return;
    const chave = chaveDe(n); if (vistas.has(chave)) return; vistas.add(chave);
    lista.push({ id: idManchete(chave), titulo, original: n.en && n.trad && n.original ? n.original : '', fonte: n.fonte || '', link: n.link || '',
      quando: n.quando || null, paises: n.paises ? [...n.paises] : [...paisesNoTexto(titulo)], raizes: new Set(n.raizes || raizesDe(titulo + ' ' + (n.original || ''))),
      urgencia: n.urgencia || 0, vistoEm: extra.vistoEm || [], top: !!extra.top, fontesGoogle: extra.fontesGoogle || 0 });
  };
  // 1) fontes rápidas (24 h): Reddit, BBC, Al Jazeera, g1, CNN Brasil, DW, Google última hora
  for (const n of plantao.recentes()) { const p = paisDaFonte(n); por(n, { vistoEm: p ? [p] : [] }); }
  // 2) destaques do resumo do dia (o Google já junta as fontes de cada história)
  try {
    const r = await resumo.obter();
    for (const n of [...(r.mundo || []), ...(r.brasil || [])]) por({ ...n, fonte: (n.nomes || [n.fonte])[0] }, { top: true, fontesGoogle: n.fontes || 0 });
  } catch { }
  // 3) manchetes do termômetro (as 4 mais novas de cada país citado)
  for (const [cod, p] of Object.entries(calor.dados().paises || {})) for (const n of p.top || []) por({ ...n, paises: [...new Set([cod, ...paisesNoTexto(n.titulo)])] }, { vistoEm: n.vistoEm || [] });
  return lista;
}

// junta as manchetes em histórias: mesmo país e 2 raízes em comum, ou 3 raízes, a no máximo 8 h uma da outra
function agrupar(lista) {
  const ordem = lista.slice().sort((a, b) => (a.quando || '').localeCompare(b.quando || ''));
  const grupos = [];
  for (const m of ordem) {
    const t = m.quando ? new Date(m.quando).getTime() : Date.now();
    let melhor = null, nota = 0;
    for (const g of grupos) {
      if (Math.abs(t - g.ultimoT) > 8 * 3600e3) continue;
      let comuns = 0; for (const w of m.raizes) if (g.nucleo.has(w)) comuns++;
      const pais = m.paises.some(p => g.paisesSet.has(p));
      if (!((pais && comuns >= 2) || comuns >= 3)) continue;
      const s = comuns + (pais ? 1.5 : 0); if (s > nota) { nota = s; melhor = g; }
    }
    if (!melhor) { melhor = { itens: [], nucleo: new Set(), contagem: new Map(), paisesSet: new Set(), ultimoT: t }; grupos.push(melhor); }
    melhor.itens.push(m); m.paises.forEach(p => melhor.paisesSet.add(p)); melhor.ultimoT = Math.max(melhor.ultimoT, t);
    // o núcleo são as raízes que aparecem em pelo menos 2 manchetes (ou as da primeira): evita a história "engolir" assuntos vizinhos
    for (const w of m.raizes) melhor.contagem.set(w, (melhor.contagem.get(w) || 0) + 1);
    melhor.nucleo = new Set([...melhor.contagem].filter(([, c]) => c >= 2 || melhor.itens.length <= 2).map(([w]) => w));
  }
  return grupos;
}

function tendencia(itens) {
  const agora = Date.now(), ts = itens.map(i => i.quando ? new Date(i.quando).getTime() : agora);
  const primeira = Math.min(...ts), ultima = Math.max(...ts);
  const a = ts.filter(x => agora - x < 3 * 3600e3).length, b = ts.filter(x => agora - x >= 3 * 3600e3 && agora - x < 12 * 3600e3).length;
  if (agora - primeira < 3 * 3600e3) return 'nova';
  if (agora - ultima > 8 * 3600e3 || (a === 0 && b >= 2)) return 'esfriando';
  if (a >= 2 && a / 3 > (b / 9) * 1.5) return 'crescendo';
  return 'estável';
}

function montar(lista) {
  const grupos = agrupar(lista).filter(g => g.itens.length >= 1);
  const hist = grupos.map(g => {
    const itens = g.itens.slice().sort((a, b) => (b.quando || '').localeCompare(a.quando || ''));
    const fontes = new Set(itens.map(i => i.fonte).filter(Boolean));
    const nFontes = Math.max(fontes.size, ...itens.map(i => i.fontesGoogle || 0));
    const urg = Math.max(...itens.map(i => i.urgencia || 0));
    const textoTudo = semAcento(itens.map(i => i.titulo + ' ' + i.original).join(' ')).toLowerCase();
    const serio = urg >= 3 || SERIO.test(textoTudo);
    const atores = ATORES.filter(([, re]) => re.test(textoTudo)).map(([n]) => n);
    const contaPais = new Map(); for (const i of itens) for (const p of i.paises) contaPais.set(p, (contaPais.get(p) || 0) + 1);
    const paises = [...contaPais].sort((a, b) => b[1] - a[1]).map(([p]) => p).filter(p => PAISES[p]);
    const principal = itens.find(i => !i.original && i.top) || itens.find(i => !i.original) || itens[0];
    const assunto = (ASSUNTOS.find(([, re]) => re.test(textoTudo)) || ['geral'])[0];
    const tend = tendencia(itens);
    const recente = Date.now() - new Date(itens[0].quando || Date.now()).getTime();
    const peso = nFontes * 2 + Math.log2(1 + itens.length) * 2 + Math.min(urg, 3) + (itens.some(i => i.top) ? 3 : 0) + (tend === 'crescendo' ? 2 : tend === 'nova' ? 1 : 0) - Math.min(4, recente / (3 * 3600e3));
    return {
      raizes: [...g.nucleo].slice(0, 30), titulo: principal.titulo, paises, atores, fontes: nFontes, n: itens.length, urgencia: urg,
      tom: serio ? 'sério' : 'leve', assunto, tendencia: tend, primeira: itens[itens.length - 1].quando, ultima: itens[0].quando, peso: +peso.toFixed(2),
      vistoEm: [...new Set(itens.flatMap(i => i.vistoEm))].slice(0, 8),
      manchetes: itens.slice(0, 8).map(i => ({ id: i.id, titulo: i.titulo, original: i.original, fonte: i.fonte, link: i.link, quando: i.quando })),
    };
  }).sort((a, b) => b.peso - a.peso);
  // id estável: casa com a história do ciclo anterior que tem metade das raízes em comum
  const usados = new Set();
  for (const h of hist) {
    const r = new Set(h.raizes); let melhor = null, nota = 0;
    for (const u of ids.ultimas) {
      if (usados.has(u.id)) continue;
      let c = 0; for (const w of u.raizes) if (r.has(w)) c++;
      const j = c / Math.max(1, Math.min(r.size, u.raizes.length));
      if (j >= 0.5 && c >= 2 && j > nota) { nota = j; melhor = u; }
    }
    h.id = melhor ? melhor.id : 'h' + (ids.prox++).toString(36);
    usados.add(h.id);
  }
  ids.ultimas = hist.slice(0, 300).map(h => ({ id: h.id, raizes: h.raizes }));
  try { fs.mkdirSync(path.dirname(ARQ), { recursive: true }); fs.writeFileSync(ARQ, JSON.stringify(ids)); } catch { }
  return hist;
}

// as histórias de agora (refeitas no máximo a cada 2 min)
async function obter(forcar) {
  if (!forcar && atual.em && Date.now() - new Date(atual.em).getTime() < 120e3) return atual;
  if (montando) return montando;
  montando = (async () => { const lista = await manchetes(); atual = { em: new Date().toISOString(), total: lista.length, historias: montar(lista) }; return atual; })().finally(() => { montando = null; });
  return montando;
}
// as histórias de um país (ele aparece nas manchetes) e as ligações com outros países
async function doPais(cod, max = 8) {
  const { historias } = await obter();
  return historias.filter(h => h.paises.includes(cod)).slice(0, max);
}
// para o termômetro: o país esquentou (comparado com o normal dele)? usa o histórico de 24 h do calor.js
function temperatura(cod) {
  const p = (calor.dados().paises || {})[cod];
  return { manchetes24h: p ? p.total : 0, esquentou: calor.esquentou(cod) };
}

module.exports = { obter, doPais, temperatura, idManchete, SERIO };
