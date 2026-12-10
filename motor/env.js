// Lê o .env da pasta do Vigia (chaves das IAs grátis do robô analista: GEMINI_API_KEY, GROQ_API_KEY...).
// Sem biblioteca: uma linha por chave, "NOME=valor", "#" é comentário. O que já está no ambiente do Windows vale mais.
// O .env está no .gitignore e nunca vai para o GitHub, para a pasta portátil nem para a versão web.
const fs = require('fs');
const path = require('path');
try {
  for (const linha of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linha);
    if (!m || linha.trim().startsWith('#')) continue;
    const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (v && process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
} catch { }
