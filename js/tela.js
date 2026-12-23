/* Tela do sorteio: desenha a guirlanda, anima e mostra o resultado.
   Quem escolhe o número é js/sorteio.js; aqui a animação só leva até ele. */
(function () {
  'use strict';

  const TOTAL = 80;
  const DURACAO = 4200;     // giro da luz, em ms
  const DESCANSO = 700;     // depois de revelar, ignora clique repetido
  const VOLTAS = 3;

  const $ = (id) => document.getElementById(id);
  const sorteio = SorteioMH.criar({ total: TOTAL });
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  const bolas = [];
  let ocupado = false;
  let sincronizar = false;  // outra aba mudou o sorteio durante a animação

  /* ---------- desenho ---------- */

  function montarGuirlanda() {
    for (let n = 1; n <= TOTAL; n++) {
      const angulo = ((n - 1) / TOTAL) * 2 * Math.PI;
      const raio = n % 2 ? 46 : 39.4;
      const bola = document.createElement('span');
      bola.className = 'bola';
      bola.textContent = n;
      bola.style.left = 50 + raio * Math.sin(angulo) + '%';
      bola.style.top = 50 - raio * Math.cos(angulo) + '%';
      bola.style.setProperty('--giro', angulo + 'rad');
      bolas[n] = bola;
      $('bolas').append(bola);
    }
  }

  function mostrarCentro(texto, classe) {
    const centro = $('centro');
    centro.className = 'centro ' + (classe || '');
    centro.textContent = texto;
  }

  function desenhar() {
    const saidos = sorteio.sorteados();
    const ultimo = saidos[saidos.length - 1];
    for (let n = 1; n <= TOTAL; n++) {
      bolas[n].className = 'bola' + (saidos.includes(n) ? ' saiu' : '') + (n === ultimo ? ' atual' : '');
    }

    $('lista').replaceChildren(...saidos.slice().reverse().map((n) => {
      const item = document.createElement('li');
      const numero = document.createElement('span');
      numero.textContent = n;
      item.append(numero);
      return item;
    }));
    $('lista').classList.toggle('cheia', saidos.length > 50);
    $('lista').scrollTop = 0;
    $('contagem').textContent = saidos.length + ' de ' + TOTAL;
    $('reiniciar').hidden = saidos.length === 0;
    $('sem-salvar').hidden = sorteio.persistente();

    if (ultimo) mostrarCentro(ultimo);
    else mostrarCentro('1 a ' + TOTAL, 'espera');
    desenharBotao();
  }

  function desenharBotao() {
    const acabou = sorteio.restantes() === 0;
    $('sortear').textContent = ocupado ? 'Sorteando' : acabou ? 'Todos os números já saíram' : 'Sortear número';
    $('sortear').setAttribute('aria-disabled', String(ocupado || acabou));
  }

  /* ---------- sorteio ---------- */

  function sortear() {
    if (ocupado || $('confirma').open) return;
    if (sorteio.restantes() === 0) { avisarFim(); return; }

    ocupado = true;
    let numero;
    try {
      numero = sorteio.sortear();   // já fica gravado antes da animação
    } catch (erro) {
      ocupado = false;
      mostrarCentro('Este navegador não consegue sortear', 'fim');
      throw erro;
    }
    if (numero === null) { ocupado = false; desenhar(); avisarFim(); return; }
    desenharBotao();
    girarAte(numero, () => revelar(numero));
  }

  function girarAte(numero, aoChegar) {
    const inicio = performance.now();
    const duracao = calmo.matches ? 600 : DURACAO;
    const passos = calmo.matches ? 0 : VOLTAS * TOTAL + numero - 1;
    let acesa = null;
    let chegou = false;

    document.querySelectorAll('.bola.atual').forEach((b) => b.classList.remove('atual'));
    if (calmo.matches) mostrarCentro('', 'girando');

    function terminar() {
      if (chegou) return;
      chegou = true;
      if (acesa) acesa.classList.remove('luz');
      aoChegar();
    }

    function quadro(agora) {
      if (chegou) return;
      const t = Math.min(Math.max(agora - inicio, 0) / duracao, 1);
      if (passos) {
        const passo = Math.round((1 - Math.pow(1 - t, 3.2)) * passos);
        const n = (passo % TOTAL) + 1;
        if (bolas[n] !== acesa) {
          if (acesa) acesa.classList.remove('luz');
          acesa = bolas[n];
          acesa.classList.add('luz');
          mostrarCentro(n, 'girando');
        }
      }
      if (t < 1) requestAnimationFrame(quadro);
      else terminar();
    }
    setTimeout(terminar, duracao + 400);   // aba em segundo plano ou falha na animação não trava o sorteio
    requestAnimationFrame(quadro);
  }

  function revelar(numero) {
    desenhar();
    mostrarCentro(numero, 'revelado');
    $('aviso').textContent = 'Número sorteado: ' + numero;
    setTimeout(() => {
      ocupado = false;
      if (sincronizar) atualizar();
      else desenharBotao();
    }, DESCANSO);
    if (!calmo.matches) soltarBrilho();
  }

  function avisarFim() {
    mostrarCentro('Todos os números já saíram', 'fim');
    $('aviso').textContent = 'Todos os números já saíram';
  }

  /* ---------- papel picado dourado ---------- */

  function soltarBrilho() {
    const tela = $('brilho');
    const ctx = tela.getContext('2d');
    if (!ctx) return;
    const escala = Math.min(devicePixelRatio || 1, 2);
    const w = tela.clientWidth, h = tela.clientHeight;
    tela.width = w * escala;
    tela.height = h * escala;
    ctx.scale(escala, escala);

    const lado = Math.min(w, h);
    const cores = ['#ecc06c', '#ffe9b8', '#ffffff', '#c78f35'];
    const pecas = Array.from({ length: 130 }, () => {
      const a = Math.random() * 2 * Math.PI;
      const v = lado * (0.35 + Math.random() * 0.75);
      return {
        x: w / 2 + Math.cos(a) * lado * 0.2, y: h / 2 + Math.sin(a) * lado * 0.2,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - lado * 0.25,
        l: lado * (0.006 + Math.random() * 0.008),
        giro: Math.random() * 6, vg: (Math.random() - 0.5) * 12,
        cor: cores[Math.floor(Math.random() * cores.length)],
      };
    });

    const inicio = performance.now();
    let antes = inicio;
    (function quadro(agora) {
      const dt = Math.min(Math.max(agora - antes, 0) / 1000, 0.05);
      const vida = Math.max(agora - inicio, 0) / 2600;
      antes = agora;
      ctx.clearRect(0, 0, w, h);
      if (vida >= 1) return;
      ctx.globalAlpha = Math.min(1, (1 - vida) * 2);
      for (const p of pecas) {
        p.vx *= 1 - 1.6 * dt;
        p.vy = p.vy * (1 - 1.6 * dt) + lado * 0.5 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.giro += p.vg * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        ctx.fillStyle = p.cor;
        ctx.fillRect(-p.l, -p.l / 2, p.l * 2, p.l);
        ctx.restore();
      }
      requestAnimationFrame(quadro);
    })(inicio);
  }

  /* ---------- controles ---------- */

  $('sortear').addEventListener('click', sortear);

  // Espaço ou Enter sorteiam; tecla segurada conta uma vez só
  document.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if ($('confirma').open) return;
    const alvo = e.target.closest && e.target.closest('button');
    if (alvo && alvo !== $('sortear')) return;
    e.preventDefault();
    if (!e.repeat) sortear();
  });
  // o Espaço clica no botão ao soltar a tecla; aqui quem sorteia é o keydown
  $('sortear').addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });

  $('reiniciar').addEventListener('click', () => {
    if (ocupado) return;
    const q = sorteio.sorteados().length;
    $('confirma-texto').textContent = q === 1
      ? 'O número já sorteado será apagado.'
      : 'Os ' + q + ' números já sorteados serão apagados.';
    $('confirma').showModal();
  });
  function fecharConfirma() {
    if ($('confirma').open) $('confirma').close();
    $('sortear').focus();   // o Espaço volta a sortear, em vez de reabrir a janela
  }
  $('cancelar').addEventListener('click', fecharConfirma);
  $('confirma').addEventListener('cancel', (e) => { e.preventDefault(); fecharConfirma(); });
  $('confirma').addEventListener('close', fecharConfirma);
  $('confirmar').addEventListener('click', () => {
    sorteio.reiniciar();
    fecharConfirma();
    $('aviso').textContent = sorteio.persistente() ? 'Sorteio reiniciado' : $('sem-salvar').textContent;
    desenhar();
  });

  if (document.fullscreenEnabled) {
    $('tela-cheia').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
      $('tela-cheia').blur();   // para o Espaço voltar a sortear
    });
    document.addEventListener('fullscreenchange', () => {
      $('tela-cheia').textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia';
    });
  } else {
    $('tela-cheia').hidden = true;
  }

  // outra aba sorteou ou reiniciou
  function atualizar() {
    sincronizar = false;
    if ($('confirma').open) fecharConfirma();   // a contagem do aviso ficou velha
    sorteio.reler();
    desenhar();
  }
  addEventListener('storage', () => {
    if (ocupado) sincronizar = true;
    else atualizar();
  });

  montarGuirlanda();
  desenhar();
})();
