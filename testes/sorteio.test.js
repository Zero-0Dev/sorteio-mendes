'use strict';

const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');
const { criar } = require('../js/sorteio.js');

const chave = 'mh-sorteio-fim-de-ano-2026';
const criptoZero = { getRandomValues: amostra => { amostra[0] = 0; } };

function armazenamentoEmMemoria() {
  const dados = new Map();
  return {
    getItem: chave => dados.get(chave) ?? null,
    setItem: (chave, valor) => dados.set(chave, valor),
    removeItem: chave => dados.delete(chave),
  };
}

function quiQuadrado(contagens, repeticoes) {
  const esperado = repeticoes / contagens.length;
  return contagens.reduce((soma, observado) => soma + (observado - esperado) ** 2 / esperado, 0);
}

test('sorteia cada número de 1 a 80 uma vez e devolve null no 81º', () => {
  const sorteio = criar({ armazenamento: null, cripto: webcrypto });
  const numeros = Array.from({ length: 80 }, () => sorteio.sortear());
  assert.deepEqual(numeros.slice().sort((a, b) => a - b), Array.from({ length: 80 }, (_, i) => i + 1));
  assert.equal(sorteio.sortear(), null);
  assert.equal(sorteio.restantes(), 0);
  assert.deepEqual(sorteio.sorteados(), numeros);
  sorteio.sorteados().pop();
  assert.deepEqual(sorteio.sorteados(), numeros);
  assert.equal(sorteio.persistente(), false);
});

test('grava imediatamente e recupera o histórico em outra instância', () => {
  const armazenamento = armazenamentoEmMemoria();
  const opcoes = { armazenamento, cripto: criptoZero };
  const primeiro = criar(opcoes);
  assert.equal(primeiro.sortear(), 1);
  assert.equal(armazenamento.getItem(chave), '[1]');
  assert.equal(primeiro.persistente(), true);

  const segundo = criar(opcoes);
  assert.deepEqual(segundo.sorteados(), [1]);
  assert.equal(segundo.restantes(), 79);
});

test('relê o armazenamento entre sorteios intercalados de duas instâncias', () => {
  const armazenamento = armazenamentoEmMemoria();
  const opcoes = { armazenamento, cripto: criptoZero, total: 4 };
  const a = criar(opcoes);
  const b = criar(opcoes);
  assert.deepEqual([a.sortear(), b.sortear(), a.sortear(), b.sortear()], [1, 2, 3, 4]);
  assert.equal(a.sortear(), null);
  assert.deepEqual(a.sorteados(), [1, 2, 3, 4]);
});

test('recupera apenas inteiros válidos e únicos, na ordem original', () => {
  const armazenamento = armazenamentoEmMemoria();
  const opcoes = { armazenamento, cripto: criptoZero };
  for (const texto of ['[', '{"numero":1}', 'null']) {
    armazenamento.setItem(chave, texto);
    const sorteio = criar(opcoes);
    assert.deepEqual(sorteio.sorteados(), []);
    assert.equal(sorteio.persistente(), true);
  }

  const sorteio = criar(opcoes);
  armazenamento.setItem(chave, '[80,0,-1,81,1.5,"7",4,80,null,2,4,1]');
  assert.equal(sorteio.sortear(), 3);
  assert.deepEqual(sorteio.sorteados(), [80, 4, 2, 1, 3]);
  assert.equal(armazenamento.getItem(chave), '[80,4,2,1,3]');
});

test('continua em memória quando o acesso ao armazenamento lança erro', () => {
  function falhar() { throw new Error('Armazenamento bloqueado'); }
  const armazenamento = { getItem: falhar, setItem: falhar, removeItem: falhar };
  const sorteio = criar({ armazenamento, cripto: criptoZero });
  assert.equal(sorteio.persistente(), false);
  assert.deepEqual([sorteio.sortear(), sorteio.sortear()], [1, 2]);
  sorteio.reiniciar();
  assert.deepEqual(sorteio.sorteados(), []);
  assert.equal(sorteio.persistente(), false);
  assert.equal(sorteio.sortear(), 1);
});

test('expõe o script clássico e tolera erro no getter de window.localStorage', () => {
  const navegador = { crypto: criptoZero };
  navegador.window = navegador;
  Object.defineProperty(navegador, 'localStorage', {
    get() { throw new Error('Armazenamento indisponível para esta origem'); },
  });
  const caminho = resolve(__dirname, '../js/sorteio.js');
  runInNewContext(readFileSync(caminho, 'utf8'), navegador, { filename: caminho });

  const sorteio = navegador.SorteioMH.criar();
  assert.deepEqual([sorteio.sortear(), sorteio.sortear()], [1, 2]);
  assert.equal(sorteio.persistente(), false);
});

