// ÓRBITA na janela (plano em docs/ROBO_ANALISTA.md): o cartão do analista, a voz (Web Speech API, voz Natural do Edge),
// a legenda no ritmo da voz, o comentário no painel do país e o painel completo (tecla I). Carregado DEPOIS do script
// principal do vigia-global.html, de quem usa el(), linkBrave(), modoLeve, detalhe, ultimoInput e companhia.
// Desempenho: parado entre falas não desenha nada; a onda e a boca andam no laço do globo (Orbita.quadro, chamado pelo
// animacoesPequenas) e só enquanto ele fala; no modo leve não tem onda. A IA roda no motor; aqui só se pede o pronto.
(() => {
  const $ = id => document.getElementById(id);
  const card = $('orbita'), legRot = $('orbRot'), legTxt = $('orbTxt'), statusEl = $('orbStatus'), baseBtn = $('orbBase'), baseLista = $('orbLista');
  const somBtn = $('orbSom'), pularBtn = $('orbPular'), abrirBtn = $('orbAbrir'), onda = $('orbOnda'), avatar = $('orbAvatar'), painel = $('orbitaPainel');
  const ROT = { abertura: '', fato: 'FATO', leitura: 'LEITURA', memoria: 'MEMÓRIA' };
  const PADRAO = { ligado: true, intervalo: 5, voz: '', vel: 1.05, volume: 0.9, mudo: false, minimizado: false };
  let cfg = { ...PADRAO };
  try { cfg = { ...PADRAO, ...JSON.parse(localStorage.getItem('vigia.orbita') || '{}') }; } catch { }
  const salvar = () => { try { localStorage.setItem('vigia.orbita', JSON.stringify(cfg)); } catch { } };
  let ativo = false, estadoMotor = null, atual = null, sessao = 0, falando = false, buscando = false, proxima = Date.now() + 45e3;
  let batida = 0, bocaAberta = false, ultimoComentario = null, ultimoPais = null, ondaLimpa = true;

  // ---------- vozes ----------
  let vozes = [];
  const lerVozes = () => { vozes = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter(v => /^pt/i.test(v.lang)); };
  if (window.speechSynthesis) { lerVozes(); speechSynthesis.addEventListener('voiceschanged', lerVozes); }
  function vozEscolhida() {
    if (cfg.voz) { const v = vozes.find(x => x.name === cfg.voz); if (v) return v; }
    return vozes.find(v => /Francisca.*Natural/i.test(v.name)) || vozes.find(v => /Ant[oô]nio.*Natural/i.test(v.name)) || vozes.find(v => /Natural/i.test(v.name) && /pt-BR/i.test(v.lang))
      || vozes.find(v => /pt-BR/i.test(v.lang)) || vozes[0] || null;
  }
  // a janela do PC abre o Edge com --autoplay-policy=no-user-gesture-required: tenta falar já; se o navegador recusar
  // ('not-allowed'), fica só a legenda até o primeiro clique ou tecla
  let somBloqueado = false;
  for (const tipo of ['pointerdown', 'keydown']) addEventListener(tipo, () => { somBloqueado = false; }, { passive: true, capture: true });
  const podeSom = () => !cfg.mudo && !!window.speechSynthesis && !!vozEscolhida() && !somBloqueado;

  // ---------- falar (uma frase por vez, com a legenda andando junto) ----------
  // partes: [{ tipo, texto }]; aoMudar(i, txtVisivel) a cada palavra; devolve uma Promise que termina no fim (ou ao cancelar)
  function falar(partes, aoMudar) {
    const minha = ++sessao;
    falando = true; pintarAvatar();
    return new Promise(fim => {
      let i = 0;
      const acabou = () => { if (minha === sessao) { falando = false; bocaAberta = false; pintarAvatar(); limparOnda(); } fim(minha === sessao); };
      const proxima = () => {
        if (minha !== sessao) return fim(false);
        if (i >= partes.length) return acabou();
        const p = partes[i], txt = p.texto;
        aoMudar(i, '');
        if (podeSom()) {
          const u = new SpeechSynthesisUtterance(txt), v = vozEscolhida();
          u.voice = v; u.lang = v.lang; u.rate = cfg.vel; u.volume = cfg.volume;
          let teveFronteira = false;
          u.onboundary = ev => { if (minha !== sessao || ev.name !== 'word') return; teveFronteira = true; const fimPal = txt.slice(ev.charIndex).search(/[\s]|$/); aoMudar(i, txt.slice(0, ev.charIndex + Math.max(1, fimPal))); batida = performance.now(); bocaAberta = !bocaAberta; pintarAvatar(); };
          u.onstart = () => { setTimeout(() => { if (!teveFronteira && minha === sessao) aoMudar(i, txt); }, 900); };
          u.onend = () => { if (minha !== sessao) return; aoMudar(i, txt); i++; setTimeout(proxima, 260); };
          u.onerror = ev => { if (minha !== sessao) return; if (ev.error === 'not-allowed') { somBloqueado = true; statusTxt('🔊 clique em qualquer lugar da janela para eu falar'); } aoMudar(i, txt); i++; setTimeout(proxima, Math.max(1800, txt.split(/\s+/).length * 330)); };
          speechSynthesis.speak(u);
        } else {                                          // calado: só a legenda, no tempo de uma fala
          aoMudar(i, txt); batida = performance.now();
          setTimeout(() => { if (minha !== sessao) return fim(false); i++; proxima(); }, Math.max(2200, txt.split(/\s+/).length * 360));
        }
      };
      proxima();
    });
  }
  function calar() { sessao++; falando = false; bocaAberta = false; try { window.speechSynthesis && speechSynthesis.cancel(); } catch { } pintarAvatar(); limparOnda(); }

  // ---------- avatar (pixel art) e onda ----------
  const ROSTO = ['..#####..', '.#.....#.', '#..o.o..#', '#.......#', '#..mmm..#', '.#.....#.', '..#####..'];
  function pintarAvatar() {
    const g = avatar.getContext('2d'); g.clearRect(0, 0, 27, 21);
    ROSTO.forEach((linha, y) => [...linha].forEach((ch, x) => {
      if (ch === '.') return;
      if (ch === 'm' && !(falando && bocaAberta) && x !== 4) return;
      g.fillStyle = ch === '#' ? '#4ADE80' : ch === 'o' ? (falando ? '#F0FDF4' : '#86EFAC') : '#D1FAE5';
      g.fillRect(x * 3, y * 3, 3, 3);
    }));
  }
  function limparOnda() { if (!ondaLimpa) { onda.getContext('2d').clearRect(0, 0, onda.width, onda.height); ondaLimpa = true; } }
  // chamado pelo laço do globo (animacoesPequenas): desenha só enquanto ele fala
  function quadro(t) {
    if (!falando || modoLeve || card.hidden) { limparOnda(); return; }
    const g = onda.getContext('2d'), W = onda.width, H = onda.height, f = Math.max(0, 1 - (performance.now() - batida) / 450);
    g.clearRect(0, 0, W, H); g.fillStyle = '#4ADE80';
    for (let k = 0; k < 12; k++) { const h = 2 + (H - 3) * (0.18 + 0.82 * f) * (0.45 + 0.55 * Math.abs(Math.sin(t * 9 + k * 1.7))); g.fillRect(k * 6, (H - h) / 2, 4, h); }
    ondaLimpa = false;
  }

  // ---------- o cartão ----------
  const statusTxt = s => { statusEl.textContent = s; };
  function mostrarBase(lista, alvoBtn, alvoOl) {
    alvoBtn.textContent = `baseado em (${lista.length}) ▾`;
    alvoBtn.onclick = () => { alvoOl.hidden = !alvoOl.hidden; alvoBtn.textContent = `baseado em (${lista.length}) ${alvoOl.hidden ? '▾' : '▴'}`; };
    alvoOl.replaceChildren(...lista.map(b => { const li = el('li'), a = el(b.link ? 'a' : 'span', '', b.titulo); if (b.link) linkBrave(a, b); li.append(a, el('small', '', ` · ${b.fonte || ''}${b.quando ? ' · ' + new Date(b.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}`)); return li; }));
  }
  async function tocar(c) {
    atual = c; ultimoComentario = c;
    card.classList.toggle('serio', c.tom === 'sério');
    mostrarBase(c.baseado || [], baseBtn, baseLista); baseLista.hidden = true;
    statusTxt(c.tipo === 'pais' ? `falando de ${c.nome}` : c.tipo === 'panorama' ? 'panorama do mundo' : 'comentando o mundo');
    const blocoPais = c.tipo === 'pais' ? painelEl.querySelector('.orb-pais') : null;
    const ok = await falar(c.partes, (i, vis) => {
      const p = c.partes[i];
      legRot.textContent = ROT[p.tipo] || ''; legRot.className = 'orb-rot ' + p.tipo; legTxt.textContent = vis; legTxt.className = p.tipo;
      if (blocoPais) blocoPais.querySelectorAll('.orb-partes p').forEach((x, k) => x.classList.toggle('agora', k === i));
    });
    if (blocoPais) blocoPais.querySelectorAll('.orb-partes p').forEach(x => x.classList.remove('agora'));
    statusTxt(cfg.ligado ? (cfg.mudo ? 'calado · só legenda' : 'ouvindo o mundo…') : 'desligado');
    proxima = Date.now() + cfg.intervalo * 60e3;
    if (painelAberto) montarPainel();
    return ok;
  }
  function podeFalarAgora() {
    if (!ativo || !cfg.ligado || falando || buscando) return false;
    if (document.hidden && !cfg.minimizado) return false;
    if (detalhe || vigAberto || aoAberto || resAberto || painelAberto) return false;
    if (!plBox.hidden || !ajudaEl.hidden || $('boot')) return false;
    return performance.now() / 1000 - ultimoInput > 45;
  }
  let guardado = null;                               // comentário que chegou quando já não dava para falar: vai na próxima vez
  async function checar() {
    if (Date.now() < proxima || !podeFalarAgora()) return;
    if (guardado && Date.now() - new Date(guardado.em).getTime() < 2 * 3600e3) { const c = guardado; guardado = null; await tocar(c); return; }
    buscando = true;
    let r = null;
    try { r = await fetch('/api/analista/proximo').then(x => x.json()); } catch { }
    buscando = false;
    if (r && r.comentario) { if (podeFalarAgora()) await tocar(r.comentario); else { guardado = r.comentario; proxima = Date.now() + 60e3; } return; }
    statusTxt(r && r.motivo ? r.motivo.slice(0, 90) : 'ouvindo o mundo…');
    proxima = Date.now() + (r && /preparando/.test(r.motivo || '') ? 50e3 : r ? 4 * 60e3 : 3 * 60e3);
  }

  // ---------- modo país: chamado pelo abrirDetalhe ----------
  async function pais(p) {
    if (!ativo || !cfg.ligado) return;
    calar(); ultimoPais = p.cod;
    const blk = el('div', 'orb-pais'), cab = el('div', 'orb-pais-cab'), partesEl = el('div', 'orb-partes'), bb = el('button', 'orb-base'), ol = el('ol', 'orb-lista');
    ol.hidden = true; bb.type = 'button'; bb.hidden = true;
    cab.append(el('b', '', '🛰 ÓRBITA comenta'), el('span', 'orb-tom', ''));
    const intro = { tipo: 'abertura', texto: `${p.nome} na tela… deixa eu ler as manchetes.` };
    partesEl.append(el('p', 'abertura carregando', intro.texto));
    blk.append(cab, partesEl, bb, ol, el('small', 'orb-ia', 'Análise gerada por IA — pode errar'));
    blocoAtual = { cod: p.cod, el: blk };
    const anexar = () => reanexar(p);
    anexar();
    const minha = sessao;
    falar([intro], () => { });                       // a frase sem IA, na hora do clique
    for (let n = 0; n < 30; n++) {                  // espera o motor (o 1º clique num país leva de 3 a 10 s)
      let r; try { r = await fetch('/api/analista/pais?p=' + p.cod).then(x => x.json()); } catch { r = { erro: 'motor fora do ar' }; }
      if (!detalhe || detalhe.p.cod !== p.cod) return;                        // já saiu do país
      if (r.comentario) {
        const c = r.comentario; anexar();
        cab.querySelector('.orb-tom').textContent = c.tom === 'sério' ? ' · tom sério' : '';
        blk.classList.toggle('serio', c.tom === 'sério');
        partesEl.replaceChildren(...c.partes.map(x => { const e = el('p', x.tipo); if (ROT[x.tipo]) e.append(el('b', '', ROT[x.tipo] + ' ')); e.append(x.texto); return e; }));
        bb.hidden = false; mostrarBase(c.baseado || [], bb, ol);
        while (falando && sessao === minha + 1) await new Promise(r2 => setTimeout(r2, 200));   // deixa a frase de entrada terminar
        if (!detalhe || detalhe.p.cod !== p.cod) return;
        await tocar(c);
        return;
      }
      if (r.erro) { partesEl.replaceChildren(el('p', 'abertura carregando', 'Sem análise agora: ' + r.erro.slice(0, 140))); return; }
      await new Promise(r2 => setTimeout(r2, 2000));
    }
    partesEl.replaceChildren(el('p', 'abertura carregando', 'A análise está demorando; tente abrir o país de novo daqui a pouco.'));
  }
  // o painel do país foi montado de novo (troca de filtro, volta do estado): devolve o bloco do ÓRBITA
  let blocoAtual = null;                             // { cod, el }: o bloco do ÓRBITA no painel do país
  function reanexar(p) { if (!blocoAtual || !p || blocoAtual.cod !== p.cod) return; const corpo = painelEl.querySelector('.corpo'); if (corpo && !corpo.contains(blocoAtual.el)) corpo.prepend(blocoAtual.el); }
  function saiuPais() { if (atual && atual.tipo === 'pais') calar(); }

  // ---------- painel completo (tecla I) ----------
  let painelAberto = false;
  function abrirPainel() {
    if (!ativo) { aviso('O ÓRBITA só existe no Vigia do PC', 3000); return; }
    if (detalhe) fecharDetalhe(); if (vigAberto) fecharVig(); if (aoAberto) fecharAo(); if (resAberto) fecharRes();
    painelAberto = true; hero.classList.add('aberto'); painel.hidden = false; montarPainel();
    atualizarEstado().then(() => painelAberto && montarPainel());
  }
  function fecharPainel() {
    if (!painelAberto) return;
    painelAberto = false; painel.hidden = true;
    if (!detalhe && !vigAberto && !aoAberto && !resAberto) hero.classList.remove('aberto');
  }
  const alternarPainel = () => painelAberto ? fecharPainel() : abrirPainel();
  let panoramaCache = null;
  async function montarPainel() {
    painel.replaceChildren();
    const cab = el('header'), tt = el('div'), x = el('button', 'fechar', '×');
    tt.append(el('b', '', '🛰 ÓRBITA'), el('small', '', 'o analista do Vigia · liga os pontos entre as notícias'));
    x.onclick = fecharPainel; x.setAttribute('aria-label', 'Fechar'); cab.append(tt, x);
    const corpo = el('div', 'corpo');
    corpo.append(el('div', 'orb-ia grande', 'Análise gerada por IA — pode errar. FATO = o que as manchetes dizem; LEITURA = a interpretação dele.'));
    // o último comentário inteiro
    if (ultimoComentario) {
      corpo.append(el('h5', '', 'O ÚLTIMO COMENTÁRIO'));
      const c = ultimoComentario, box = el('div', 'orb-pais' + (c.tom === 'sério' ? ' serio' : '')), ps = el('div', 'orb-partes'), bb = el('button', 'orb-base'), ol = el('ol', 'orb-lista');
      ps.append(...c.partes.map(p => { const e = el('p', p.tipo); if (ROT[p.tipo]) e.append(el('b', '', ROT[p.tipo] + ' ')); e.append(p.texto); return e; }));
      bb.type = 'button'; ol.hidden = true; mostrarBase(c.baseado || [], bb, ol);
      const de = el('button', 'vbtn', '↻ falar de novo'); de.type = 'button'; de.onclick = () => { fecharPainel(); calar(); tocar(c); };
      box.append(ps, bb, ol); corpo.append(box, de);
    }
    // panorama
    corpo.append(el('h5', '', 'PARA ONDE O MUNDO VAI'));
    const pan = el('div', 'orb-pan'); corpo.append(pan);
    try { panoramaCache = await fetch('/api/analista/panorama').then(r => r.json()); } catch { }
    const P = panoramaCache && panoramaCache.panorama;
    if (P) {
      pan.append(el('div', 'vestado', `feito ${new Date(P.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${P.continuidade ? ' · ' : ''}`));
      if (P.continuidade) pan.append(el('p', 'memoria', P.continuidade));
      for (const f of P.fios) {
        const b = el('div', 'orb-fio' + (f.tom === 'sério' ? ' serio' : ''));
        b.append(el('b', '', f.nome));
        if (f.quem_empurra) b.append(el('p', 'leitura', f.quem_empurra));
        for (const x2 of f.fatos) { const e = el('p', 'fato'); e.append(el('b', '', 'FATO '), x2.texto); b.append(e); }
        for (const x2 of f.leitura) { const e = el('p', 'leitura'); e.append(el('b', '', 'LEITURA '), x2.texto); b.append(e); }
        for (const x2 of f.proximos_passos || []) { const e = el('p', 'leitura'); e.append(el('b', '', 'PODE VIR '), x2.texto); b.append(e); }
        pan.append(b);
      }
      const bb = el('button', 'orb-base'), ol = el('ol', 'orb-lista'); bb.type = 'button'; ol.hidden = true; mostrarBase(P.baseado || [], bb, ol); pan.append(bb, ol);
      const ouvir = el('button', 'vbtn', '▶ ouvir o panorama'); ouvir.type = 'button';
      ouvir.onclick = () => { fecharPainel(); calar(); tocar({ id: P.id, tipo: 'panorama', tom: P.fios.some(f => f.tom === 'sério') ? 'sério' : 'leve', partes: P.partes, baseado: P.baseado }); };
      pan.append(ouvir);
    } else pan.append(el('div', 'vestado', panoramaCache && panoramaCache.gerando ? 'preparando o panorama (leva 1 ou 2 minutos)…' : 'ainda não tem panorama'));
    const novo = el('button', 'vbtn', '↻ fazer um panorama novo'); novo.type = 'button';
    novo.onclick = async () => { novo.disabled = true; novo.textContent = 'preparando… (1 a 2 min)'; try { await fetch('/api/analista/panorama', { method: 'POST' }); } catch { } setTimeout(() => painelAberto && montarPainel(), 90e3); };
    pan.append(novo);
    // o que ele já falou hoje
    try {
      const h = await fetch('/api/analista/historico').then(r => r.json());
      const hoje = new Date().toDateString(), lista = (h.comentarios || []).filter(c => new Date(c.em).toDateString() === hoje);
      corpo.append(el('h5', '', `HOJE ELE FALOU · ${lista.length}`));
      const ol = el('ol', 'orb-hist');
      for (const c of lista.slice(0, 20)) ol.append(el('li', '', `${new Date(c.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${c.titulo || ''}${c.resumo ? ' — ' + c.resumo.slice(0, 140) : ''}`));
      corpo.append(ol);
    } catch { }
    // ajustes
    corpo.append(el('h5', '', 'AJUSTES'));
    const linha = (rot, ctl) => { const l = el('label', 'vopc'); l.append(rot, ctl); corpo.append(l); return ctl; };
    const liga = linha('Comentar sozinho ', el('input')); liga.type = 'checkbox'; liga.checked = cfg.ligado; liga.onchange = () => { cfg.ligado = liga.checked; salvar(); if (!cfg.ligado) calar(); mostrarCard(); };
    const iv = linha('Intervalo ', el('select')); for (const m of [3, 5, 10, 15]) { const o = el('option', '', `a cada ${m} min`); o.value = m; o.selected = m === cfg.intervalo; iv.append(o); } iv.onchange = () => { cfg.intervalo = +iv.value; salvar(); };
    const vz = linha('Voz ', el('select'));
    { const o = el('option', '', 'automática (Francisca/Antônio)'); o.value = ''; vz.append(o); }
    for (const v of vozes) { const o = el('option', '', v.name.replace(/^Microsoft /, '').replace(/ - Portuguese.*$/, '') + (v.localService ? '' : ' · online')); o.value = v.name; o.selected = v.name === cfg.voz; vz.append(o); }
    vz.onchange = () => { cfg.voz = vz.value; salvar(); };
    const vel = linha('Velocidade ', el('input')); vel.type = 'range'; vel.min = 0.8; vel.max = 1.4; vel.step = 0.05; vel.value = cfg.vel; vel.onchange = () => { cfg.vel = +vel.value; salvar(); };
    const vol = linha('Volume ', el('input')); vol.type = 'range'; vol.min = 0; vol.max = 1; vol.step = 0.05; vol.value = cfg.volume; vol.onchange = () => { cfg.volume = +vol.value; salvar(); };
    const mudo = linha('Só legenda, sem voz (tecla S) ', el('input')); mudo.type = 'checkbox'; mudo.checked = cfg.mudo; mudo.onchange = () => { cfg.mudo = mudo.checked; salvar(); pintarSom(); };
    const min = linha('Falar com a janela minimizada ', el('input')); min.type = 'checkbox'; min.checked = cfg.minimizado; min.onchange = () => { cfg.minimizado = min.checked; salvar(); };
    const teste = el('button', 'vbtn', '▶ testar a voz'); teste.type = 'button'; teste.onclick = () => { calar(); falar([{ tipo: 'abertura', texto: 'Olá! Eu sou o Órbita, o analista do Vigia. Vou ligar os pontos entre as notícias do mundo.' }], () => { }); };
    corpo.append(teste);
    // de onde vem a IA
    if (estadoMotor) {
      corpo.append(el('h5', '', 'IA (GRÁTIS)'));
      const NOMES = { 'claude-cli': 'Claude Code deste PC', gemini: 'Gemini (cota grátis)', groq: 'Groq (cota grátis)' };
      for (const p of estadoMotor.provedores) corpo.append(el('div', 'vestado', `${p.livre ? '●' : '○'} ${NOMES[p.nome] || p.nome}: ${p.livre ? 'pronto' : p.motivo} · ${p.usados_hoje} pedido(s) hoje`));
      if (estadoMotor.ultimoErro) corpo.append(el('div', 'vestado', '⚠ ' + estadoMotor.ultimoErro.slice(0, 200)));
    }
    painel.append(cab, corpo, el('footer', '', 'I abre/fecha · S cala/solta a voz · Esc fecha'));
  }

  // ---------- botões, teclas, estado ----------
  function pintarSom() { somBtn.textContent = cfg.mudo ? '🔇' : '🔊'; somBtn.title = cfg.mudo ? 'Soltar a voz (S)' : 'Calar a voz (S): fica só a legenda'; }
  function alternarVoz() {
    if (!ativo) return;
    cfg.mudo = !cfg.mudo; salvar(); pintarSom();
    if (cfg.mudo && falando) { try { speechSynthesis.cancel(); } catch { } }
    aviso(cfg.mudo ? '🔇 ÓRBITA calado: só a legenda' : '🔊 ÓRBITA com voz', 1800);
  }
  somBtn.onclick = alternarVoz;
  pularBtn.onclick = () => { calar(); proxima = Date.now() + cfg.intervalo * 60e3; statusTxt('pulado · ouvindo o mundo…'); };
  abrirBtn.onclick = alternarPainel;
  addEventListener('keydown', ev => { if (ev.key === 'Escape' && painelAberto) fecharPainel(); });
  // mexeu na janela (fora do cartão) no meio de um comentário do ambiente: ele para
  for (const tipo of ['pointerdown', 'wheel']) addEventListener(tipo, ev => { if (falando && atual && atual.tipo === 'ambiente' && !card.contains(ev.target)) { calar(); statusTxt('pausado: você está mexendo'); proxima = Date.now() + 90e3; } }, { passive: true, capture: true });
  // lugar do cartão: na coluna da direita, logo acima do termômetro
  const calorBox = $('calorBox');
  const posicionar = () => { card.style.bottom = (calorBox.offsetHeight + 92 + 12) + 'px'; };
  new ResizeObserver(posicionar).observe(calorBox);
  function mostrarCard() { card.hidden = !ativo || !cfg.ligado; statusTxt(cfg.ligado ? (cfg.mudo ? 'calado · só legenda' : 'ouvindo o mundo…') : 'desligado'); }
  async function atualizarEstado() { try { const r = await fetch('/api/analista/estado'); if (r.ok) { estadoMotor = await r.json(); return true; } } catch { } return false; }
  (async () => {
    ativo = await atualizarEstado();               // na versão web (Netlify) a rota não existe: o ÓRBITA fica escondido
    pintarAvatar(); pintarSom(); mostrarCard(); posicionar();
    if (!ativo) return;
    setInterval(checar, 10e3);                     // só lógica (nada é desenhado aqui)
  })();

  const ultimoInputTeste = () => { ultimoInput = -999; };          // (só para o teste: finge que ninguém mexe há tempo)
  window.Orbita = { pais, saiuPais, reanexar, quadro, calar, alternarPainel, fecharPainel, alternarVoz, get falando() { return falando; }, _tocar: c => { tocar(c); return 1; }, _testar: () => { proxima = 0; ultimoInputTeste(); return checar(); }, get painelAberto() { return painelAberto; } };
})();
