// IA do robô analista, com PROVEDOR TROCÁVEL e de graça (plano em docs/ROBO_ANALISTA.md, seção 4):
//   claude-cli  o Claude Code deste PC, na assinatura do dono (claude.exe -p, sem ferramentas, prompt enxuto: ~1 mil tokens de base)
//   gemini      cota grátis do Google AI Studio (chave GEMINI_API_KEY no .env); acha sozinho o modelo "flash-lite"
//   groq        cota grátis do Groq (chave GROQ_API_KEY no .env), modelo gpt-oss-120b
// Cada tarefa tem uma ordem (ANALISTA_ORDEM_AMBIENTE / _PAIS / _PANORAMA no .env); quem falha ou esgota a cota do dia passa
// a vez para o próximo. Acabou tudo: devolve erro "sem cota" e o robô espera o outro dia. NUNCA usa nada pago.
// Um pedido por vez (o clique no país fura a fila), com cache de 30 min para a mesma entrada.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const DADOS_DIR = require('./dados');

const PASTA = path.join(DADOS_DIR, 'analista');
const ARQ_USO = path.join(PASTA, 'uso.json');
const ORDEM_PADRAO = { ambiente: 'claude-cli,gemini,groq', pais: 'gemini,claude-cli,groq', panorama: 'claude-cli,gemini,groq' };
// cotas do dia (abaixo das grátis, que mudam sem aviso: em 10/2026 o Gemini Flash-Lite dava ~500/dia, o Groq gpt-oss ~1.000/dia)
const COTA = { 'claude-cli': { dia: 250, minuto: 6 }, gemini: { dia: +process.env.GEMINI_COTA_DIA || 400, minuto: 12 }, groq: { dia: +process.env.GROQ_COTA_DIA || 800, minuto: 25 } };

const claudeExe = () => {
  if (process.env.CLAUDE_EXE && fs.existsSync(process.env.CLAUDE_EXE)) return process.env.CLAUDE_EXE;
  const c = path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
  return fs.existsSync(c) ? c : null;
};
const PROVEDORES = {
  'claude-cli': { pronto: () => !!claudeExe(), falta: 'Claude Code não encontrado neste PC', chamar: chamarClaude },
  gemini: { pronto: () => !!process.env.GEMINI_API_KEY, falta: 'sem GEMINI_API_KEY no .env', chamar: chamarGemini },
  groq: { pronto: () => !!process.env.GROQ_API_KEY, falta: 'sem GROQ_API_KEY no .env', chamar: chamarGroq },
};

// ---------- uso do dia e pausas ----------
const hoje = () => new Date().toLocaleDateString('sv-SE');
let uso = { dia: hoje(), n: {}, erros: {} };
try { const u = JSON.parse(fs.readFileSync(ARQ_USO, 'utf8')); if (u.dia === hoje()) uso = { ...uso, ...u }; } catch { }
const minuto = {};                                   // provedor -> [horários dos pedidos no último minuto]
const pausa = {};                                    // provedor -> { ate, motivo } (login vencido, cota esgotada, erro repetido)
function gravarUso() { try { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(ARQ_USO, JSON.stringify(uso)); } catch { } }
function contar(p) {
  if (uso.dia !== hoje()) uso = { dia: hoje(), n: {}, erros: {} };
  uso.n[p] = (uso.n[p] || 0) + 1; gravarUso();
  (minuto[p] = (minuto[p] || []).filter(t => Date.now() - t < 60e3)).push(Date.now());
}
function livre(p) {
  if (uso.dia !== hoje()) uso = { dia: hoje(), n: {}, erros: {} };
  const P = PROVEDORES[p]; if (!P) return 'provedor desconhecido';
  if (!P.pronto()) return P.falta;
  if (pausa[p] && Date.now() < pausa[p].ate) return pausa[p].motivo;
  if ((uso.n[p] || 0) >= COTA[p].dia) return 'cota do dia usada (' + COTA[p].dia + ')';
  if ((minuto[p] || []).filter(t => Date.now() - t < 60e3).length >= COTA[p].minuto) return 'muitos pedidos neste minuto';
  return null;
}
function estado() {
  return Object.keys(PROVEDORES).map(p => ({ nome: p, livre: !livre(p), motivo: livre(p), usados_hoje: uso.n[p] || 0, cota_dia: COTA[p].dia }));
}

