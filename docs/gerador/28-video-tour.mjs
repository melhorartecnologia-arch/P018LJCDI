// Grava um screencast guiado das entregas de 22/12/2026: percorre a aplicação
// em execução, com legendas na tela explicando o que está acontecendo.
// Requer a aplicação no ar em http://localhost:3344, base limpa e
// SEED_SENHA_INICIAL definida ao subir o servidor.
//
//   node docs/gerador/28-video-tour.mjs
//
// Sai um .webm (Playwright) e um .mp4 (ffmpeg) em docs/video/.
import { chromium } from 'playwright'
import { criarLogin, SENHA, SENHA_INICIAL } from './_login.mjs'
import { mkdirSync, renameSync, existsSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(here, '../video')
const TMP = join(OUT, '.bruto')
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true })
const B = 'http://localhost:3344'
const LARG = 1600, ALT = 900

const merge = async (d) => (await fetch(B + '/api/state/merge', { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json()
const estado = async () => (await (await fetch(B + '/api/state')).json())

const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true })
const ctx = await br.newContext({
  viewport: { width: LARG, height: ALT },
  recordVideo: { dir: TMP, size: { width: LARG, height: ALT } },
})

// A legenda é injetada em toda página carregada, para sobreviver a logins e
// recarregamentos. Fica fixa no rodapé e não interfere na aplicação.
await ctx.addInitScript(() => {
  window.__cap = (cap, titulo, texto) => {
    let el = document.getElementById('__cap')
    if (!el) {
      el = document.createElement('div'); el.id = '__cap'
      el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;'
        + 'background:linear-gradient(180deg,rgba(24,22,20,0) 0%,rgba(24,22,20,.93) 38%);'
        + 'padding:46px 44px 22px;pointer-events:none;'
        + "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif"
      document.documentElement.appendChild(el)
    }
    el.innerHTML = ''
      + '<div style="display:flex;align-items:baseline;gap:12px;margin-bottom:5px">'
      + (cap ? '<span style="font-size:12px;font-weight:700;letter-spacing:.12em;color:#e3bf7e;'
        + 'border:1px solid #6b5631;background:rgba(227,191,126,.12);border-radius:6px;padding:3px 9px">' + cap + '</span>' : '')
      + '<span style="font-size:23px;font-weight:700;color:#fff;line-height:1.25">' + (titulo || '') + '</span></div>'
      + (texto ? '<div style="font-size:15.5px;color:#d9d2c6;line-height:1.5;max-width:1180px">' + texto + '</div>' : '')
  }
  window.__capOff = () => { const el = document.getElementById('__cap'); if (el) el.remove() }
  // cartão de capítulo, por cima da aplicação (sem trocar a página)
  window.__cartao = (titulo, linhas, rodape) => {
    let el = document.getElementById('__cartao')
    if (!el) { el = document.createElement('div'); el.id = '__cartao'
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483645;background:#1a1816;display:flex;'
        + 'align-items:center;justify-content:center;opacity:0;transition:opacity .45s;'
        + "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif"
      document.documentElement.appendChild(el) }
    el.innerHTML = '<div style="max-width:1080px;padding:0 60px">'
      + '<div style="font-size:13px;font-weight:700;letter-spacing:.24em;color:#e3bf7e">BRAVVA · PLATAFORMA DA LOJA</div>'
      + '<div style="font-size:46px;font-weight:700;color:#fff;line-height:1.15;margin:16px 0 22px">' + titulo + '</div>'
      + linhas.map((l) => '<div style="font-size:19px;color:#cfc7ba;line-height:1.6;margin-bottom:9px">' + l + '</div>').join('')
      + (rodape ? '<div style="font-size:15px;color:#8a8378;margin-top:26px;line-height:1.6">' + rodape + '</div>' : '')
      + '</div>'
    requestAnimationFrame(() => { el.style.opacity = '1' })
  }
  window.__cartaoOff = () => { const el = document.getElementById('__cartao')
    if (el) { el.style.opacity = '0'; setTimeout(() => el.remove(), 500) } }
  // destaque breve num elemento, para o olho acompanhar a ação
  window.__luz = (sel) => {
    const el = document.querySelector(sel); if (!el) return
    const r = el.getBoundingClientRect()
    const d = document.createElement('div')
    d.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:3px solid #e3bf7e;'
      + 'border-radius:10px;box-shadow:0 0 0 6px rgba(227,191,126,.25);transition:opacity .5s;'
      + `left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px`
    document.documentElement.appendChild(d)
    setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 600) }, 1900)
  }
})

