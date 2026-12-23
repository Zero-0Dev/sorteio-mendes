# Sorteio de fim de ano

Página estática que sorteia números de 1 a 80, sem repetir. Funciona sem internet depois de aberta, ou abrindo `index.html` direto do computador.

- `js/sorteio.js`: escolha do número (`crypto.getRandomValues`, sem viés) e gravação no navegador
- `js/tela.js`: guirlanda, animação e controles
- `testes/`: `node --test testes/sorteio.test.js`

A versão anterior está na tag `campanha-agasalho-2026`.