// ---------- os três provedores ----------
function textoJson(s) {                              // tira cercas ``` e pega o primeiro objeto JSON
  const t = String(s || '').replace(/```(?:json)?/g, '').trim();
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  return JSON.parse(i >= 0 ? t.slice(i, j + 1) : t);
}
function chamarClaude({ sistema, entrada, esquema, modelo }) {
  return new Promise((ok, erro) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vigia-ia-'));
    fs.writeFileSync(path.join(dir, 'sistema.txt'), sistema);
    const args = ['-p', '--model', modelo === 'forte' ? (process.env.ANALISTA_CLAUDE_FORTE || 'sonnet') : (process.env.ANALISTA_CLAUDE_RAPIDO || 'haiku'),
      '--output-format', 'json', '--tools', '', '--system-prompt-file', path.join(dir, 'sistema.txt'), '--no-session-persistence',
      '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands', '--json-schema', JSON.stringify(esquema)];
    const p = spawn(claudeExe(), args, { cwd: dir, windowsHide: true });
    try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { }       // não disputa CPU com o globo
    let out = '', err = '';
    const limite = setTimeout(() => { try { p.kill(); } catch { } }, modelo === 'forte' ? 240e3 : 120e3);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('error', e => { clearTimeout(limite); erro(e); });
    p.on('close', c => {
      clearTimeout(limite); fs.rm(dir, { recursive: true, force: true }, () => { });
      let j; try { j = JSON.parse(out); } catch { return erro(new Error((err || out || 'saiu com ' + c).slice(0, 300))); }
      if (j.is_error) return erro(new Error(String(j.result || j.subtype || 'erro').slice(0, 300)));
      try { ok(j.structured_output || textoJson(j.result)); } catch { erro(new Error('resposta sem JSON')); }
    });
    p.stdin.on('error', () => { }); p.stdin.end(entrada);
  });
}
let modeloGemini = process.env.GEMINI_MODELO || null;
async function acharModeloGemini() {
  if (modeloGemini) return modeloGemini;
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('Gemini respondeu ' + r.status);
  const ms = ((await r.json()).models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash-lite/.test(m.name) && !/image|tts|audio|live/.test(m.name));
  const versao = n => (/gemini-(\d+(?:\.\d+)?)/.exec(n) || [0, 0])[1] * 1;
  ms.sort((a, b) => (/preview|exp/.test(a.name) - /preview|exp/.test(b.name)) || versao(b.name) - versao(a.name));
  if (!ms.length) throw new Error('nenhum modelo flash-lite na conta do Gemini');
  return (modeloGemini = ms[0].name);           // ex.: "models/gemini-3.1-flash-lite"
}
async function chamarGemini({ sistema, entrada, esquema }) {
  const modelo = await acharModeloGemini();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${modelo}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema + '\n\nRESPONDA SÓ COM JSON NESTE ESQUEMA:\n' + JSON.stringify(esquema) }] },
      contents: [{ role: 'user', parts: [{ text: entrada }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.7 } }),
  });
  if (r.status === 429) { pausa.gemini = { ate: Date.now() + 10 * 60e3, motivo: 'cota grátis do Gemini esgotada agora' }; throw new Error('Gemini 429'); }
  if (!r.ok) throw new Error('Gemini respondeu ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  return textoJson(((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text).join(''));
}
async function chamarGroq({ sistema, entrada, esquema }) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.GROQ_API_KEY }, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ model: process.env.GROQ_MODELO || 'openai/gpt-oss-120b', response_format: { type: 'json_object' }, temperature: 0.7,
      messages: [{ role: 'system', content: sistema + '\n\nRESPONDA SÓ COM JSON NESTE ESQUEMA:\n' + JSON.stringify(esquema) }, { role: 'user', content: entrada }] }),
  });
  if (r.status === 429) { pausa.groq = { ate: Date.now() + 10 * 60e3, motivo: 'cota grátis do Groq esgotada agora' }; throw new Error('Groq 429'); }
  if (!r.ok) throw new Error('Groq respondeu ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return textoJson(((((await r.json()).choices || [])[0] || {}).message || {}).content);
}

// ---------- fila (um pedido por vez) e corrente de reservas ----------
const fila = []; let ocupado = false;
function naFila(fn, urgente) {
  return new Promise((ok, erro) => {
    const item = { fn, ok, erro }; urgente ? fila.unshift(item) : fila.push(item);
    const andar = () => { if (ocupado || !fila.length) return; ocupado = true; const it = fila.shift(); it.fn().then(it.ok, it.erro).finally(() => { ocupado = false; andar(); }); };
    andar();
  });
}
const cache = new Map();
// gerar({ tarefa: 'ambiente'|'pais'|'panorama', sistema, entrada, esquema, modelo: 'rapido'|'forte', urgente })
// → { dados, provedor, ms }   (erro com .semCota quando nenhum provedor grátis está livre)
function gerar(pedido) {
  const chave = crypto.createHash('sha1').update(pedido.tarefa + '|' + pedido.modelo + '|' + pedido.sistema + '|' + pedido.entrada).digest('hex');
  const c = cache.get(chave); if (c && Date.now() - c.em < 30 * 60e3) return Promise.resolve(c.r);
  return naFila(async () => {
    const ordem = (process.env['ANALISTA_ORDEM_' + pedido.tarefa.toUpperCase()] || ORDEM_PADRAO[pedido.tarefa] || ORDEM_PADRAO.ambiente).split(',').map(s => s.trim()).filter(Boolean);
    const motivos = [];
    for (const p of ordem) {
      const nao = livre(p); if (nao) { motivos.push(p + ': ' + nao); continue; }
      const t0 = Date.now();
      try {
        contar(p);
        const dados = await PROVEDORES[p].chamar(pedido);
        const r = { dados, provedor: p, ms: Date.now() - t0 };
        cache.set(chave, { em: Date.now(), r }); if (cache.size > 200) cache.delete(cache.keys().next().value);
        return r;
      } catch (e) {
        const msg = String(e.message || e);
        if (p === 'claude-cli' && /authenticat|log ?in|login|credential|expired|unauthori/i.test(msg)) pausa[p] = { ate: Date.now() + 30 * 60e3, motivo: 'o login do Claude Code venceu (rode "claude.cmd auth login")' };
        else if (/usage limit|rate limit|limit reached|quota/i.test(msg)) pausa[p] = { ate: Date.now() + 60 * 60e3, motivo: 'limite de uso atingido' };
        uso.erros[p] = msg.slice(0, 200); gravarUso();
        motivos.push(p + ': ' + msg.slice(0, 120));
      }
    }
    const e = new Error('nenhuma IA grátis disponível agora (' + motivos.join(' · ') + ')'); e.semCota = true; throw e;
  }, pedido.urgente);
}

module.exports = { gerar, estado, livre };
