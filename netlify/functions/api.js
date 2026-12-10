// VERSÃO WEB do Vigia Global (Netlify): responde o /api/* da janela com o MESMO motor do PC (motor/*.js).
// É só para LER, e responde: notícias por país e estado, termômetro, AO VIVO, plantão, resumo do dia e TV ao vivo.
// Não tem vigiados, avisos (Windows e Telegram) nem "abrir no Brave": isso precisa do motor no PC, e o token do Telegram
// nunca sobe para cá (a pasta dados/ não vai para a Netlify, e com VIGIA_WEB o motor/avisos.js não avisa nada).
// Sem motor ligado o tempo todo: cada pedido lê as fontes na hora (a função fica "morna" alguns minutos e lembra o que leu),
// e a CDN da Netlify guarda cada resposta por uns minutos (Netlify-CDN-Cache-Control). O site em si é a pasta dist/web,
// montada por ferramentas/gerar-web.js. Detalhes no CLAUDE.md ("Versão web").
const os = require('os');
const path = require('path');
process.env.VIGIA_WEB = '1';
process.env.VIGIA_DADOS = path.join(os.tmpdir(), 'vigia-web-dados');      // nada de dados/ de verdade (ver motor/dados.js)

const { noticias, CATEGORIAS } = require('../../motor/noticias');
const calor = require('../../motor/calor');
const plantao = require('../../motor/plantao');
const resumo = require('../../motor/resumo');
const tv = require('../../motor/tv');
const sentinela = require('../../motor/sentinela');
const ESTADOS = require('./estados-nomes.json');           // { BR: ['Acre', …], … }, gerado por ferramentas/gerar-web.js

// A Netlify corta a função em 10 s. O que não chegou até o prazo continua na próxima vez que a função acordar.
function ate(promessa, ms) {
  let t; const prazo = new Promise(r => { t = setTimeout(r, ms); });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(t));
}
// { d } ou { erro }: um erro que chegar depois do prazo não derruba a função
const seguro = p => p.then(d => ({ d }), e => ({ erro: e.message }));
// cdn = segundos que a CDN guarda a resposta (0 = não guarda: resposta incompleta ou erro)
function resposta(code, obj, cdn = 0) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' };
  if (cdn) headers['Netlify-CDN-Cache-Control'] = `public, durable, s-maxage=${cdn}, stale-while-revalidate=${cdn * 4}`;
  return { statusCode: code, headers, body: JSON.stringify(obj) };
}
const SO_NO_PC = 'Isso só funciona no Vigia do PC (a versão web é só para ler).';
const estadoValido = (p, e) => Array.isArray(ESTADOS[p]) && ESTADOS[p].includes(e);

async function api(rel, q, metodo) {
  if (rel === '/api/saude') return resposta(200, { ok: true, app: 'vigia-global', web: true, assuntos: Object.keys(CATEGORIAS), brave: false }, 3600);

  // notícias de um país (ou de um estado), só dos assuntos pedidos: /api/noticias?p=JP&cats=economia
  if (rel === '/api/noticias') {
    const p = String(q.p || '').toUpperCase(), e = q.e;
    if (e && !estadoValido(p, e)) return resposta(400, { erro: 'Estado desconhecido' });
    const pedidos = String(q.cats || '').split(',').filter(c => CATEGORIAS[c] || (e && c === 'geral'));
    const r = await ate(seguro(noticias(p, pedidos.length ? pedidos : Object.keys(CATEGORIAS), e || null)), 8500);
    if (!r) return resposta(503, { erro: 'O Google Notícias demorou; tente de novo' });
    if (r.erro) return resposta(502, { erro: r.erro });
    return r.d ? resposta(200, r.d, r.d.falhas ? 60 : 900) : resposta(400, { erro: 'País desconhecido' });
  }
  // termômetro: mede de novo se a medição tem mais de 15 min
  if (rel === '/api/calor') {
    const atual = calor.dados();
    if (!atual.em || Date.now() - new Date(atual.em).getTime() > 15 * 60e3) await ate(calor.atualizar().catch(() => { }), 8500);
    const d = calor.dados();
    return resposta(200, d, d.em ? 600 : 0);
  }
  // plantão (faixa, plantões, "esquentando"; ?p=BR e &e=estado) e a lista AO VIVO
  if (rel === '/api/plantao' || rel === '/api/aovivo') {
    await ate(plantao.atualizarWeb(), 8000);
    if (rel === '/api/aovivo') { const d = plantao.lista(); return resposta(200, d, d.itens.length ? 90 : 0); }
    const p = String(q.p || '').toUpperCase(), e = q.e;
    const d = plantao.dados(/^[A-Z]{2}$/.test(p) ? p : null, e && estadoValido(p, e) ? e : null);
    return resposta(200, d, d.fontes.some(f => f.ok) ? 90 : 0);
  }
  if (rel === '/api/resumo') {
    await ate(plantao.atualizarWeb(), 5000);
    const d = await ate(resumo.obter().catch(() => null), 4000);
    return d ? resposta(200, d, 900) : resposta(503, { erro: 'Sem resposta do Google Notícias; tente de novo' });
  }
  // TV ao vivo: a lista e o vídeo que está no ar agora (só dos canais da lista)
  if (rel === '/api/tv') return resposta(200, tv.lista(), 3600);
  if (rel === '/api/tv/aovivo') {
    const r = await ate(seguro(tv.aoVivo(String(q.c || ''), 'denovo' in q)), 8500);
    if (!r) return resposta(503, { erro: 'O YouTube demorou; tente de novo' });
    if (r.erro) return resposta(502, { erro: r.erro });
    return r.d ? resposta(200, r.d, 'denovo' in q ? 0 : 300) : resposta(400, { erro: 'Canal desconhecido' });
  }
  // vigiados: só a leitura (vazia); gravar, testar aviso, mandar resumo e abrir no Brave são coisas do PC
  if (rel === '/api/vigiados' && metodo === 'GET') return resposta(200, { ...sentinela.resumo(), web: true }, 3600);
  if (['/api/vigiados', '/api/vigiados/testar', '/api/resumo/enviar', '/api/abrir'].includes(rel)) return resposta(403, { erro: SO_NO_PC });
  return resposta(404, { erro: 'Não encontrado' });
}

exports.handler = async event => {
  // o netlify.toml manda /api/* para cá; o caminho chega como /api/... ou /.netlify/functions/api/...
  const rel = '/api' + String(event.path || '').replace(/^\/(\.netlify\/functions\/)?api/, '').replace(/\/+$/, '');
  try { return await api(rel === '/api' ? '/api/' : rel, event.queryStringParameters || {}, event.httpMethod || 'GET'); }
  catch (e) { return resposta(502, { erro: e.message }); }
};
