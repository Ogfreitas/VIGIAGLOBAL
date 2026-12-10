// Onde o motor guarda o estado (vigiados, histórico do termômetro, plantões, config do Telegram).
// No PC é a pasta dados/ do Vigia. A versão web (netlify/functions/api.js) troca por uma pasta temporária com VIGIA_DADOS,
// assim nada dela lê nem escreve na dados/ de verdade, nem nos testes feitos neste PC.
const path = require('path');
module.exports = process.env.VIGIA_DADOS || path.join(__dirname, '..', 'dados');
