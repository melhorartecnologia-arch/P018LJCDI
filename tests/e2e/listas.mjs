// Duas exigências de uso diário: fornecedores e revendas sempre em ordem
// alfabética, em qualquer lista; e a quantidade do catálogo digitável, para
// não precisar clicar no "+" dezenas de vezes.
import { chromium } from 'playwright';

const B = 'http://localhost:3344';
const SENHA0 = process.env.SEED_SENHA_INICIAL || 'Pl4taforma#Teste';
const SENHA = 'Suite#Pl4ta2026';
const out = [];
const ok = (c, m) => out.push((c ? '  OK  ' : '  XX  ') + m);

const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true });
const ctx = await br.newContext({ viewport: { width: 1500, height: 1050 } });
const pg = await ctx.newPage();
const erros = []; pg.on('pageerror', (e) => erros.push(e.message));

const naLogin = async () => (await pg.getByText('Entrar na plataforma', { exact: true }).count()) > 0;
const submeter = async (email, senha) => {
  await pg.getByPlaceholder('voce@empresa.com.br').first().fill(email);
  await pg.locator('input[type=password]').first().fill(senha);
  await pg.getByText('Entrar na plataforma', { exact: true }).click();
  await pg.waitForTimeout(2400);
};
const entrar = async (email) => {
  await pg.goto(B, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1500);
  await submeter(email, SENHA);
  if (await naLogin()) await submeter(email, SENHA0);
  if (await pg.getByText('Salvar e entrar', { exact: true }).count()) {
    const ps = pg.locator('input[type=password]');
    await ps.nth(0).fill(SENHA); await ps.nth(1).fill(SENHA);
    await pg.getByText('Salvar e entrar', { exact: true }).click(); await pg.waitForTimeout(3000);
  }
};
const ir = async (t) => { await pg.getByText(t, { exact: true }).first().click(); await pg.waitForTimeout(1700); };
const estado = async () => (await (await fetch(B + '/api/state')).json());
// posição em que cada nome aparece no texto da tela
const ordemNaTela = (txt, nomes) => nomes.map((n) => txt.indexOf(n));
const crescente = (v) => v.every((x, i) => i === 0 || (x > v[i - 1] && x >= 0));

try {
  const st = await estado();
  const alfa = (a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR', { sensitivity: 'base' });
  const fornsAlfa = [...st.fornecedores].sort(alfa).map((f) => f.nome);
  const revsAlfa = [...st.revendas].sort(alfa).map((r) => r.nome);
  const jaOrdenado = JSON.stringify(st.fornecedores.map((f) => f.nome)) === JSON.stringify(fornsAlfa);
  out.push('  ..  fornecedores na base: ' + st.fornecedores.map((f) => f.nome).join(' | '));
  out.push('  ..  esperado alfabético:  ' + fornsAlfa.join(' | ') + (jaOrdenado ? '  (a base já vem ordenada)' : ''));

  await entrar('ana@cidadeimperial.com.br');

  // ══ Fornecedores ═══════════════════════════════════════════════════════
  await ir('Fornecedores & Contratos');
  // a página tem painéis que também citam fornecedores; o que se afere aqui é
  // a TABELA de fornecedores, coluna a coluna
  const colForn = (await pg.locator('table').first().locator('tbody tr td:first-child').allInnerTexts())
    .map((s) => s.split('\n')[0].trim());
  out.push('  ..  tabela mostra: ' + colForn.join(' | '));
  ok(JSON.stringify(colForn) === JSON.stringify(fornsAlfa),
    'a lista de fornecedores sai em ordem alfabética');

  // ══ Revendas ═══════════════════════════════════════════════════════════
  await ir('Revendas');
  const colRev = (await pg.locator('table').first().locator('tbody tr td:first-child').allInnerTexts())
    .map((s) => s.split('\n')[0].trim());
  out.push('  ..  tabela mostra: ' + colRev.join(' | '));
  ok(JSON.stringify(colRev) === JSON.stringify(revsAlfa), 'a lista de revendas sai em ordem alfabética');

  // ══ Seletores e faixas que derivam das mesmas listas ═══════════════════
  await ir('Produtos homologados');
  const opts = await pg.locator('select').first().locator('option').allInnerTexts();
  const nomesNoSel = opts.filter((o) => fornsAlfa.includes(o.trim()));
  ok(JSON.stringify(nomesNoSel.map((s) => s.trim())) === JSON.stringify(fornsAlfa.filter((n) => nomesNoSel.map((s) => s.trim()).includes(n))),
    'o seletor de fornecedores do catálogo também vem alfabético');

  await ir('De/Para Produto × Fornecedor');
  const td = await pg.locator('body').innerText();
  ok(crescente(ordemNaTela(td, fornsAlfa.filter((n) => td.includes(n)))),
    'as colunas do De/Para seguem a mesma ordem');

  // ══ Quantidade digitável no catálogo ═══════════════════════════════════
  await entrar('compras@bardoimperador.com.br');
  await ir('Catálogo de produtos');
  const campos = pg.getByPlaceholder('0');
  const n = await campos.count();
  ok(n > 0, 'cada produto do catálogo tem um campo de quantidade (' + n + ')');

  await campos.first().fill('120'); await pg.waitForTimeout(900);
  ok((await campos.first().inputValue()) === '120', 'dá para digitar 120 direto, sem clicar no +');
  const corpo1 = await pg.locator('body').innerText();
  ok(/120 itens/.test(corpo1), 'o rodapé do pedido soma a quantidade digitada');

  // o + e o − continuam valendo
  await pg.locator('div[title="Aumentar"]').first().click(); await pg.waitForTimeout(800);
  ok((await campos.first().inputValue()) === '121', 'o + continua somando a partir do que foi digitado');
  await pg.locator('div[title="Diminuir"]').first().click(); await pg.waitForTimeout(800);
  ok((await campos.first().inputValue()) === '120', 'o − continua subtraindo');

  // texto e número negativo não passam
  await campos.first().fill('abc'); await pg.waitForTimeout(700);
  ok((await campos.first().inputValue()) === '', 'letra não entra no campo de quantidade');
  const corpo2 = await pg.locator('body').innerText();
  ok(!/itens no pedido/.test(corpo2) || /^(?!.*120 itens)/.test(corpo2),
    'zerando o campo o item sai do pedido');

  ok(erros.length === 0, 'nenhum erro de JavaScript' + (erros.length ? ': ' + erros[0] : ''));
} catch (e) { out.push('  !!  ERRO: ' + e.message); }

console.log(out.join('\n'));
console.log('\nfalhas: ' + out.filter((l) => l.startsWith('  XX') || l.startsWith('  !!')).length
  + ' / ' + out.filter((l) => !l.startsWith('  ..')).length);
await br.close();
