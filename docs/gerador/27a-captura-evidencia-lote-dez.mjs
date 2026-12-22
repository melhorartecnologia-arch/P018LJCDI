// Evidências do lote de 22/12/2026: perda de registros entre usuários, royalty
// por vigência, royalty negociado por venda, logo BRAVVA, quantidade digitável
// no catálogo e ordem alfabética.
// Requer a aplicação no ar em http://localhost:3344, base limpa e
// SEED_SENHA_INICIAL definida ao subir o servidor.
import { chromium } from 'playwright'
import { criarLogin, SENHA, SENHA_INICIAL } from './_login.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(here, '../evidencias/lote-22-12')
mkdirSync(OUT, { recursive: true })
const B = 'http://localhost:3344'
const log = []
const D = {}

const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true })
const ctx = await br.newContext({ viewport: { width: 1460, height: 1040 }, deviceScaleFactor: 1.5 })
const pg = await ctx.newPage()
const { entrar } = criarLogin(pg, B)

const shot = async (n) => { await pg.screenshot({ path: join(OUT, n + '.png') }); log.push(n) }
const recorte = async (loc, n) => { await loc.screenshot({ path: join(OUT, n + '.png') }); log.push(n) }
const ir = async (t) => { await pg.getByText(t, { exact: true }).first().click(); await pg.waitForTimeout(1600) }
const estado = async () => (await (await fetch(B + '/api/state')).json())
const put = async (s) => (await fetch(B + '/api/state', { method: 'PUT',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) })).json()
const merge = async (d) => (await fetch(B + '/api/state/merge', { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json()

// diferença como o cliente calcula, para simular "o navegador de B"
const COLS = ['fornecedores', 'contratos', 'produtos', 'revendas', 'pedidos',
  'cotacoes', 'faturamentos', 'usuarios', 'inventarios', 'categorias']
const base = (s) => { const b = {}; COLS.forEach((k) => { const m = {}
  ;(s[k] || []).forEach((o) => { m[String(o.id)] = JSON.stringify(o) }); b[k] = m }); return b }
const delta = (b, s) => { const d = { colecoes: {} }
  COLS.forEach((k) => { const antes = b[k] || {}; const gravar = []; const vistos = {}
    ;(s[k] || []).forEach((o) => { const id = String(o.id), txt = JSON.stringify(o)
      vistos[id] = txt; if (antes[id] !== txt) gravar.push(o) })
    const remover = Object.keys(antes).filter((id) => vistos[id] === undefined).map((id) => /^\d+$/.test(id) ? +id : id)
    if (gravar.length || remover.length) d.colecoes[k] = { gravar, remover } })
  return d }

try {
  // ══ 01 · Registros sumindo entre usuários ═══════════════════════════════
  // Demonstra o ANTES e o DEPOIS no mesmo servidor: o caminho antigo
  // (PUT /api/state, substitui tudo) ainda existe e serve de contraprova.
  {
    const novoUsr = (s, nome, email) => [...s.usuarios, { id: Math.max(...s.usuarios.map((u) => u.id)) + 1,
      nome, email, papel: 'revenda', fornecedorId: null, revendaId: 1, revendaIds: [1],
      ativo: true, permissoes: {}, ultimoAcesso: null, criadoEm: '22/12/2026', enviosAcesso: [] }]

    // — ANTES: cada navegador gravava o estado inteiro —
    const a1 = await estado(), b1 = await estado()
    const nIni = a1.usuarios.length
    b1.usuarios = novoUsr(b1, 'Revenda Teste Antes', 'antes@revenda.com.br')
    b1.produtos = b1.produtos.map((p, i) => i === 0 ? { ...p, fotos: [...(p.fotos || []), 'img/prd-2-1.png'] } : p)
    await put(b1)
    const meio = await estado()
    a1.revendas = a1.revendas.map((r, i) => i === 0 ? { ...r, telefone: '(24) 0000-0000' } : r)
    await put(a1)
    const fim = await estado()
    D.antes = {
      inicio: nIni,
      depoisDeB: meio.usuarios.length,
      fotosDepoisDeB: (meio.produtos[0].fotos || []).length,
      depoisDeA: fim.usuarios.length,
      fotosDepoisDeA: (fim.produtos[0].fotos || []).length,
    }

    // — DEPOIS: cada navegador manda só o que mudou nele —
    const a2 = await estado(), ba2 = base(a2)
    const b2 = await estado(), bb2 = base(b2)
    const nAntes = a2.usuarios.length
    b2.usuarios = novoUsr(b2, 'Revenda Teste Depois', 'depois@revenda.com.br')
    b2.produtos = b2.produtos.map((p, i) => i === 0 ? { ...p, fotos: [...(p.fotos || []), 'img/prd-2-1.png'] } : p)
    await merge(delta(bb2, b2))
    const meio2 = await estado()
    a2.revendas = a2.revendas.map((r, i) => i === 0 ? { ...r, telefone: '(24) 1111-1111' } : r)
    await merge(delta(ba2, a2))
    const fim2 = await estado()
    D.depois = {
      inicio: nAntes,
      depoisDeB: meio2.usuarios.length,
      fotosDepoisDeB: (meio2.produtos[0].fotos || []).length,
      depoisDeA: fim2.usuarios.length,
      fotosDepoisDeA: (fim2.produtos[0].fotos || []).length,
      alteracaoDeA: fim2.revendas[0].telefone,
    }
    D.produto = fim2.produtos[0].codigo
  }

  await entrar('Administrador Técnico')
  await ir('Usuários e permissões')
  await shot('01a-usuario-sobreviveu')

  await entrar('Loja (Ana Ribeiro)')
  await ir('Produtos homologados')
  await shot('01b-produto-com-foto')

  // ══ 03 · Logo BRAVVA ════════════════════════════════════════════════════
  await pg.goto(B, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1500)
  await recorte(pg.locator('div[style*="width: 420px"]').first(), '03a-login')

  await entrar('Loja (Ana Ribeiro)')
  await pg.screenshot({ path: join(OUT, '03b-cabecalho.png'), clip: { x: 0, y: 0, width: 760, height: 72 } })
  log.push('03b-cabecalho')

  // ══ 05 · Ordem alfabética ═══════════════════════════════════════════════
  await ir('Fornecedores & Contratos')
  const tabForn = pg.locator('table').first()
  await recorte(tabForn, '05a-fornecedores')
  D.forn = (await tabForn.locator('tbody tr td:first-child').allInnerTexts()).map((s) => s.split('\n')[0].trim())

  await ir('Revendas')
  const tabRev = pg.locator('table').first()
  await recorte(tabRev, '05b-revendas')
  D.rev = (await tabRev.locator('tbody tr td:first-child').allInnerTexts()).map((s) => s.split('\n')[0].trim())

  // ══ 02 · Royalty por vigência e negociado por venda ═════════════════════
  {
    const st = await estado()
    const CTR = st.contratos.find((c) => c.fornecedorId === 1 && c.vigente)
    const NF = st.faturamentos.find((f) => f.fornecedorId === 1 && !f.porLoja)
    D.ctr = { numero: CTR.numero, inicio: CTR.inicio, fim: CTR.fim, pct: CTR.royalty }
    D.nf = { id: NF.id, data: NF.data, valor: NF.valor, pct: NF.royaltyPct, roy: NF.royaltyValor }

    // o contrato muda e a vigência inteira é reprocessada
    await ir('Fornecedores & Contratos')
    await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
      .getByText('Ajustar royalty…', { exact: true }).click()
    await pg.waitForTimeout(1500)
    const mR = pg.locator('div[style*="width: 400px"]').first()
    await mR.locator('input').first().fill(String(CTR.royalty + 2)); await pg.waitForTimeout(300)
    await recorte(mR, '02a-ajustar-contrato')
    await pg.getByText('Salvar alteração', { exact: true }).click(); await pg.waitForTimeout(2600)
    await shot('02b-reprocessamento')
    const nf2 = (await estado()).faturamentos.find((f) => f.id === NF.id)
    D.repro = { pct: nf2.royaltyPct, roy: nf2.royaltyValor, hist: (nf2.royaltyHist || []).length }

    // royalty negociado para aquela venda
    await ir('Pedidos')
    await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click()
    await pg.waitForTimeout(1700)
    const cartao = pg.locator('div[data-roy]').first()
    await recorte(cartao, '02c-cartao-contrato')
    await pg.getByText('Negociar royalty desta venda…', { exact: true }).click(); await pg.waitForTimeout(1600)
    const mN = pg.locator('div[style*="width: 460px"]').first()
    await mN.locator('input').first().fill('1,5')
    await mN.locator('textarea').first().fill('Campanha de volume acordada com o fornecedor para este pedido.')
    await pg.waitForTimeout(300)
    await recorte(mN, '02d-negociacao')
    await pg.getByText('Salvar royalty da venda', { exact: true }).click(); await pg.waitForTimeout(2800)
    await pg.waitForTimeout(600)
    const cartao2 = pg.locator('div[data-roy]').first()
    await recorte(cartao2, '02e-cartao-negociado')
    const nf3 = (await estado()).faturamentos.find((f) => f.id === NF.id)
    D.neg = { pct: nf3.royaltyPct, roy: nf3.royaltyValor, origem: nf3.royaltyOrigem }

    // alterar o contrato de novo não alcança a venda negociada
    await ir('Fornecedores & Contratos')
    await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
      .getByText('Ajustar royalty…', { exact: true }).click()
    await pg.waitForTimeout(1500)
    const mR2 = pg.locator('div[style*="width: 400px"]').first()
    await mR2.locator('input').first().fill(String(CTR.royalty + 4)); await pg.waitForTimeout(300)
    await pg.getByText('Salvar alteração', { exact: true }).click(); await pg.waitForTimeout(2600)
    const nf4 = (await estado()).faturamentos.find((f) => f.id === NF.id)
    D.negIntacto = { pct: nf4.royaltyPct, contratoAgora: CTR.royalty + 4 }
  }

  // ══ 04 · Quantidade digitável no catálogo ═══════════════════════════════
  await entrar('Revenda (Bar do Imperador)')
  await ir('Catálogo de produtos')
  const campos = pg.getByPlaceholder('0')
  await campos.first().fill('120'); await pg.waitForTimeout(900)
  await campos.nth(2).fill('48'); await pg.waitForTimeout(900)
  await shot('04a-catalogo-quantidade')
  D.cart = { a: await campos.first().inputValue(), b: await campos.nth(2).inputValue() }

  writeFileSync(join(OUT, 'dados.json'), JSON.stringify(D, null, 2))
  console.log('capturas: ' + log.length)
  console.log(log.join('\n'))
  console.log('\ndados: ' + JSON.stringify(D, null, 1))
} catch (e) {
  console.log('ERRO: ' + e.message)
  console.log('capturadas até aqui: ' + log.join(', '))
  writeFileSync(join(OUT, 'dados.json'), JSON.stringify(D, null, 2))
}
await br.close()
