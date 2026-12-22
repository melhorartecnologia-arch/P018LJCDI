// Royalty: o percentual segue a VIGÊNCIA do contrato, a alteração reprocessa
// tudo o que foi faturado dentro dela, e o royalty negociado numa venda
// prevalece sobre o contrato (e não é reprocessado).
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

const CONTAS = { 'Loja (Ana Ribeiro)': 'ana@cidadeimperial.com.br' };
const naLogin = async () => (await pg.getByText('Entrar na plataforma', { exact: true }).count()) > 0;
const submeter = async (email, senha) => {
  await pg.getByPlaceholder('voce@empresa.com.br').first().fill(email);
  await pg.locator('input[type=password]').first().fill(senha);
  await pg.getByText('Entrar na plataforma', { exact: true }).click();
  await pg.waitForTimeout(2400);
};
const entrar = async (rot) => {
  const email = CONTAS[rot] || rot;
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
const corpo = async () => await pg.locator('body').innerText();
const estado = async () => (await (await fetch(B + '/api/state')).json());
const fat = async (id) => (await estado()).faturamentos.find((f) => f.id === id);

try {
  const st0 = await estado();
  const CTR = st0.contratos.find((c) => c.fornecedorId === 1 && c.vigente);
  const NF = st0.faturamentos.find((f) => f.fornecedorId === 1 && !f.porLoja);
  const FORA = st0.faturamentos.find((f) => f.fornecedorId !== 1);
  out.push(`  ..  ${CTR.numero} ${CTR.inicio}–${CTR.fim} a ${CTR.royalty}% · ${NF.id} de ${NF.data} · R$ ${NF.valor}`);

  // ══ 1 · O percentual nasce do contrato que vale na DATA ════════════════
  ok(NF.royaltyPct === CTR.royalty, 'o faturamento carrega o percentual do contrato da data');

  // ══ 2 · Alterar o percentual reprocessa a vigência inteira ═════════════
  await entrar('Loja (Ana Ribeiro)');
  await ir('Fornecedores & Contratos');
  const linhaCtr = pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first();
  await linhaCtr.getByText('Ajustar royalty…', { exact: true }).click(); await pg.waitForTimeout(1600);
  const mR = pg.locator('div[style*="width: 400px"]').first();
  const NOVO = CTR.royalty + 2;
  await mR.locator('input').first().fill(String(NOVO)); await pg.waitForTimeout(300);
  await pg.getByText('Salvar alteração', { exact: true }).click(); await pg.waitForTimeout(3000);

  const t2 = await corpo();
  ok(/recalculado/i.test(t2), 'a plataforma avisa quantos faturamentos foram recalculados');
  const nf2 = await fat(NF.id);
  ok(nf2.royaltyPct === NOVO, `o faturamento da vigência passou a ${NOVO}% (veio ${nf2.royaltyPct})`);
  ok(Math.abs(nf2.royaltyValor - Math.round(NF.valor * NOVO) / 100) < 0.005,
    'o valor do royalty foi recalculado sobre o faturado');
  ok((nf2.royaltyHist || []).length === 1 && nf2.royaltyHist[0].de === CTR.royalty,
    'o faturamento guarda de quanto para quanto mudou, e por quê');

  const st2 = await estado();
  ok((st2.auditoria || []).some((a) => /Reprocessamento de royalty/i.test(a.acao || '')),
    'o reprocessamento fica registrado na auditoria');
  const foraDep = st2.faturamentos.find((f) => f.id === FORA.id);
  ok(foraDep.royaltyPct === FORA.royaltyPct,
    'faturamento de outro fornecedor não foi tocado');

  // ══ 3 · Royalty negociado por venda prevalece sobre o contrato ═════════
  await ir('Pedidos');
  await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click();
  await pg.waitForTimeout(1800);
  const t3 = await corpo();
  ok(/Royalty desta venda/i.test(t3), 'o pedido mostra o royalty que vale para aquela venda');
  ok(new RegExp('contrato ' + CTR.numero, 'i').test(t3), 'e diz que, por ora, ele vem do contrato');

  await pg.getByText('Negociar royalty desta venda…', { exact: true }).click(); await pg.waitForTimeout(1700);
  const mN = pg.locator('div[style*="width: 460px"]').first();
  await mN.locator('input').first().fill('1,5'); await pg.waitForTimeout(250);
  await pg.getByText('Salvar royalty da venda', { exact: true }).click(); await pg.waitForTimeout(1500);
  ok(/justificada|Descreva a negocia/i.test(await mN.innerText()),
    'a negociação exige justificativa — ela derruba o contrato');
  await mN.locator('textarea').first().fill('Campanha de volume acordada para este pedido.');
  await pg.waitForTimeout(250);
  await pg.getByText('Salvar royalty da venda', { exact: true }).click(); await pg.waitForTimeout(3000);

  const nf3 = await fat(NF.id);
  ok(nf3.royaltyPct === 1.5, `o faturamento da venda passou a 1,5% (veio ${nf3.royaltyPct})`);
  ok(nf3.royaltyOrigem === 'negociado', 'e fica marcado como negociado, não como contrato');
  ok(Math.abs(nf3.royaltyValor - Math.round(NF.valor * 1.5) / 100) < 0.005, 'o valor seguiu o percentual negociado');
  const st3 = await estado();
  ok((st3.pedidos.find((p) => p.id === nf2.pedidoId).trilha || [])
    .some((x) => /Royalty negociado/i.test(x.acao || '')), 'a trilha do pedido registra a negociação');

  // ══ 4 · Mudar o contrato de novo NÃO mexe no que foi negociado ═════════
  await ir('Fornecedores & Contratos');
  await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
    .getByText('Ajustar royalty…', { exact: true }).click();
  await pg.waitForTimeout(1600);
  const mR2 = pg.locator('div[style*="width: 400px"]').first();
  await mR2.locator('input').first().fill(String(NOVO + 1)); await pg.waitForTimeout(300);
  await pg.getByText('Salvar alteração', { exact: true }).click(); await pg.waitForTimeout(3000);
  const nf4 = await fat(NF.id);
  ok(nf4.royaltyPct === 1.5, 'a venda negociada continua em 1,5% — o contrato não a alcança');

  // ══ 5 · Remover a negociação devolve a venda ao contrato ═══════════════
  await ir('Pedidos');
  await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click();
  await pg.waitForTimeout(1800);
  await pg.getByText('Alterar ou remover a negociação…', { exact: true }).click(); await pg.waitForTimeout(1700);
  const mN2 = pg.locator('div[style*="width: 460px"]').first();
  await mN2.locator('input').first().fill(''); await pg.waitForTimeout(250);
  await pg.getByText('Salvar royalty da venda', { exact: true }).click(); await pg.waitForTimeout(3000);
  const nf5 = await fat(NF.id);
  ok(nf5.royaltyPct === NOVO + 1, `removida a negociação, a venda volta ao contrato (${nf5.royaltyPct}%)`);
  ok(nf5.royaltyOrigem === 'contrato', 'e volta a ser marcada como contrato');

  ok(erros.length === 0, 'nenhum erro de JavaScript' + (erros.length ? ': ' + erros[0] : ''));
} catch (e) { out.push('  !!  ERRO: ' + e.message); }

console.log(out.join('\n'));
console.log('\nfalhas: ' + out.filter((l) => l.startsWith('  XX') || l.startsWith('  !!')).length
  + ' / ' + out.filter((l) => !l.startsWith('  ..')).length);
await br.close();
