// Reinicialização de dados: o administrador apaga fatos, dimensões cadastrais
// e tudo de uma vez, e o ambiente zerado continua zerado.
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

const CONTAS = {
  'Administrador Técnico': 'admin@cidadeimperial.com.br',
  'Loja (Ana Ribeiro)': 'ana@cidadeimperial.com.br',
};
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
const marcar = async (rot) => {
  await pg.locator('div').filter({ hasText: new RegExp('^' + rot + '$') }).first().click();
  await pg.waitForTimeout(600);
};

try {
  const st0 = await estado();
  out.push('  ..  base inicial: ' + st0.pedidos.length + ' pedidos · ' + st0.produtos.length
    + ' produtos · ' + st0.fornecedores.length + ' fornecedores · ' + st0.usuarios.length + ' usuários');

  // ══ 0 · A tela de login traz só o formulário ═══════════════════════════
  await pg.goto(B, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1500);
  const login = await corpo();
  ok(!/demonstra/i.test(login), 'a tela de login não lista acessos rápidos');
  ok(!/@cidadeimperial\.com\.br|@serraverde|@bardoimperador/.test(login),
    'nenhum usuário aparece na tela de login');
  ok(/E-mail/.test(login) && /Senha/.test(login) && /Entrar na plataforma/.test(login),
    'resta o formulário padrão: e-mail, senha e entrar');

  // ══ 0b · A base COM dados continua carregando em todas as telas ════════
  // (a hidratação passou a aceitar coleção vazia do servidor; isto garante que
  // o caminho normal, com dados, não regrediu)
  const TELAS_LOJA = ['Painel geral', 'Pedidos', 'Cotações', 'Faturamento', 'Inventário de estoque',
    'Fornecedores & Contratos', 'Produtos homologados', 'Categorias de produtos',
    'De/Para Produto × Fornecedor', 'Revendas', 'Royalties & Fechamento', 'Relatórios',
    'Segurança & Auditoria'];
  await entrar('Loja (Ana Ribeiro)');
  let quebrouCheia = null;
  for (const tela of TELAS_LOJA) {
    const antes = erros.length;
    try { await ir(tela); } catch (e) { quebrouCheia = tela + ' (não abriu)'; break; }
    if (erros.length > antes) { quebrouCheia = tela + ' → ' + erros[erros.length - 1]; break; }
  }
  ok(!quebrouCheia, 'com a base povoada, todas as telas da Loja abrem'
    + (quebrouCheia ? ' — quebrou em ' + quebrouCheia : ''));
  const stCheia = await estado();
  ok(stCheia.produtos.length === st0.produtos.length && stCheia.pedidos.length === st0.pedidos.length,
    'navegar não alterou a base');

  // ══ 1 · Só o administrador enxerga a tela ══════════════════════════════
  ok(!(await corpo()).includes('Reinicialização de dados'),
    'o perfil Loja não vê a reinicialização de dados no menu');

  await entrar('Administrador Técnico');
  ok((await corpo()).includes('Reinicialização de dados'),
    'o Administrador Técnico vê a reinicialização de dados no menu');
  await ir('Reinicialização de dados');
  const tela = await corpo();
  ok(/Não há como desfazer/i.test(tela), 'a tela avisa que o apagamento é definitivo');
  ok(/Movimento \(fatos\)/i.test(tela), 'há o grupo de movimento (fatos)');
  ok(/Cadastros \(dimensões\)/i.test(tela), 'há o grupo de cadastros (dimensões)');
  ok(/Configurações/i.test(tela), 'há o grupo de configurações');
  ok(/Zerar tudo/i.test(tela), 'há o atalho de lote para zerar tudo');
  ok(tela.includes(st0.pedidos.length + ' registro'), 'a tela mostra quantos registros cada conjunto tem');
  ok(/sua conta de administrador é sempre preservada/i.test(tela),
    'a tela diz que a conta de quem apaga é preservada');

  // ══ 2 · Sem a palavra de confirmação, nada é apagado ═══════════════════
  await pg.getByText('⟲ Zerar tudo — ambiente novo', { exact: true }).click(); await pg.waitForTimeout(900);
  ok(/serão apagados em definitivo/i.test(await corpo()), 'o resumo diz quantos registros sairão');
  await pg.getByText('Apagar definitivamente', { exact: true }).click(); await pg.waitForTimeout(1800);
  ok(/Digite ZERAR/i.test(await corpo()), 'sem a palavra de confirmação o apagamento é recusado');
  const stA = await estado();
  ok(stA.pedidos.length === st0.pedidos.length, 'nada foi apagado na tentativa sem confirmação');

  // ══ 3 · Apagar só um conjunto de fatos ═════════════════════════════════
  await pg.getByText('Limpar seleção', { exact: true }).click(); await pg.waitForTimeout(700);
  await marcar('Inventários de estoque');
  await pg.getByPlaceholder('Digite ZERAR').fill('ZERAR'); await pg.waitForTimeout(300);
  await pg.getByText('Apagar definitivamente', { exact: true }).click(); await pg.waitForTimeout(3200);
  const stB = await estado();
  ok(stB.inventarios.length === 0, 'os inventários foram apagados');
  ok(stB.pedidos.length === st0.pedidos.length, 'os pedidos continuam intactos — o recorte foi respeitado');
  ok(stB.produtos.length === st0.produtos.length, 'os cadastros continuam intactos');
  ok((stB.auditoria || []).some((a) => /Reinicialização de dados/i.test(a.acao || '')),
    'o apagamento fica registrado na trilha de auditoria');
  ok(/registro\(s\) apagado\(s\) em definitivo/i.test(await corpo()),
    'a tela confirma quantos registros saíram');

  // ══ 4 · Marcar um cadastro arrasta o movimento que depende dele ════════
  await pg.getByText('Limpar seleção', { exact: true }).click(); await pg.waitForTimeout(700);
  await marcar('Fornecedores');
  const t4 = await corpo();
  ok(/marca junto: pedidos/i.test(t4),
    'a tela explica que apagar fornecedores arrasta pedidos, cotações e faturamentos');
  const resumo = (t4.match(/(\d+) conjunto\(s\)/) || [])[1];
  ok(Number(resumo) >= 5, 'a seleção fecha sobre as dependências (' + resumo + ' conjuntos)');

  // ══ 5 · Zerar tudo ═════════════════════════════════════════════════════
  await pg.getByText('⟲ Zerar tudo — ambiente novo', { exact: true }).click(); await pg.waitForTimeout(900);
  await pg.getByPlaceholder('Digite ZERAR').fill('zerar'); await pg.waitForTimeout(300);
  await pg.getByText('Apagar definitivamente', { exact: true }).click(); await pg.waitForTimeout(4000);

  const stC = await estado();
  const vazio = (k) => (stC[k] || []).length === 0;
  ['pedidos', 'cotacoes', 'faturamentos', 'inventarios', 'produtos', 'categorias',
   'fornecedores', 'contratos', 'revendas'].forEach((k) =>
    ok(vazio(k), 'ficou sem ' + k + ' (' + (stC[k] || []).length + ')'));
  ok(Object.keys(stC.pagamentos || {}).length === 0, 'ficou sem pagamentos de royalties');
  ok(stC.usuarios.length === 1 && stC.usuarios[0].papel === 'admin',
    'resta apenas o administrador que executou (' + stC.usuarios.length + ')');
  ok(stC.seq.ped === 1 && stC.seq.cot === 1 && stC.seq.nf === 1,
    'a numeração foi reiniciada (PED ' + stC.seq.ped + ' · COT ' + stC.seq.cot + ' · NF ' + stC.seq.nf + ')');
  ok((stC.auditoria || []).length === 1,
    'a trilha recomeça com uma única entrada (' + (stC.auditoria || []).length + ')');
  ok(/Reinicialização de dados/i.test(((stC.auditoria || [])[0] || {}).acao || ''),
    'essa entrada é o próprio apagamento, com autor e data');
  ok(!!(stC.configEmail && stC.configEmail.host !== undefined),
    'a configuração de e-mail foi preservada — "zerar tudo" não derruba o SMTP');

  // ══ 6 · O ambiente zerado continua zerado depois de recarregar ═════════
  await pg.goto(B, { waitUntil: 'networkidle' }); await pg.waitForTimeout(2200);
  await submeter('admin@cidadeimperial.com.br', SENHA);
  await pg.waitForTimeout(1200);
  const t6 = await corpo();
  ok(!(await naLogin()), 'o administrador continua entrando no ambiente zerado');
  await pg.waitForTimeout(2500);
  const stD = await estado();
  ok((stD.produtos || []).length === 0 && (stD.fornecedores || []).length === 0,
    'depois de recarregar, o cliente não repõe os dados de demonstração');
  ok((stD.pedidos || []).length === 0, 'e nem os pedidos voltam');

  // ══ 7 · O ambiente zerado é utilizável: dá para recomeçar ══════════════
  const TELAS = ['Painel geral', 'Pedidos', 'Cotações', 'Faturamento', 'Inventário de estoque',
    'Fornecedores & Contratos', 'Produtos homologados', 'Categorias de produtos',
    'De/Para Produto × Fornecedor', 'Revendas', 'Royalties & Fechamento', 'Relatórios',
    'Segurança & Auditoria', 'Usuários e permissões'];
  let quebrou = null;
  for (const tela of TELAS) {
    const antes = erros.length;
    try { await ir(tela); } catch (e) { quebrou = tela + ' (não abriu)'; break; }
    if (erros.length > antes) { quebrou = tela + ' → ' + erros[erros.length - 1]; break; }
  }
  ok(!quebrou, 'todas as telas da Loja abrem com a base vazia' + (quebrou ? ' — quebrou em ' + quebrou : ''));

  // e o primeiro cadastro do ambiente novo funciona
  await ir('Fornecedores & Contratos');
  await pg.getByText('+ Novo fornecedor', { exact: true }).click(); await pg.waitForTimeout(1500);
  const mF = pg.locator('div[style*="width: 440px"]').first();
  await mF.getByPlaceholder('Ex.: Distribuidora Nova Serra').fill('Fornecedor Inaugural Ltda');
  await mF.getByPlaceholder('00.000.000/0000-00').fill('99.888.777/0001-66');
  await mF.getByPlaceholder('Petrópolis/RJ').fill('Petrópolis/RJ');
  const mails = mF.locator('input');
  await mails.nth(3).fill('contato@inaugural.com.br');
  await pg.waitForTimeout(300);
  await mF.getByText('Salvar fornecedor', { exact: true }).click(); await pg.waitForTimeout(2800);
  const stE = await estado();
  ok((stE.fornecedores || []).length === 1 && stE.fornecedores[0].nome === 'Fornecedor Inaugural Ltda',
    'o primeiro cadastro do ambiente novo é gravado');
  ok(stE.fornecedores[0].id === 1, 'e nasce com o id 1 — a numeração recomeçou de verdade');

  ok(erros.length === 0, 'nenhum erro de JavaScript' + (erros.length ? ': ' + erros[0] : ''));
} catch (e) { out.push('  !!  ERRO: ' + e.message); }

console.log(out.join('\n'));
console.log('\nfalhas: ' + out.filter((l) => l.startsWith('  XX') || l.startsWith('  !!')).length
  + ' / ' + out.filter((l) => !l.startsWith('  ..')).length);
await br.close();
