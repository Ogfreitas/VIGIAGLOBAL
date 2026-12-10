// Monta a VERSÃO WEB do Vigia Global para a Netlify (o netlify.toml chama isto antes de publicar):
//   dist/web/                                janela, TV, cidades, ícones e os mapas dos estados (o site, arquivos fixos)
//   netlify/functions/estados-nomes.json     os nomes dos estados de cada país (a função confere o ?e= com ele)
// As notícias vêm da função netlify/functions/api.js, que usa o mesmo motor/ do PC.
// Vai SÓ o que está na lista abaixo: nada de dados/ (token do Telegram), motor/, ferramentas/ nem documentos.
// Uso: node ferramentas/gerar-web.js   e depois   npx netlify-cli deploy --prod   (veja o CLAUDE.md, "Versão web")
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..'), WEB = path.join(RAIZ, 'dist', 'web');
fs.rmSync(WEB, { recursive: true, force: true });
fs.mkdirSync(path.join(WEB, 'estados'), { recursive: true });
for (const f of ['vigia-global.html', 'tv.html', 'cidades.js', 'orbita.js', 'icone.ico', 'icone.png', 'icone.svg']) fs.copyFileSync(path.join(RAIZ, f), path.join(WEB, f));

const nomes = {};
for (const f of fs.readdirSync(path.join(RAIZ, 'estados'))) {
  const m = /^([A-Z]{2})\.json$/.exec(f); if (!m) continue;
  fs.copyFileSync(path.join(RAIZ, 'estados', f), path.join(WEB, 'estados', f));
  try { nomes[m[1]] = JSON.parse(fs.readFileSync(path.join(RAIZ, 'estados', f), 'utf8')).estados.map(e => e.nome); } catch { }
}
fs.writeFileSync(path.join(RAIZ, 'netlify', 'functions', 'estados-nomes.json'), JSON.stringify(nomes));

// conferência: nada além dos arquivos da lista
const tudo = [], andar = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? andar(path.join(d, e.name)) : tudo.push(path.relative(WEB, path.join(d, e.name))); };
andar(WEB);
const estranho = tudo.filter(f => !/^(vigia-global\.html|tv\.html|cidades\.js|orbita\.js|icone\.(ico|png|svg)|estados[\\/][A-Z]{2}\.json)$/.test(f));
if (estranho.length) { console.error('arquivo inesperado na versão web: ' + estranho.join(', ')); process.exit(1); }
console.log(`versão web pronta: dist/web (${tudo.length} arquivos) · estados de ${Object.keys(nomes).length} países`);