test('preserva os sorteios locais se uma gravação falhar e a leitura devolver a lista antiga', () => {
  const armazenamento = armazenamentoEmMemoria();
  const gravar = armazenamento.setItem;
  let cheio = false;
  armazenamento.setItem = (chave, valor) => {
    if (cheio) throw new Error('Armazenamento cheio');
    gravar(chave, valor);
  };

  const sorteio = criar({ armazenamento, cripto: criptoZero, total: 4 });
  assert.equal(sorteio.sortear(), 1);
  cheio = true;
  assert.equal(sorteio.sortear(), 2);
  assert.equal(sorteio.persistente(), false);
  assert.equal(sorteio.sortear(), 3);
  assert.equal(sorteio.sortear(), 4);
  assert.equal(armazenamento.getItem(chave), '[1]');
  assert.deepEqual(sorteio.sorteados(), [1, 2, 3, 4]);

  cheio = false;
  assert.equal(sorteio.sortear(), null);
  assert.equal(sorteio.persistente(), true);
  assert.equal(armazenamento.getItem(chave), '[1,2,3,4]');
});

test('reinicia a memória e remove apenas a chave do sorteio', () => {
  const armazenamento = armazenamentoEmMemoria();
  armazenamento.setItem('outro-sorteio', '[5]');
  const sorteio = criar({ armazenamento, cripto: criptoZero });
  sorteio.sortear();
  sorteio.reiniciar();
  assert.deepEqual(sorteio.sorteados(), []);
  assert.equal(sorteio.restantes(), 80);
  assert.equal(sorteio.persistente(), true);
  assert.equal(armazenamento.getItem(chave), null);
  assert.equal(armazenamento.getItem('outro-sorteio'), '[5]');
  assert.equal(sorteio.sortear(), 1);
});

test('não restaura a lista antiga se a remoção falhar ao reiniciar', () => {
  const armazenamento = armazenamentoEmMemoria();
  armazenamento.removeItem = () => { throw new Error('Remoção bloqueada'); };
  armazenamento.setItem(chave, '[2,3]');
  const sorteio = criar({ armazenamento, cripto: criptoZero });
  sorteio.reiniciar();
  assert.equal(sorteio.persistente(), false);
  assert.deepEqual(sorteio.sorteados(), []);
  assert.equal(sorteio.sortear(), 1);
  assert.equal(sorteio.persistente(), true);
  assert.equal(armazenamento.getItem(chave), '[1]');
});

test('rejeita o valor no limite e aceita o imediatamente anterior', () => {
  const amostras = [0xFFFFFFFF, 0xFFFFFFFE];
  let chamadas = 0;
  const cripto = {
    getRandomValues(amostra) {
      assert.ok(chamadas < amostras.length, 'Amostra válida foi rejeitada');
      amostra[0] = amostras[chamadas++];
    },
  };
  const sorteio = criar({ total: 3, armazenamento: null, cripto });
  assert.equal(sorteio.sortear(), 3);
  assert.equal(chamadas, 2);
});

test('exige crypto.getRandomValues e mantém o histórico se faltar cripto', () => {
  const sorteio = criar({ armazenamento: null, cripto: null });
  assert.throws(() => sorteio.sortear(), /crypto\.getRandomValues/);
  assert.deepEqual(sorteio.sorteados(), []);
});

test('o primeiro número tem distribuição uniforme', t => {
  const repeticoes = 16_000;
  const contagens = Array(80).fill(0);
  for (let i = 0; i < repeticoes; i++) {
    const sorteio = criar({ armazenamento: null, cripto: webcrypto });
    contagens[sorteio.sortear() - 1]++;
  }
  const valor = quiQuadrado(contagens, repeticoes);
  t.diagnostic(`χ² do primeiro número = ${valor.toFixed(3)}`);
  assert.ok(valor < 150, `χ² ${valor} acima do limite para 79 graus de liberdade`);
});

test('cada posição de sorteios completos tem distribuição uniforme', t => {
  const repeticoes = 4_000;
  const porPosicao = Array.from({ length: 80 }, () => Array(80).fill(0));
  for (let i = 0; i < repeticoes; i++) {
    const sorteio = criar({ armazenamento: null, cripto: webcrypto });
    for (const contagens of porPosicao) {
      contagens[sorteio.sortear() - 1]++;
    }
  }
  const valores = porPosicao.map(contagens => quiQuadrado(contagens, repeticoes));
  const maximo = Math.max(...valores);
  t.diagnostic(`χ² máximo entre as posições = ${maximo.toFixed(3)} na posição ${valores.indexOf(maximo) + 1}`);
  assert.ok(maximo < 155, `χ² ${maximo} acima do limite por posição para 79 graus de liberdade`);
});
