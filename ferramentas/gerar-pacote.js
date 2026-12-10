// Monta a PASTA PORTÁTIL do Vigia Global, para levar a outro computador com Windows 10/11 sem instalar nada:
//   dist/VigiaGlobal/         Vigia Global.exe   o lançador (ferramentas/lancador.cs): só roda app\node.exe app\abrir.js
//                             LEIA-ME.txt        como abrir, atalho, ligar com o Windows, Telegram, como tirar
//                             app/               node.exe deste PC + motor + janela + TV + mapas dos estados + cidades
//   dist/VigiaGlobal.zip      a mesma pasta num .zip (um arquivo só para o pendrive)
// Por que pasta e não um .exe só (17/11/2026): o .exe que levava tudo embutido e se instalava sozinho foi pego pelo Kaspersky
// como cavalo de troia. Era falso positivo (ver CLAUDE.md), mas um .exe sem assinatura que solta outro .exe, copia a si mesmo,
// cria atalho de inicialização e roda escondido age igual a vírus. Aqui o único .exe nosso é um lançador de poucos KB, e o
// node.exe vai como veio, com a assinatura digital da OpenJS Foundation.
// Não vão: dados/ (token do Telegram, vigiados, histórico), ferramentas/ (coisas de desenvolvimento), motor/trazer-brave.cs
// (sem ele o motor não compila um .exe na hora para trazer o Brave para a frente, outra coisa que antivírus estranha; no outro
// PC a aba do Brave pode abrir atrás), versoes/, relevo/, .git. Cada montagem leva a versão (data, hora e commit) em app/versao.txt.
// Uso: node ferramentas/gerar-pacote.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const RAIZ = path.join(__dirname, '..'), DIST = path.join(RAIZ, 'dist');
const PASTA = path.join(DIST, 'VigiaGlobal'), APP = path.join(PASTA, 'app'), EXE = 'Vigia Global.exe';
const WIN = process.env.WINDIR || 'C:\\Windows';
const CSC = path.join(WIN, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const TAR = path.join(WIN, 'System32', 'tar.exe');           // o tar do Windows (bsdtar) faz .zip
for (const f of [CSC, TAR]) if (!fs.existsSync(f)) { console.error('faltou ' + f); process.exit(1); }

fs.rmSync(PASTA, { recursive: true, force: true });
fs.rmSync(path.join(DIST, 'VigiaGlobal.exe'), { force: true });      // o .exe de um arquivo só (o que o Kaspersky pegou)
fs.mkdirSync(APP, { recursive: true });
const copiar = rel => { const para = path.join(APP, rel); fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(path.join(RAIZ, rel), para); };
['servidor.js', 'abrir.js', 'vigia-global.html', 'tv.html', 'cidades.js', 'orbita.js', 'icone.ico', 'icone.png', 'icone.svg'].forEach(copiar);
for (const f of fs.readdirSync(path.join(RAIZ, 'motor'))) if (/\.(js|json)$/.test(f)) copiar('motor/' + f);
for (const f of fs.readdirSync(path.join(RAIZ, 'estados'))) if (/^[A-Z]{2}\.json$/.test(f)) copiar('estados/' + f);
fs.copyFileSync(process.execPath, path.join(APP, 'node.exe'));
fs.writeFileSync(path.join(APP, 'NODE-LICENCA.txt'), `node.exe é o Node.js ${process.version} oficial (licença MIT, https://nodejs.org), assinado pela OpenJS Foundation e levado junto para o Vigia rodar sem instalar nada.\n`);
let commit = ''; try { commit = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { }
const versao = new Date().toISOString().slice(0, 19).replace('T', ' ') + (commit ? ' ' + commit : '');
fs.writeFileSync(path.join(APP, 'versao.txt'), versao + '\n');

execFileSync(CSC, ['/nologo', '/optimize+', '/target:winexe', `/out:${path.join(PASTA, EXE)}`, `/win32icon:${path.join(RAIZ, 'icone.ico')}`,
  `/r:${path.join(path.dirname(CSC), 'System.Windows.Forms.dll')}`, path.join(__dirname, 'lancador.cs')], { stdio: 'inherit' });

const LEIA_ME = `VIGIA GLOBAL: notícias do mundo num globo
==========================================

COMO ABRIR
1. Se veio o arquivo VigiaGlobal.zip: clique nele com o botão direito e escolha "Extrair tudo".
2. Deixe a pasta VigiaGlobal onde quiser (por exemplo, em Documentos).
3. Abra o "Vigia Global.exe" que está dentro dela.

Precisa de Windows 10 ou 11 com o Microsoft Edge (já vem no Windows). Não precisa instalar nada:
o Node.js vai junto, dentro da pasta "app".

ATALHO NA ÁREA DE TRABALHO
Clique com o botão direito no "Vigia Global.exe" > Mostrar mais opções > Enviar para >
Área de trabalho (criar atalho).

LIGAR JUNTO COM O WINDOWS (opcional: os avisos chegam mesmo com a janela fechada)
1. Aperte Windows + R, digite shell:startup e dê Enter. Abre uma pasta.
2. Arraste o "Vigia Global.exe" para essa pasta com o botão DIREITO do mouse e escolha "Criar atalhos aqui".
3. Clique com o botão direito no atalho novo > Propriedades. No campo "Destino", depois das aspas do fim,
   escreva um espaço e --sem-janela. Clique em OK.

AVISOS NO TELEGRAM (opcional)
Copie o config.json da pasta "dados" do Vigia do outro computador para a pasta app\\dados daqui.

ATUALIZAR OU TIRAR DO COMPUTADOR
1. Feche a janela do Vigia. O motor continua ligado escondido: abra o Gerenciador de Tarefas
   (Ctrl + Shift + Esc), clique em "Node.js JavaScript Runtime" e em "Finalizar tarefa".
2. Para atualizar: guarde a pasta app\\dados (seus vigiados e o Telegram), troque a pasta VigiaGlobal
   pela nova e ponha a pasta dados de volta em app.
3. Para tirar: apague a pasta VigiaGlobal (e o atalho do shell:startup, se fez). Sobram só as
   preferências da janela em %LOCALAPPDATA%\\VigiaGlobal, que também podem ser apagadas.

SEGURANÇA
O "Vigia Global.exe" só abre o app\\node.exe (o Node.js oficial, assinado pela OpenJS Foundation)
com o app\\abrir.js. Ele não instala nada, não copia arquivos e não mexe no Windows.
Todo o código está aberto em https://github.com/Ogfreitas/VIGIAGLOBAL

Versão: ${versao}
`;
fs.writeFileSync(path.join(PASTA, 'LEIA-ME.txt'), '\ufeff' + LEIA_ME.replace(/\n/g, '\r\n'));

const zip = path.join(DIST, 'VigiaGlobal.zip');
fs.rmSync(zip, { force: true });
execFileSync(TAR, ['-a', '-c', '-f', zip, '-C', PASTA, EXE, 'LEIA-ME.txt', 'app'], { stdio: 'inherit' });
const mb = f => (fs.statSync(f).size / 1048576).toFixed(1) + ' MB';
console.log(`pronto: ${PASTA} (lançador de ${(fs.statSync(path.join(PASTA, EXE)).size / 1024).toFixed(0)} KB)`);
console.log(`        ${zip} (${mb(zip)}) · versão ${versao}`);