const pg = await ctx.newPage()
const { entrar } = criarLogin(pg, B)

const esperar = (ms) => pg.waitForTimeout(ms)
// legenda + tempo de leitura (aproximadamente o que uma pessoa leva para ler)
const falar = async (cap, titulo, texto, ms) => {
  await pg.evaluate(([c, t, x]) => window.__cap && window.__cap(c, t, x), [cap, titulo, texto])
  await esperar(ms || Math.max(2600, Math.min(9000, 1500 + (texto || '').length * 42)))
}
const luz = async (sel) => { await pg.evaluate((s) => window.__luz && window.__luz(s), sel); await esperar(700) }
const ir = async (t) => { await pg.getByText(t, { exact: true }).first().click(); await esperar(1500) }

// cartão de capítulo por cima da aplicação — a sessão continua viva por baixo
const cartao = async (titulo, linhas, ms, rodape) => {
  await pg.evaluate(([t, l, r]) => window.__cartao(t, l, r), [titulo, linhas, rodape || ''])
  await esperar(ms)
  await pg.evaluate(() => window.__cartaoOff())
  await esperar(600)
}

try {
  await pg.goto(B, { waitUntil: 'networkidle' }); await esperar(1200)
  // ══ ABERTURA ════════════════════════════════════════════════════════════
  await cartao('O que mudou na plataforma', [
    '<b style="color:#fff">1.</b> Registros que sumiam quando duas pessoas usavam ao mesmo tempo',
    '<b style="color:#fff">2.</b> Royalty pela vigência do contrato, com reprocessamento',
    '<b style="color:#fff">3.</b> Royalty negociado por venda',
    '<b style="color:#fff">4.</b> Logo BRAVVA em toda a aplicação',
    '<b style="color:#fff">5.</b> Quantidade digitável no catálogo',
    '<b style="color:#fff">6.</b> Fornecedores e revendas em ordem alfabética',
  ], 11000, 'Tudo a seguir é a aplicação rodando de verdade, sobre uma base limpa.')

  // ══ 4 · LOGO (começa pela entrada, que é por onde se vê primeiro) ══════
  await cartao('1 · Logo BRAVVA', [
    'O selo anterior era desenhado em código, com as iniciais "CI".',
    'Entrou o logo da BRAVVA na entrada, no cabeçalho de todas as telas,',
    'no documento do Pedido de Compra, na cobrança de royalty e nos e-mails.',
  ], 7000)

  await falar('LOGO', 'A tela de entrada',
    'O logo da BRAVVA é a primeira coisa que quem acessa a plataforma vê. Os nomes de negócio continuam como estavam: "Loja Cidade Imperial" segue designando quem compra do fornecedor.', 8000)

  await entrar('Loja (Ana Ribeiro)')
  await falar('LOGO', 'E no cabeçalho, em todas as telas',
    'O mesmo selo acompanha o usuário em qualquer tela da plataforma.', 6000)
  await luz('img[alt="BRAVVA"]')
  await esperar(1800)

  // ══ 6 · ORDEM ALFABÉTICA ════════════════════════════════════════════════
  await cartao('2 · Fornecedores e revendas em ordem alfabética', [
    'A ordenação foi aplicada na origem de onde todas as telas tiram suas listas.',
    'Vale para tabelas, seletores, faixas de seleção, De/Para e exportações —',
    'e para as telas que ainda vierem.',
  ], 7000)

  await ir('Fornecedores & Contratos')
  await falar('LISTAS', 'Fornecedores',
    'Atacadão, Distribuidora Serra Verde, Imperial Bebidas, Insumos & Barris. A ordenação ignora maiúscula e acento, como o usuário lê.', 7500)
  await esperar(1500)

  await ir('Revendas')
  await falar('LISTAS', 'Revendas',
    'A mesma regra: Adega Quitandinha, Bar do Imperador, Choperia Alto da Serra, Empório Colonial.', 7000)
  await esperar(1200)

  // ══ 5 · QUANTIDADE NO CATÁLOGO ══════════════════════════════════════════
  await cartao('3 · Quantidade digitável no catálogo', [
    'Antes, a revenda só tinha os botões "+" e "−".',
    'Para pedir 120 unidades era preciso clicar 120 vezes.',
  ], 6000)

  await entrar('Revenda (Bar do Imperador)')
  await ir('Catálogo de produtos')
  await falar('CATÁLOGO', 'Cada produto agora tem um campo de quantidade',
    'A revenda digita direto o que precisa. Os botões + e − continuam valendo a partir do que foi digitado.', 7000)

  const campos = pg.getByPlaceholder('0')
  await campos.first().click(); await campos.first().type('120', { delay: 260 }); await esperar(1600)
  await falar('CATÁLOGO', '120 unidades, sem um único clique no "+"',
    'O rodapé do pedido soma na hora o que foi digitado em cada cartão.', 6500)
  await campos.nth(2).click(); await campos.nth(2).type('48', { delay: 260 }); await esperar(1500)
  await falar('CATÁLOGO', 'O campo aceita apenas dígitos',
    'Letra não entra, e zerar o campo tira o item do pedido — o carrinho nunca fica com uma quantidade inválida.', 6500)
  await campos.nth(2).fill(''); await esperar(1800)

  // ══ 1 · REGISTROS SUMINDO ═══════════════════════════════════════════════
  await cartao('4 · O defeito mais sério: registros sumindo', [
    'Fotos anexadas por um usuário não apareciam para os outros.',
    'Usuários de revenda recém-cadastrados desapareciam.',
    '<b style="color:#fff">Os dois relatos eram o mesmo defeito.</b>',
  ], 8000)

  await cartao('Por que acontecia', [
    'O navegador gravava <b style="color:#fff">o estado inteiro</b> a cada alteração,',
    'e o servidor apagava cada tabela para regravar o que recebeu.',
    'Quem salvasse por último apagava tudo o que outra pessoa',
    'tivesse cadastrado desde que a página dela foi aberta.',
  ], 9000, 'Não só fotos e usuários: qualquer dado estava sujeito.')

  await entrar('Administrador Técnico')
  await ir('Usuários e permissões')
  const antes = (await estado()).usuarios.length
  await falar('CORREÇÃO', `Hoje a plataforma tem ${antes} usuários`,
    'Vamos simular o que o cliente relatou: outra pessoa, em outra máquina, cadastra um usuário de revenda agora — enquanto esta tela está aberta.', 9000)

  // outra sessão cadastra um usuário
  {
    const s = await estado()
    const novo = { id: Math.max(...s.usuarios.map((u) => u.id)) + 1, nome: 'Revenda Serra Nova',
      email: 'serranova@revenda.com.br', papel: 'revenda', fornecedorId: null, revendaId: 1,
      revendaIds: [1], ativo: true, permissoes: {}, ultimoAcesso: null, criadoEm: '22/12/2026', enviosAcesso: [] }
    await merge({ colecoes: { usuarios: { gravar: [novo], remover: [] } } })
  }
  await falar('CORREÇÃO', 'Cadastrado por outra sessão: "Revenda Serra Nova"',
    'Agora esta sessão, que não sabe desse cadastro, vai salvar outra coisa qualquer — exatamente o gesto que antes apagava o trabalho do colega.', 9000)

  await ir('Revendas')
  await pg.locator('tr', { hasText: 'Bar do Imperador' }).first().click(); await esperar(1600)
  await falar('CORREÇÃO', 'Esta sessão altera um cadastro de revenda',
    'Qualquer gravação servia: era o estado inteiro que ia para o servidor, por cima do que já estava lá.', 7000)
  await pg.getByText('Editar dados', { exact: true }).first().click(); await esperar(1500)
  const mRev = pg.locator('div[style*="width: 440px"]').first()
  const tel = mRev.getByPlaceholder('(24) 2222-3333')
  if (await tel.count()) { await tel.fill('(24) 9999-8888') } else { await mRev.locator('input').nth(4).fill('(24) 9999-8888') }
  await esperar(1200)
  await pg.getByText('Salvar alterações', { exact: true }).click(); await esperar(2600)

  await falar('CORREÇÃO', 'Salvo. E o cadastro do colega?',
    'Antes da correção, ele já teria sido apagado neste exato momento. Vamos recarregar a plataforma e conferir direto no banco.', 8000)

  // recarregar a plataforma relê tudo do servidor — é a prova que interessa
  await entrar('Administrador Técnico')
  await ir('Usuários e permissões')
  const dep = (await estado()).usuarios.length
  await falar('CORREÇÃO', `Continua lá — ${dep} usuários`,
    'O navegador passou a mandar só o que mudou na sessão dele, e o servidor não toca no que não foi citado. Duas pessoas trabalhando ao mesmo tempo não se apagam mais.', 10000)
  await luz('table')
  await esperar(2200)

  // ══ 2 · ROYALTY POR VIGÊNCIA ════════════════════════════════════════════
  await cartao('5 · Royalty pela vigência do contrato', [
    'O percentual passou a sair do contrato que vale <b style="color:#fff">na data da transação</b>,',
    'e não do contrato "atual": uma nota de julho é regida pelo contrato de julho.',
    'Alterar o percentual reprocessa toda a vigência.',
  ], 8500)

  await entrar('Loja (Ana Ribeiro)')
  const st = await estado()
  const CTR = st.contratos.find((c) => c.fornecedorId === 1 && c.vigente)
  const NF = st.faturamentos.find((f) => f.fornecedorId === 1 && !f.porLoja)

  await ir('Fornecedores & Contratos')
  await falar('ROYALTY', `${CTR.numero} — vigente de ${CTR.inicio} a ${CTR.fim}, a ${String(CTR.royalty).replace('.', ',')}%`,
    `Dentro desta vigência existe o faturamento ${NF.id}, de ${NF.data}, no valor de R$ ${NF.valor.toLocaleString('pt-BR')} — com royalty de R$ ${NF.royaltyValor.toFixed(2).replace('.', ',')}.`, 9500)

  await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
    .getByText('Ajustar royalty…', { exact: true }).click()
  await esperar(1500)
  const mR = pg.locator('div[style*="width: 400px"]').first()
  await mR.locator('input').first().fill(''); await mR.locator('input').first().type(String(CTR.royalty + 2), { delay: 320 })
  await esperar(1200)
  await falar('ROYALTY', `Novo percentual: ${String(CTR.royalty + 2).replace('.', ',')}%`,
    'Ao salvar, tudo o que foi faturado dentro desta vigência é recalculado por completo.', 7000)
  await pg.getByText('Salvar alteração', { exact: true }).click(); await esperar(2800)

  await falar('ROYALTY', 'Reprocessado',
    'A plataforma informa quantos faturamentos foram recalculados e a diferença apurada. Se alguma competência já estivesse quitada, ela avisaria para o acerto — pagamento recebido não é apagado em silêncio.', 11000)

  const nf2 = (await estado()).faturamentos.find((f) => f.id === NF.id)
  await ir('Royalties & Fechamento')
  await falar('ROYALTY', `${NF.id} passou de R$ ${NF.royaltyValor.toFixed(2).replace('.', ',')} para R$ ${nf2.royaltyValor.toFixed(2).replace('.', ',')}`,
    'Cada faturamento guarda de quanto para quanto mudou, por quê, quem fez e quando. O reprocessamento também entra na trilha de auditoria.', 9500)
  await esperar(1500)

  // ══ 3 · ROYALTY NEGOCIADO POR VENDA ═════════════════════════════════════
  await cartao('6 · Royalty negociado por venda', [
    'Há vendas em que o royalty é negociado caso a caso.',
    'A Loja informa o percentual no próprio pedido,',
    'e ele <b style="color:#fff">prevalece sobre o contrato</b>.',
  ], 7500)

  await ir('Pedidos')
  await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click()
  await esperar(1900)
  await falar('NEGOCIAÇÃO', 'Todo pedido mostra qual royalty rege aquela venda',
    'Sem negociação, o cartão diz de qual contrato veio o percentual e qual é a vigência dele.', 7500)
  await luz('div[data-roy]')
  await esperar(1400)

  await pg.getByText('Negociar royalty desta venda…', { exact: true }).click(); await esperar(1600)
  const mN = pg.locator('div[style*="width: 460px"]').first()
  await mN.locator('input').first().click(); await mN.locator('input').first().type('1,5', { delay: 300 })
  await esperar(900)
  await falar('NEGOCIAÇÃO', 'A justificativa é obrigatória',
    'O percentual negociado derruba o contrato naquela venda — então precisa ficar registrado por quê, com autor e data.', 8000)
  await mN.locator('textarea').first().click()
  await mN.locator('textarea').first().type('Campanha de volume acordada com o fornecedor para este pedido.', { delay: 28 })
  await esperar(1400)
  await pg.getByText('Salvar royalty da venda', { exact: true }).click(); await esperar(2800)

  const nf3 = (await estado()).faturamentos.find((f) => f.id === NF.id)
  await falar('NEGOCIAÇÃO', `A venda passou a 1,5% — R$ ${nf3.royaltyValor.toFixed(2).replace('.', ',')}`,
    'O faturamento já registrado deste pedido foi recalculado na hora, e fica marcado como negociado, não como contrato.', 9000)
  await luz('div[data-roy]')
  await esperar(1600)

  await falar('NEGOCIAÇÃO', 'E se o contrato mudar de novo?',
    `Vamos alterar o contrato ${CTR.numero} outra vez e conferir se a venda negociada é alcançada.`, 7500)
  await ir('Fornecedores & Contratos')
  await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
    .getByText('Ajustar royalty…', { exact: true }).click()
  await esperar(1500)
  const mR2 = pg.locator('div[style*="width: 400px"]').first()
  await mR2.locator('input').first().fill(''); await mR2.locator('input').first().type(String(CTR.royalty + 4), { delay: 320 })
  await esperar(900)
  await pg.getByText('Salvar alteração', { exact: true }).click(); await esperar(2800)

  const nf4 = (await estado()).faturamentos.find((f) => f.id === NF.id)
  await ir('Pedidos')
  await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click()
  await esperar(1900)
  await falar('NEGOCIAÇÃO', `Contrato agora a ${String(CTR.royalty + 4).replace('.', ',')}% — a venda segue em ${String(nf4.royaltyPct).replace('.', ',')}%`,
    'A exceção resiste à alteração do contrato, que é justamente o sentido de negociar caso a caso. Removida a negociação, a venda volta a seguir o contrato.', 10000)
  await luz('div[data-roy]')
  await esperar(1800)

  // ══ FECHO ═══════════════════════════════════════════════════════════════
  await cartao('Como isto foi verificado', [
    'Quatro suítes automatizadas rodam sobre um banco novo a cada execução:',
    '<b style="color:#fff">concorrência</b> (o defeito dos registros sumindo),',
    '<b style="color:#fff">royalty</b> (18 verificações), <b style="color:#fff">listas</b> (12) e <b style="color:#fff">reinicialização</b> (46).',
  ], 8000, 'npm run test:e2e')

  await cartao('Para entrar no ar', [
    '1. Atualizar o código no servidor e <b style="color:#fff">republicar a interface</b>.',
    '2. Reiniciar o processo.',
    '3. Pedir a todos que fechem a aba e entrem de novo.',
  ], 8500, 'O passo 3 importa: uma aba aberta desde antes ainda grava do jeito antigo.')

  console.log('roteiro concluído')
} catch (e) {
  console.log('ERRO no roteiro: ' + e.message)
  try {
    await pg.screenshot({ path: join(OUT, 'falha.png') })
    console.log('--- tela no momento da falha ---')
    console.log((await pg.locator('body').innerText()).slice(0, 700))
  } catch (e2) { console.log('(sem como fotografar: ' + e2.message + ')') }
}

const video = pg.video()
await ctx.close()
await br.close()

const bruto = await video.path()
const webm = join(OUT, 'BRAVVA-Entregas-22-12.webm')
const mp4 = join(OUT, 'BRAVVA-Entregas-22-12.mp4')
if (existsSync(webm)) rmSync(webm)
renameSync(bruto, webm)
execFileSync('ffmpeg', ['-y', '-i', webm, '-c:v', 'libx264', '-preset', 'medium', '-crf', '26',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '24', mp4], { stdio: 'ignore' })
rmSync(TMP, { recursive: true, force: true })
const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
  '-of', 'default=noprint_wrappers=1:nokey=1', mp4]).toString().trim()
console.log('webm: ' + webm)
console.log('mp4 : ' + mp4 + '  (' + Math.round(Number(dur)) + ' s)')
