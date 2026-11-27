/* Sala Inteligente: extras.js
   Acrescenta partes novas ao site sem alterar o index.html.
   Instalação: uma linha dentro do <head>:  <script src="extras.js"></script>
   1) Troca o USB (Web Serial) pelo Wi-Fi: o site fala com o servidor FastAPI (main.py).
   2) Barra lateral, "Sala em tempo real", Metodologia e Equipe. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('style.css', document.currentScript.src).href;
  document.head.append(css);

  /* =====================================================================
     1) Wi-Fi: uma "porta virtual" que fala com a FastAPI.
     O painel original continua igual: ele pensa que abriu uma porta serial,
     mas as linhas de estado vêm de GET /api/status e os comandos vão por POST /api/comando.
     ===================================================================== */
  async function enderecoDaApi() {
    if (location.protocol === 'file:') {
      throw new Error('Abra o site pelo servidor FastAPI, não diretamente pelo arquivo HTML.');
    }
    const r = await fetch('/api/saude', { cache: 'no-store' });
    if (!r.ok) throw new Error(`FastAPI respondeu HTTP ${r.status}`);
    const info = await r.json();
    if (info.servico !== 'sala-inteligente') {
      throw new Error('O endereço atual não é o servidor da Sala Inteligente.');
    }
    return location.origin;
  }

  function portaWifi(base) {
    const enc = new TextEncoder(), dec = new TextDecoder();
    let timer = null, falhas = 0, aguardando = false;
    const readable = new ReadableStream({
      start(ctrl) {
        const linha = (t) => ctrl.enqueue(enc.encode(t + '\n'));
        const ciclo = async () => {
          try {
            const r = await fetch(base + '/api/status', { cache: 'no-store' });
            falhas = 0;
            if (r.ok) { aguardando = false; linha(JSON.stringify(await r.json())); }
            else if (!aguardando) { aguardando = true; linha('Aguardando a placa enviar dados pelo Wi-Fi…'); }
          } catch (e) {
            if (++falhas >= 3) {
              clearInterval(timer);
              ctrl.error(new Error('o servidor FastAPI não responde'));
              setTimeout(() => { const b = $('btnSair'); if (b && !b.hidden) b.click(); }, 300);
            }
          }
        };
        timer = setInterval(ciclo, 1000);
        ciclo();
      },
      cancel() { clearInterval(timer); },
    });
    const writable = new WritableStream({
      async write(chunk) {
        const r = await fetch(base + '/api/comando', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cmd: dec.decode(chunk).trim() }),
        });
        if (!r.ok) throw new Error('o servidor recusou o comando (HTTP ' + r.status + ')');
      },
    });
    return { readable, writable, open: async () => {}, close: async () => clearInterval(timer) };
  }

  Object.defineProperty(navigator, 'serial', {
    configurable: true,
    value: { requestPort: async () => portaWifi(await enderecoDaApi()), addEventListener() {}, removeEventListener() {} },
  });

  /* =====================================================================
     2) Dados e ícones
     ===================================================================== */
  const GRUPOS = {
    site:     { rotulo: 'Desenvolvimento do site', cor: '#1f6fd1' },
    sistema:  { rotulo: 'Sistema embarcado',       cor: '#5b34d6' },
    pendente: { rotulo: 'Função a definir',        cor: '#6f8378' },
  };
  const EQUIPE = [
    { n: 'João Guilherme', g: 'site', foto: 'fotos/joao-guilherme.jpg' },
    { n: 'Levi Matias', g: 'site', foto: 'fotos/levi-matias.png' },
    { n: 'Kauê Guilherme', g: 'site', foto: 'fotos/kaue-guilherme.png' },
    { n: 'Isac Galdino', g: 'sistema', foto: 'fotos/isac-galdino.png' },
    { n: 'Victor Levi', g: 'sistema', foto: 'fotos/victor-levi.png' },
    { n: 'Adiel Silva', g: 'sistema', foto: 'fotos/adiel-silva.jpg' },
    { n: 'Isaac Eduardo', g: 'sistema', foto: 'fotos/isaac-eduardo.png' },
    { n: 'Antonio Leonardo', g: 'site', foto: 'fotos/antonio-leonardo.jpg' },
  ];
  const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const I = {
    casa: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    painel: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
    energia: 'M12 2v10M5.6 6.6a8 8 0 1 0 12.8 0',
    play: 'M6 4l14 8-14 8z',
    chip: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3',
    fluxo: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h4a3 3 0 0 1 3 3v4',
    grupo: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    sino: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    olho: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    led: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
    graf: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  };
  const NAV = [
    ['#', 'Início', I.casa], ['#sistema', 'Sistema', I.fluxo], ['#painel', 'Painel', I.painel],
    ['#dispositivos', 'Ao vivo', I.energia], ['#simulacao', 'Simulação', I.play],
    ['#montagem', 'Montagem', I.chip], ['#metodologia', 'Método', I.graf], ['#equipe', 'Equipe', I.grupo],
  ];

  let lendoTelemetria = false;
  async function atualizarTelemetria() {
    if (lendoTelemetria) return;
    lendoTelemetria = true;
    try {
      const r = await fetch('/api/telemetria', { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const resposta = await r.json();
      if (!resposta.online || !resposta.dados) {
        $('exTeleStatus').textContent = 'Aguardando leituras do ESP32';
        $('exTeleDist').textContent = '—';
        $('exTeleRtc').textContent = '—';
        $('exTeleLeds').textContent = '—';
        $('exTeleBtns').textContent = '—';
        return;
      }
      const t = resposta.dados;
      $('exTeleStatus').textContent = 'Dados recebidos pela API';
      $('exTeleDist').textContent = t.ultrassom_ok ? `${Number(t.distancia_cm).toFixed(1)} cm` : 'Falha de leitura';
      $('exTeleRtc').textContent = t.rtc_ok ? t.hora_rtc : 'Falha no RTC';
      $('exTeleLeds').textContent = `Vermelho ${t.leds.vermelho ? 'aceso' : 'apagado'}, amarelo ${t.leds.amarelo ? 'aceso' : 'apagado'}, azul ${t.leds.azul ? 'aceso' : 'apagado'}`;
      $('exTeleBtns').textContent = `Botão 1 ${t.botoes.botao_1 ? 'pressionado' : 'solto'}, botão 2 ${t.botoes.botao_2 ? 'pressionado' : 'solto'}`;
    } catch (e) {
      $('exTeleStatus').textContent = `Falha ao consultar API: ${e.message}`;
    } finally {
      lendoTelemetria = false;
    }
  }

  /* =====================================================================
     3) Estatísticas do dia (guardadas só neste navegador)
     ===================================================================== */
  const hoje = new Date().toLocaleDateString('sv');
  let est = { dia: hoje, h: Array(24).fill(0), s: 0 };
  try {
    const v = JSON.parse(localStorage.getItem('sala.stats.v1'));
    if (v && v.dia === hoje && Array.isArray(v.h) && v.h.length === 24) est = v;
  } catch (e) { /* começa do zero */ }
  const salvarEst = () => { try { localStorage.setItem('sala.stats.v1', JSON.stringify(est)); } catch (e) { /* ignora */ } };

  /* =====================================================================
     4) Montagem das partes novas
     ===================================================================== */
  function html(s) { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; }
  const iniciais = (n) => n.replace(/\(.*\)/, '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-');

  function montarRail() {
    const nav = html(`<nav class="rail" aria-label="Navegação principal">${NAV.map(([h, t, d]) =>
      `<a href="${h}" title="${t}">${ic(d)}<span>${t}</span></a>`).join('')}</nav>`);
    document.body.prepend(nav);
    const links = [...nav.querySelectorAll('a')];
    const marcar = (alvo) => links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === alvo)));
    marcar('#');
    const obs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) marcar('#' + e.target.id); }),
      { rootMargin: '-40% 0px -55% 0px' });
    ['sistema', 'painel', 'dispositivos', 'simulacao', 'montagem', 'metodologia', 'equipe']
      .forEach((id) => { const s = $(id); if (s) obs.observe(s); });
    addEventListener('scroll', () => { if (scrollY < 200) marcar('#'); }, { passive: true });
  }

  function montarAoVivo() {
    const sec = html(`
<section id="dispositivos" class="ex-sec">
  <div class="miolo">
    <h2>Sala em tempo real</h2>
    <div class="ex-dash">
      <div class="ex-col">
        <div class="ex-banner">
          <div>
            <h3 id="exSaud">Olá, turma!</h3>
            <p id="exResumo"></p>
            <p id="exProx" class="ex-mini"></p>
          </div>
          <svg viewBox="0 0 260 130" aria-hidden="true"><circle cx="190" cy="42" r="22" fill="#fff6d6"/><path d="M0 130V92c30-34 62-34 92 0 20-22 50-30 80-6 24-14 60-4 88 14v30z" fill="#f08c1d" opacity=".85"/><path d="M60 130v-18c24-24 54-24 80 0 22-14 54-12 80 6v12z" fill="#e0701a" opacity=".85"/></svg>
        </div>
        <div class="ex-metricas">
          <div class="ex-card ex-gauge">
            <h3>Presença na sala</h3>
            <div class="ex-ring">
              <svg viewBox="0 0 200 200" aria-hidden="true"><circle class="trilha" cx="100" cy="100" r="80"/><circle id="exAnel" class="valor" cx="100" cy="100" r="80" stroke-dasharray="0 502.7"/></svg>
              <b id="exPct" role="img" aria-label="Presença">0%</b>
            </div>
            <p class="ex-nota">Indicador do protocolo antigo; a regra de presença do HC-SR04 ainda não foi definida.</p>
          </div>
          <div class="ex-card ex-num"><h3>Eventos legados hoje</h3><b id="exMov">0</b><p>Do protocolo antigo do painel</p></div>
          <div class="ex-card ex-num"><h3>Sinais legados hoje</h3><b id="exSin">0</b><p>Registrados pelo protocolo antigo</p></div>
        </div>
      </div>
      <aside class="ex-col" aria-label="Dispositivos e estatísticas">
        <div>
          <h3 class="ex-sub">Dispositivos</h3>
          <div class="ex-disp">
            <button type="button" id="exAlarme" class="ex-dev c1" role="switch" aria-checked="false" disabled>
              <span class="ex-top">${ic(I.sino)}<span class="ex-sw"></span></span><span><strong>Alarme (legado)</strong><small id="exAlarmeT">Sem conexão</small></span></button>
            <button type="button" id="exBuz" class="ex-dev c2" role="switch" aria-checked="false" disabled>
              <span class="ex-top">${ic(I.energia)}<span class="ex-sw"></span></span><span><strong>BUZ (legado)</strong><small id="exBuzT">Sem conexão</small></span></button>
            <div class="ex-dev c3" role="status">
              <span class="ex-top">${ic(I.olho)}</span><span><strong>Presença (legado)</strong><small id="exPirT">Sem conexão</small></span></div>
            <div class="ex-dev c4" role="status">
              <span class="ex-top">${ic(I.led)}</span><span><strong>LEDs</strong><small id="exLedT">Sem conexão</small></span></div>
          </div>
        </div>
        <div>
          <div class="ex-card ex-telemetria" aria-label="Leituras físicas reportadas pelo ESP32">
            <h3>Leituras do ESP32</h3>
            <p id="exTeleStatus" class="ex-nota">Aguardando leituras do ESP32</p>
            <dl>
              <dt>HC-SR04</dt><dd id="exTeleDist">—</dd>
              <dt>RTC DS1307</dt><dd id="exTeleRtc">—</dd>
              <dt>LEDs</dt><dd id="exTeleLeds">—</dd>
              <dt>Botões</dt><dd id="exTeleBtns">—</dd>
            </dl>
          </div>
        </div>
        <div>
          <h3 class="ex-sub">Equipe</h3>
          <div class="ex-avs" id="exAvs"></div>
        </div>
        <div class="ex-card ex-grafico">
          <h3>Movimentos por hora, hoje</h3>
          <svg viewBox="0 0 240 112" role="img" aria-label="Gráfico de movimentos detectados em cada hora do dia">
            <line class="eixo" x1="0" y1="88" x2="240" y2="88"/>
            <polygon id="exArea" class="area" points=""/><polyline id="exLinha" class="linha" points=""/>
            <text x="0" y="104">0 h</text><text x="60" y="104">6 h</text><text x="116" y="104">12 h</text><text x="176" y="104">18 h</text><text x="224" y="104">23 h</text>
          </svg>
          <p id="exVazioG" class="ex-nota">Nenhum movimento registrado hoje.</p>
        </div>
      </aside>
    </div>
  </div>
</section>`);
    $('simulacao').before(sec);

    const avs = $('exAvs');
    EQUIPE.forEach((m) => {
      const a = html(`<a href="#equipe" title="${m.n}" aria-label="${m.n}">${iniciais(m.n)}</a>`);
      a.style.setProperty('--cor', GRUPOS[m.g].cor);
      avs.append(a);
    });
    avs.append(html('<a href="#equipe" class="mais" aria-label="Ver a equipe completa">+</a>'));

    $('exAlarme').addEventListener('click', () => $('armar').click());
    $('exBuz').addEventListener('click', () => ($('exBuz').getAttribute('aria-checked') === 'true' ? $('btnParar') : $('btnTestar')).click());
    desenharGrafico();
    sincronizar();
    setInterval(sincronizar, 500);
    atualizarTelemetria();
    setInterval(atualizarTelemetria, 1000);
  }

  function desenharGrafico() {
    const max = Math.max(1, ...est.h);
    const pts = est.h.map((v, i) => `${(i * 240 / 23).toFixed(1)},${(88 - v / max * 72).toFixed(1)}`);
    $('exLinha').setAttribute('points', pts.join(' '));
    $('exArea').setAttribute('points', `0,88 ${pts.join(' ')} 240,88`);
    $('exVazioG').hidden = est.h.some((v) => v > 0);
    $('exMov').textContent = est.h.reduce((a, b) => a + b, 0);
    $('exSin').textContent = est.s;
  }

  // Lê o painel original (sem alterá-lo) e espelha nos cartões novos.
  function sincronizar() {
    const on = !$('controles').disabled;
    const ocup = on && $('faixa').dataset.estado === 'ocupada';
    const toca = on && !$('sinoAviso').hidden;
    const arm = on && $('armar').checked;
    const sw = (id, ligado, texto, ativo) => {
      const b = $(id); b.setAttribute('aria-checked', String(ligado)); b.disabled = !ativo;
    };
    sw('exAlarme', arm, '', on); $('exAlarmeT').textContent = !on ? 'Sem conexão' : `Legado: ${arm ? 'armado' : 'desarmado'}`;
    sw('exBuz', toca, '', on); $('exBuzT').textContent = !on ? 'Sem conexão' : `Legado: ${toca ? 'tocando' : 'em silêncio'}`;
    $('exPirT').textContent = !on ? 'Sem conexão' : ocup ? 'Atividade no estado legado' : 'Sem atividade no estado legado';
    $('exLedT').textContent = !on ? 'Sem conexão' : 'Função das cores a confirmar';

    const h = new Date().getHours();
    $('exSaud').textContent = (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + ', turma!';
    $('exResumo').textContent = on ? `${$('presTitulo').textContent}. ${$('presSub').textContent}` : 'Conecte a placa pelo Wi-Fi ou abra a demonstração no painel.';
    const prox = $('proxHora').textContent;
    $('exProx').textContent = on && prox !== '—' ? `Próximo intervalo às ${prox}, ${$('proxSub').textContent}.` : '';

    let pct = 0;
    if (ocup) {
      const m = /há (\d+) (s|min|h)/.exec($('presSub').textContent);
      const seg = m ? +m[1] * (m[2] === 's' ? 1 : m[2] === 'min' ? 60 : 3600) : 0;
      pct = Math.round(Math.max(0, 30 - seg) / 30 * 100);
    }
    $('exPct').textContent = pct + '%';
    $('exAnel').setAttribute('stroke-dasharray', `${(pct * 502.7 / 100).toFixed(1)} 502.7`);
  }

  // Conta eventos novos do registro original.
  function observarRegistro() {
    new MutationObserver((muts) => muts.forEach((mu) => mu.addedNodes.forEach((li) => {
      const t = li.textContent || '';
      if (t.includes('Movimento detectado')) est.h[new Date().getHours()]++;
      else if (t.includes('Sinal de intervalo tocando')) est.s++;
      else return;
      salvarEst(); desenharGrafico();
    }))).observe($('log'), { childList: true });

    const busca = html('<input class="ex-busca" type="search" placeholder="Buscar no registro de eventos" aria-label="Buscar no registro de eventos">');
    $('logVazio').before(busca);
    const filtrar = () => {
      const q = busca.value.trim().toLowerCase();
      [...$('log').children].forEach((li) => { li.hidden = !!q && !li.textContent.toLowerCase().includes(q); });
    };
    busca.addEventListener('input', filtrar);
    new MutationObserver(filtrar).observe($('log'), { childList: true });
  }

  function montarMetodologia() {
    const sec = html(`
<section id="metodologia" class="ex-sec">
  <div class="miolo">
    <h2>Como o projeto foi conduzido</h2>
    <ol class="ex-ciclo">
      <li><h3>Requisitos</h3><p>Entender o problema da sala e escrever o que o sistema precisa fazer.</p></li>
      <li><h3>Projeto</h3><p>Desenhar a arquitetura, as ligações do circuito e as telas.</p></li>
      <li><h3>Implementação</h3><p>Construir em ciclos curtos: primeiro o circuito, depois o site.</p></li>
      <li><h3>Testes</h3><p>Verificar cada requisito na simulação, na demonstração e na placa.</p></li>
      <li><h3>Entrega</h3><p>Documentar, apresentar e registrar o que aprendemos.</p></li>
    </ol>

    <h3 class="ex-sub">Arquitetura do sistema</h3>
    <div class="ex-fluxo" role="img" aria-label="Sensor e placa com Wi-Fi enviam dados ao servidor FastAPI, que entrega ao site no navegador">
      <div class="ex-no">HC-SR04, RTC, LEDs e botões<small>Hardware informado; funções em confirmação</small></div>
      <div class="ex-no">ESP32 com Wi-Fi<small>Envia telemetria periodicamente</small></div>
      <div class="ex-no">Servidor FastAPI<small>HTTP e JSON</small></div>
      <div class="ex-no">Site<small>Painel no navegador</small></div>
    </div>

    <h3 class="ex-sub">Práticas profissionais</h3>
    <div class="ex-praticas">
      <div class="ex-card"><h3>Scrum</h3><p>Sprints curtas, backlog priorizado, reunião rápida de alinhamento e revisão ao final de cada ciclo.</p></div>
      <div class="ex-card"><h3>Kanban</h3><p>Quadro com A fazer, Fazendo, Em revisão e Feito. Limite de tarefas em andamento por pessoa.</p></div>
      <div class="ex-card"><h3>Git e revisão</h3><p>Uma ramificação por tarefa, commits claros e revisão por outro integrante antes de juntar ao projeto.</p></div>
      <div class="ex-card"><h3>Testes em camadas</h3><p>Simulação no Wokwi, modo demonstração do site e teste final no circuito real.</p></div>
      <div class="ex-card"><h3>Documentação viva</h3><p>A API se documenta sozinha em <code>/docs</code> e a tabela de montagem fica junto do código.</p></div>
      <div class="ex-card"><h3>Segurança básica</h3><p>Comandos validados no servidor, token opcional na placa e uso dentro da rede local.</p></div>
    </div>

    <h3 class="ex-sub">Requisitos e verificação</h3>
    <div class="ex-rolagem">
      <table>
        <thead><tr><th scope="col">Código</th><th scope="col">Requisito</th><th scope="col">Como verificamos</th></tr></thead>
        <tbody>
          <tr><td>RF01</td><td>Enviar a distância do HC-SR04 e os estados dos dois botões; regra de presença/fallback ainda precisa ser definida.</td><td>Validar leitura, falha do sensor e ações dos botões no ESP32 físico</td></tr>
          <tr><td>RF02</td><td>Enviar estados do RTC DS1307 e dos LEDs vermelho, amarelo e azul; funções dos LEDs ainda precisam ser definidas.</td><td>Comparar telemetria com o circuito e com o visor</td></tr>
          <tr><td>RF03</td><td>Mostrar a telemetria recebida no painel, com atualização periódica.</td><td>Endpoint /api/telemetria e painel do site</td></tr>
          <tr><td>RF04</td><td>Enviar comandos do site ao ESP32 e confirmar sua execução.</td><td>Fila com confirmação; comandos ainda precisam ser mapeados ao firmware</td></tr>
          <tr><td>RNF01</td><td>Comunicar pelo Wi-Fi com a API FastAPI em HTTP e JSON, autenticando o dispositivo.</td><td>Teste dos endpoints em /docs e validação física pendente</td></tr>
          <tr><td>RNF02</td><td>Interface responsiva, com tema claro e escuro, e operável pelo teclado.</td><td>Teste no celular e no computador</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</section>`);
    $('montagem').after(sec);
  }

  function reduzir(arquivo) {
    return new Promise((ok, falha) => {
      const img = new Image(), url = URL.createObjectURL(arquivo);
      img.onload = () => {
        const s = 240, c = document.createElement('canvas');
        c.width = c.height = s;
        const k = Math.max(s / img.width, s / img.height), w = img.width * k, hh = img.height * k;
        c.getContext('2d').drawImage(img, (s - w) / 2, (s - hh) / 2, w, hh);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', .82));
      };
      img.onerror = falha;
      img.src = url;
    });
  }

  function montarEquipe() {
    const cont = (g) => EQUIPE.filter((m) => g === 'todos' || m.g === g).length;
    const sec = html(`
<section id="equipe" class="ex-sec">
  <div class="miolo">
    <h2>Quem fez o projeto</h2>
    <p class="ex-equipe-intro">Conheça as pessoas por trás da Sala Inteligente. Passe o mouse sobre uma foto ou clique no círculo para personalizá-la.</p>
    <div class="ex-filtros" role="group" aria-label="Filtrar a equipe">
      <button type="button" class="btn" data-f="todos" aria-pressed="true">Todos (${cont('todos')})</button>
      <button type="button" class="btn" data-f="site" aria-pressed="false">Site (${cont('site')})</button>
      <button type="button" class="btn" data-f="sistema" aria-pressed="false">Sistema (${cont('sistema')})</button>
    </div>
    <div id="exEquipe" class="ex-grupos">
      <section class="ex-grupo" data-categoria="site" aria-labelledby="exEquipeSiteTitulo">
        <h3 id="exEquipeSiteTitulo" class="ex-grupo-titulo">Equipe responsável pelo site</h3>
        <ul id="exEquipeSite" class="ex-equipe"></ul>
      </section>
      <section class="ex-grupo" data-categoria="sistema" aria-labelledby="exEquipeSistemaTitulo">
        <h3 id="exEquipeSistemaTitulo" class="ex-grupo-titulo">Equipe responsável pelo sistema</h3>
        <ul id="exEquipeSistema" class="ex-equipe"></ul>
      </section>
    </div>
  </div>
</section>`);
    $('metodologia').after(sec);

    const listas = { site: $('exEquipeSite'), sistema: $('exEquipeSistema') };
    EQUIPE.forEach((m) => {
      const chave = 'sala.foto.' + slug(m.n);
      const li = html(`
<li class="ex-membro" data-g="${m.g}">
  <label class="ex-foto sem-foto" title="Escolher a foto de ${m.n}">
    <img alt="Foto de ${m.n}" hidden>
    <span class="ex-ini" aria-hidden="true">${iniciais(m.n)}</span>
    <span class="ex-add" aria-hidden="true">Adicionar foto</span>
    <input class="ex-vh" type="file" accept="image/*" aria-label="Escolher a foto de ${m.n}">
  </label>
  <h3>${m.n}</h3><p>${GRUPOS[m.g].rotulo}</p>
</li>`);
      li.style.setProperty('--cor', GRUPOS[m.g].cor);
      const img = li.querySelector('img'), rot = li.querySelector('.ex-foto'), inp = li.querySelector('input');
      const mostrar = (src) => { img.src = src; img.hidden = false; rot.classList.remove('sem-foto'); };
      img.addEventListener('error', () => { img.hidden = true; rot.classList.add('sem-foto'); });
      let salva = '';
      try { salva = localStorage.getItem(chave) || ''; } catch (e) { /* ignora */ }
      if (m.foto || salva) mostrar(m.foto || salva);
      inp.addEventListener('change', async () => {
        if (!inp.files[0]) return;
        try {
          const d = await reduzir(inp.files[0]);
          mostrar(d);
          try { localStorage.setItem(chave, d); } catch (e) { /* ignora */ }
        } catch (e) { /* arquivo que não é imagem */ }
      });
      listas[m.g].append(li);
    });

    sec.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
      sec.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      sec.querySelectorAll('.ex-grupo').forEach((grupo) => {
        grupo.hidden = b.dataset.f !== 'todos' && grupo.dataset.categoria !== b.dataset.f;
      });
    }));
  }

  /* =====================================================================
     5) Textos que falavam de USB passam a falar de Wi-Fi
     ===================================================================== */
  const TROCAS = [
    ['Conectar o Arduino pela USB', 'Conectar a placa pelo Wi-Fi'],
    ['Funciona no Chrome ou no Edge, no computador. O navegador pede para você escolher a porta do Arduino.',
     'Funciona em qualquer navegador, no computador ou no celular. O site fala com a placa pelo Wi-Fi, através do servidor FastAPI (main.py).'],
    ['pela porta USB a cada segundo', 'pelo Wi-Fi, até o servidor FastAPI, a cada segundo'],
    ['A comunicação é por texto, a 115200 baud, uma linha por mensagem. O site envia comandos e o Arduino responde com uma linha de estado em JSON.',
     'A comunicação é por HTTP, com mensagens em JSON, através do servidor FastAPI. O site envia os comandos e a placa devolve o estado.'],
    ['Cabo USB', 'Módulo Wi-Fi (ESP32 ou Uno R4 WiFi)'],
    ['Arduino no computador com Chrome ou Edge', 'Mesma rede do computador que roda o servidor FastAPI'],
    ['Alimenta a placa e leva os dados até o site.', 'Leva o estado e os comandos entre a placa e o site.'],
  ];
  function trocarTextos() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      for (const [de, para] of TROCAS) if (n.nodeValue.includes(de)) n.nodeValue = n.nodeValue.replace(de, para);
    }
    $('avisoSerial').hidden = true;
    $('btnSerial').disabled = false;
  }

  document.addEventListener('DOMContentLoaded', () => {
    trocarTextos();
    montarRail();
    montarAoVivo();
    montarMetodologia();
    montarEquipe();
    observarRegistro();
  });
})();
