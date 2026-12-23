(function (ambiente) {
  'use strict';

  const faixaUint32 = 2 ** 32;

  function criar({
    total = 80,
    chave = 'mh-sorteio-fim-de-ano-2026',
    armazenamento,
    cripto = ambiente.crypto,
  } = {}) {
    if (!Number.isInteger(total) || total < 1 || total > faixaUint32) {
      throw new RangeError('O total deve ser um inteiro entre 1 e 2^32.');
    }

    let historico = [];
    let acessoFuncionou = false;
    let gravacaoPendente = false;
    let limpezaPendente = false;
    const amostra = new Uint32Array(1);

    function obterArmazenamento() {
      return armazenamento === undefined ? ambiente.localStorage : armazenamento;
    }

    function lerValidos(texto) {
      let dados;
      try {
        dados = JSON.parse(texto);
      } catch {
        return [];
      }
      if (!Array.isArray(dados)) return [];

      return [...new Set(dados.filter(numero =>
        Number.isInteger(numero) && numero >= 1 && numero <= total))];
    }

    function reler() {
      let destino;
      let texto;
      try {
        destino = obterArmazenamento();
        texto = destino?.getItem(chave);
      } catch {
        acessoFuncionou = false;
        return null;
      }
      acessoFuncionou = Boolean(destino);
      if (!destino) return null;

      if (!limpezaPendente) {
        const gravados = lerValidos(texto);
        // Preserve os sorteios que ainda só existem nesta página.
        historico = gravacaoPendente ? [...new Set([...historico, ...gravados])] : gravados;
      }
      return destino;
    }

    function gravar(destino) {
      if (!destino) return;

      try {
        destino.setItem(chave, JSON.stringify(historico));
        acessoFuncionou = true;
        gravacaoPendente = false;
        limpezaPendente = false;
      } catch {
        acessoFuncionou = false;
      }
    }

    function sortear() {
      const destino = reler();
      const quantidade = total - historico.length;
      if (quantidade === 0) {
        if (gravacaoPendente) gravar(destino);
        return null;
      }
      if (typeof cripto?.getRandomValues !== 'function') {
        throw new Error('O sorteio precisa de crypto.getRandomValues.');
      }

      // Aceite apenas uma faixa que seja múltipla da quantidade restante.
      const limite = faixaUint32 - faixaUint32 % quantidade;
      do {
        cripto.getRandomValues(amostra);
      } while (amostra[0] >= limite);

      let numero = (amostra[0] % quantidade) + 1;
      for (const ocupado of historico.slice().sort((a, b) => a - b)) {
        if (ocupado > numero) break;
        numero++;
      }

      historico.push(numero);
      gravacaoPendente = true;
      gravar(destino);
      return numero;
    }

    function reiniciar() {
      historico = [];
      gravacaoPendente = false;
      try {
        obterArmazenamento().removeItem(chave);
        acessoFuncionou = true;
        limpezaPendente = false;
      } catch {
        acessoFuncionou = false;
        limpezaPendente = true;
      }
    }

    reler();
    return {
      sortear,
      sorteados: () => historico.slice(),
      restantes: () => total - historico.length,
      reiniciar,
      reler: () => { reler(); },
      persistente: () => acessoFuncionou,
    };
  }

  const api = { criar };
  if (typeof window !== 'undefined') window.SorteioMH = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
