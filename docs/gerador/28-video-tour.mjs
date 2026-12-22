// Grava um screencast NARRADO das entregas de 22/12/2026: percorre a aplicação
// em execução, com locução em português e legendas na tela.
//
// Requer:
//   · a aplicação no ar em http://localhost:3344, base limpa, com SEED_SENHA_INICIAL;
//   · ffmpeg no PATH;
//   · piper (pip install piper-tts) e a voz em PIPER_VOZ
//     (padrão /opt/piper-voices/pt_BR-faber-medium.onnx).
//
//   node docs/gerador/28-video-tour.mjs
//
// A narração é sintetizada ANTES da gravação: cada fala vira um .wav, e é a
// duração dele que determina quanto tempo a cena fica no ar. Depois o áudio é
// posicionado na linha do tempo exatamente onde a fala começou. Assim locução,
// legenda e tela ficam em sincronia sem ajuste manual.
import { chromium } from 'playwright'
import { criarLogin } from './_login.mjs'
import { mkdirSync, renameSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(here, '../video')
const TMP = join(OUT, '.bruto')
const AUD = join(OUT, '.audio')
for (const d of [OUT, TMP, AUD]) mkdirSync(d, { recursive: true })
const B = 'http://localhost:3344'
const LARG = 1600, ALT = 900
const VOZ = process.env.PIPER_VOZ || '/opt/piper-voices/pt_BR-faber-medium.onnx'

// ── A narração ──────────────────────────────────────────────────────────────
// Escrita para ser ouvida, não lida: frases curtas, números por extenso.
const FALA = {
  abertura: 'Esta é a plataforma da Loja, com as entregas do dia vinte e dois de dezembro. '
    + 'São seis itens. Vou mostrar cada um funcionando, na aplicação rodando de verdade, sobre uma base limpa.',

  logoCap: 'Vamos começar pelo que se vê primeiro: o logo.',
  logoEntrada: 'O selo anterior era desenhado em código, com as iniciais C I. '
    + 'Agora a tela de entrada traz o logo da BRAVVA. '
    + 'Os nomes de negócio continuam como estavam: Loja Cidade Imperial segue designando quem compra do fornecedor.',
  logoCabecalho: 'O mesmo selo acompanha o usuário no cabeçalho, em qualquer tela da plataforma. '
    + 'Ele também entrou no documento do Pedido de Compra, na cobrança de royalty e no topo dos e-mails.',

  listasCap: 'Segundo item: a ordem das listas.',
  listasForn: 'Fornecedores e revendas aparecem sempre em ordem alfabética. '
    + 'A ordenação foi aplicada na origem de onde todas as telas tiram suas listas, '
    + 'então vale para tabelas, seletores, faixas de seleção, De Para e exportações. '
    + 'E vale também para as telas que ainda vierem.',
  listasRev: 'Aqui estão as revendas, pela mesma regra. '
    + 'A ordenação ignora maiúscula e acento, como o usuário lê.',

  cartCap: 'Terceiro item: a quantidade no catálogo.',
  cartTela: 'Antes, a revenda só tinha os botões de mais e de menos. '
    + 'Para pedir cento e vinte unidades era preciso clicar cento e vinte vezes. '
    + 'Agora cada produto tem um campo de quantidade.',
  cartDigita: 'Cento e vinte unidades, digitadas direto, sem um único clique no mais. '
    + 'O rodapé do pedido soma na hora o que foi digitado em cada cartão.',
  cartValida: 'O campo aceita apenas dígitos. Letra não entra. '
    + 'E zerar o campo tira o item do pedido, então o carrinho nunca fica com uma quantidade inválida. '
    + 'Os botões de mais e de menos continuam valendo, a partir do que foi digitado.',

  bugCap1: 'Agora o item mais sério: registros que sumiam.',
  bugCap2: 'Foram dois relatos. Fotos anexadas por um usuário não apareciam para os outros. '
    + 'E usuários de revenda recém cadastrados desapareciam. '
    + 'Reproduzi os dois, e eram o mesmo defeito.',
  bugCap3: 'O navegador gravava o estado inteiro a cada alteração, '
    + 'e o servidor apagava cada tabela para regravar o que recebeu. '
    + 'Quem salvasse por último apagava tudo o que outra pessoa tivesse cadastrado '
    + 'desde que a página dela foi aberta. Não só fotos e usuários: qualquer dado.',
  bugLista: 'Vamos reproduzir o cenário. Esta é a lista de usuários da plataforma. '
    + 'Imagine que outra pessoa, em outra máquina, cadastra um usuário de revenda agora, '
    + 'enquanto esta tela aqui está aberta.',
  bugCriado: 'Pronto: a outra sessão acabou de cadastrar a Revenda Serra Nova. '
    + 'Esta sessão aqui não sabe disso. Agora ela vai salvar outra coisa qualquer. '
    + 'É exatamente o gesto que antes apagava o trabalho do colega.',
  bugSalva: 'Vou abrir um cadastro de revenda e alterar o telefone. '
    + 'Qualquer gravação servia: era o estado inteiro que ia para o servidor, por cima do que já estava lá.',
  bugConfere: 'Salvo. Antes da correção, o cadastro do colega já teria sido apagado neste exato momento. '
    + 'Vamos recarregar a plataforma, que relê tudo do servidor, e conferir.',
  bugProva: 'A Revenda Serra Nova continua lá. '
    + 'O navegador passou a mandar só o que mudou na sessão dele, '
    + 'e o servidor não toca no que não foi citado. '
    + 'Duas pessoas trabalhando ao mesmo tempo não se apagam mais.',

  royCap: 'Quinto item: o royalty passa a respeitar a vigência do contrato.',
  royContrato: 'O percentual agora sai do contrato que vale na data da transação, '
    + 'e não do contrato atual. Uma nota de julho é regida pelo contrato que valia em julho. '
    + 'Este contrato está vigente o ano inteiro, a três por cento, '
    + 'e dentro da vigência existe um faturamento de três mil duzentos e vinte reais.',
  royAltera: 'Vou alterar o percentual para cinco por cento. '
    + 'Ao salvar, tudo o que foi faturado dentro desta vigência é recalculado por completo.',
  royFeito: 'A plataforma informa quantos faturamentos foram recalculados e a diferença apurada. '
    + 'Se alguma competência já estivesse quitada, ela avisaria para o acerto: '
    + 'pagamento recebido não é apagado em silêncio.',
  royValor: 'O royalty daquele faturamento foi recalculado. '
    + 'Cada faturamento guarda de quanto para quanto mudou, por quê, quem fez e quando. '
    + 'O reprocessamento também entra na trilha de auditoria.',

  negCap: 'Sexto e último item: royalty negociado por venda.',
  negCartao: 'Há vendas em que o royalty é negociado caso a caso. '
    + 'Todo pedido agora mostra qual royalty rege aquela venda. '
    + 'Sem negociação, o cartão diz de qual contrato veio o percentual e qual é a vigência dele.',
  negJustifica: 'A Loja informa o percentual negociado no próprio pedido. '
    + 'A justificativa é obrigatória: o percentual negociado derruba o contrato naquela venda, '
    + 'então precisa ficar registrado por quê, com autor e data.',
  negSalvo: 'A venda passou a um e meio por cento. '
    + 'O faturamento já registrado deste pedido foi recalculado na hora, '
    + 'e fica marcado como negociado, não como contrato.',
  negTeste: 'E se o contrato mudar de novo? Vamos alterar o contrato outra vez '
    + 'e conferir se a venda negociada é alcançada.',
  negProva: 'O contrato subiu, e a venda negociada permaneceu onde estava. '
    + 'A exceção resiste à alteração do contrato, que é justamente o sentido de negociar caso a caso. '
    + 'Removida a negociação, a venda volta a seguir o contrato.',

  fechaTestes: 'Tudo isso é verificado por quatro suítes automatizadas, '
    + 'que rodam sobre um banco novo a cada execução: '
    + 'concorrência, que é o defeito dos registros sumindo; royalty, com dezoito verificações; '
    + 'listas, com doze; e reinicialização, com quarenta e seis.',
  fechaDeploy: 'Para entrar no ar são três passos. '
    + 'Atualizar o código no servidor e republicar a interface. Reiniciar o processo. '
    + 'E pedir a todos que fechem a aba e entrem de novo. '
    + 'O terceiro passo importa: uma aba aberta desde antes ainda grava do jeito antigo.',
}

// ── Síntese ─────────────────────────────────────────────────────────────────
if (!existsSync(VOZ)) {
  console.error('Voz não encontrada em ' + VOZ + '. Baixe um modelo piper pt_BR e aponte PIPER_VOZ.')
  process.exit(1)
}
const dur = (arq) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
  '-of', 'default=noprint_wrappers=1:nokey=1', arq]).toString().trim())
const AUDIO = {}
console.log('sintetizando a narração (' + Object.keys(FALA).length + ' falas)...')
for (const [id, texto] of Object.entries(FALA)) {
  const arq = join(AUD, id + '.wav')
  execFileSync('python3', ['-m', 'piper', '-m', VOZ, '-f', arq], { input: texto, stdio: ['pipe', 'ignore', 'ignore'] })
  AUDIO[id] = { arq, dur: dur(arq) }
}
console.log('narração pronta: ' + Math.round(Object.values(AUDIO).reduce((a, x) => a + x.dur, 0)) + ' s de locução')

// ── Gravação ────────────────────────────────────────────────────────────────
const merge = async (d) => (await fetch(B + '/api/state/merge', { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json()
const estado = async () => (await (await fetch(B + '/api/state')).json())

const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true })
const ctx = await br.newContext({
  viewport: { width: LARG, height: ALT },
  recordVideo: { dir: TMP, size: { width: LARG, height: ALT } },
})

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
  window.__luz = (sel) => {
    const el = document.querySelector(sel); if (!el) return
    const r = el.getBoundingClientRect()
    const d = document.createElement('div')
    d.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:3px solid #e3bf7e;'
      + 'border-radius:10px;box-shadow:0 0 0 6px rgba(227,191,126,.25);transition:opacity .5s;'
      + `left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px`
    document.documentElement.appendChild(d)
    setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 600) }, 2400)
  }
})

const pg = await ctx.newPage()
const T0 = Date.now()
const trilha = []   // { id, at } — onde cada fala entra na linha do tempo
const { entrar } = criarLogin(pg, B)

const esperar = (ms) => pg.waitForTimeout(ms)
const agora = () => (Date.now() - T0) / 1000

// legenda + locução: a cena dura o tempo da fala
const falar = async (id, cap, titulo, legenda, extra) => {
  await pg.evaluate(([c, t, x]) => window.__cap && window.__cap(c, t, x), [cap, titulo, legenda])
  trilha.push({ id, at: agora() })
  await esperar(Math.round(AUDIO[id].dur * 1000) + (extra || 700))
}
const cartao = async (id, titulo, linhas, rodape) => {
  await pg.evaluate(([t, l, r]) => window.__cartao(t, l, r), [titulo, linhas, rodape || ''])
  await esperar(500)
  trilha.push({ id, at: agora() })
  await esperar(Math.round(AUDIO[id].dur * 1000) + 800)
  await pg.evaluate(() => window.__cartaoOff())
  await esperar(600)
}
const luz = async (sel) => { await pg.evaluate((s) => window.__luz && window.__luz(s), sel); await esperar(500) }
const ir = async (t) => { await pg.getByText(t, { exact: true }).first().click(); await esperar(1500) }

try {
  await pg.goto(B, { waitUntil: 'networkidle' }); await esperar(1400)

  await cartao('abertura', 'O que mudou na plataforma', [
    '<b style="color:#fff">1.</b> Logo BRAVVA em toda a aplicação',
    '<b style="color:#fff">2.</b> Fornecedores e revendas em ordem alfabética',
    '<b style="color:#fff">3.</b> Quantidade digitável no catálogo',
    '<b style="color:#fff">4.</b> Registros que sumiam entre usuários',
    '<b style="color:#fff">5.</b> Royalty pela vigência do contrato',
    '<b style="color:#fff">6.</b> Royalty negociado por venda',
  ], 'Aplicação rodando de verdade, sobre uma base limpa.')

  // ══ 1 · LOGO ════════════════════════════════════════════════════════════
  await cartao('logoCap', '1 · Logo BRAVVA', [
    'Entrada, cabeçalho, Pedido de Compra, cobrança de royalty e e-mails.',
  ])
  await falar('logoEntrada', 'LOGO', 'A tela de entrada',
    'O logo da BRAVVA é a primeira coisa que quem acessa a plataforma vê.')

  await entrar('Loja (Ana Ribeiro)')
  await luz('img[alt="BRAVVA"]')
  await falar('logoCabecalho', 'LOGO', 'E no cabeçalho, em todas as telas',
    'O mesmo selo acompanha o usuário em qualquer tela.')

  // ══ 2 · ORDEM ALFABÉTICA ════════════════════════════════════════════════
  await cartao('listasCap', '2 · Listas em ordem alfabética', [
    'Fornecedores e revendas, em qualquer lista da plataforma.',
  ])
  await ir('Fornecedores & Contratos')
  await falar('listasForn', 'LISTAS', 'Fornecedores',
    'Atacadão, Distribuidora Serra Verde, Imperial Bebidas, Insumos &amp; Barris.')
  await ir('Revendas')
  await falar('listasRev', 'LISTAS', 'Revendas',
    'Adega Quitandinha, Bar do Imperador, Choperia Alto da Serra, Empório Colonial.')

  // ══ 3 · QUANTIDADE NO CATÁLOGO ══════════════════════════════════════════
  await cartao('cartCap', '3 · Quantidade digitável no catálogo', [
    'Antes só havia os botões "+" e "−".',
  ])
  await entrar('Revenda (Bar do Imperador)')
  await ir('Catálogo de produtos')
  await falar('cartTela', 'CATÁLOGO', 'Cada produto tem um campo de quantidade',
    'A revenda digita direto o que precisa.')

  const campos = pg.getByPlaceholder('0')
  await campos.first().click(); await campos.first().type('120', { delay: 230 })
  await falar('cartDigita', 'CATÁLOGO', '120 unidades, sem um único clique no "+"',
    'O rodapé do pedido soma na hora.')
  await campos.nth(2).click(); await campos.nth(2).type('48', { delay: 230 })
  await falar('cartValida', 'CATÁLOGO', 'O campo aceita apenas dígitos',
    'Zerar o campo tira o item do pedido — o carrinho nunca fica com quantidade inválida.')
  await campos.nth(2).fill(''); await esperar(900)

  // ══ 4 · REGISTROS SUMINDO ═══════════════════════════════════════════════
  await cartao('bugCap1', '4 · O defeito mais sério', ['Registros que sumiam entre usuários.'])
  await cartao('bugCap2', 'Dois relatos, um só defeito', [
    'Fotos anexadas por um usuário não apareciam para os outros.',
    'Usuários de revenda recém-cadastrados desapareciam.',
  ])
  await cartao('bugCap3', 'Por que acontecia', [
    'O navegador gravava <b style="color:#fff">o estado inteiro</b> a cada alteração,',
    'e o servidor apagava cada tabela para regravar o que recebeu.',
  ], 'Quem salvasse por último apagava o trabalho de quem salvou antes.')

  await entrar('Administrador Técnico')
  await ir('Usuários e permissões')
  const antes = (await estado()).usuarios.length
  await falar('bugLista', 'CORREÇÃO', `A plataforma tem ${antes} usuários`,
    'Outra pessoa, em outra máquina, vai cadastrar um usuário de revenda agora.')

  {
    const s = await estado()
    const novo = { id: Math.max(...s.usuarios.map((u) => u.id)) + 1, nome: 'Revenda Serra Nova',
      email: 'serranova@revenda.com.br', papel: 'revenda', fornecedorId: null, revendaId: 1,
      revendaIds: [1], ativo: true, permissoes: {}, ultimoAcesso: null, criadoEm: '22/12/2026', enviosAcesso: [] }
    await merge({ colecoes: { usuarios: { gravar: [novo], remover: [] } } })
  }
  await falar('bugCriado', 'CORREÇÃO', 'Cadastrado por outra sessão: "Revenda Serra Nova"',
    'Esta sessão não sabe desse cadastro — e vai salvar outra coisa.')

  await ir('Revendas')
  await pg.locator('tr', { hasText: 'Bar do Imperador' }).first().click(); await esperar(1500)
  await pg.getByText('Editar dados', { exact: true }).first().click(); await esperar(1400)
  const mRev = pg.locator('div[style*="width: 440px"]').first()
  const tel = mRev.getByPlaceholder('(24) 2222-3333')
  if (await tel.count()) await tel.fill('(24) 9999-8888')
  else await mRev.locator('input').nth(4).fill('(24) 9999-8888')
  await falar('bugSalva', 'CORREÇÃO', 'Esta sessão altera um cadastro de revenda',
    'Qualquer gravação servia: ia o estado inteiro, por cima do que já estava lá.')
  await pg.getByText('Salvar alterações', { exact: true }).click(); await esperar(2400)
  await falar('bugConfere', 'CORREÇÃO', 'Salvo. E o cadastro do colega?',
    'Antes da correção, ele já teria sido apagado neste exato momento.')

  await entrar('Administrador Técnico')
  await ir('Usuários e permissões')
  const dep = (await estado()).usuarios.length
  await luz('table')
  await falar('bugProva', 'CORREÇÃO', `Continua lá — ${dep} usuários`,
    'O navegador manda só o que mudou; o servidor não toca no que não foi citado.')

  // ══ 5 · ROYALTY POR VIGÊNCIA ════════════════════════════════════════════
  await cartao('royCap', '5 · Royalty pela vigência do contrato', [
    'O percentual sai do contrato que vale <b style="color:#fff">na data da transação</b>.',
  ])
  await entrar('Loja (Ana Ribeiro)')
  const st = await estado()
  const CTR = st.contratos.find((c) => c.fornecedorId === 1 && c.vigente)
  const NF = st.faturamentos.find((f) => f.fornecedorId === 1 && !f.porLoja)

  await ir('Fornecedores & Contratos')
  await falar('royContrato', 'ROYALTY',
    `${CTR.numero} — vigente de ${CTR.inicio} a ${CTR.fim}, a ${String(CTR.royalty).replace('.', ',')}%`,
    `Dentro desta vigência está o faturamento ${NF.id}, de ${NF.data}, com royalty de R$ ${NF.royaltyValor.toFixed(2).replace('.', ',')}.`)

  await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
    .getByText('Ajustar royalty…', { exact: true }).click()
  await esperar(1400)
  const mR = pg.locator('div[style*="width: 400px"]').first()
  await mR.locator('input').first().fill(''); await mR.locator('input').first().type(String(CTR.royalty + 2), { delay: 300 })
  await falar('royAltera', 'ROYALTY', `Novo percentual: ${String(CTR.royalty + 2).replace('.', ',')}%`,
    'Ao salvar, tudo o que foi faturado dentro da vigência é recalculado.')
  await pg.getByText('Salvar alteração', { exact: true }).click(); await esperar(2600)
  await falar('royFeito', 'ROYALTY', 'Reprocessado',
    'A plataforma informa quantos faturamentos foram recalculados e a diferença.')

  const nf2 = (await estado()).faturamentos.find((f) => f.id === NF.id)
  await ir('Royalties & Fechamento')
  await falar('royValor', 'ROYALTY',
    `${NF.id}: de R$ ${NF.royaltyValor.toFixed(2).replace('.', ',')} para R$ ${nf2.royaltyValor.toFixed(2).replace('.', ',')}`,
    'Cada faturamento guarda de quanto para quanto mudou, por quê, quem fez e quando.')

  // ══ 6 · ROYALTY NEGOCIADO POR VENDA ═════════════════════════════════════
  await cartao('negCap', '6 · Royalty negociado por venda', [
    'Informado pela Loja no pedido — <b style="color:#fff">prevalece sobre o contrato</b>.',
  ])
  await ir('Pedidos')
  await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click()
  await esperar(1700)
  await luz('div[data-roy]')
  await falar('negCartao', 'NEGOCIAÇÃO', 'Todo pedido mostra qual royalty rege a venda',
    'Sem negociação, o cartão diz de qual contrato veio o percentual.')

  await pg.getByText('Negociar royalty desta venda…', { exact: true }).click(); await esperar(1500)
  const mN = pg.locator('div[style*="width: 460px"]').first()
  await mN.locator('input').first().click(); await mN.locator('input').first().type('1,5', { delay: 280 })
  await mN.locator('textarea').first().click()
  await mN.locator('textarea').first().type('Campanha de volume acordada com o fornecedor para este pedido.', { delay: 24 })
  await falar('negJustifica', 'NEGOCIAÇÃO', 'A justificativa é obrigatória',
    'O percentual negociado derruba o contrato naquela venda.')
  await pg.getByText('Salvar royalty da venda', { exact: true }).click(); await esperar(2600)

  const nf3 = (await estado()).faturamentos.find((f) => f.id === NF.id)
  await luz('div[data-roy]')
  await falar('negSalvo', 'NEGOCIAÇÃO', `A venda passou a 1,5% — R$ ${nf3.royaltyValor.toFixed(2).replace('.', ',')}`,
    'O faturamento já registrado foi recalculado na hora.')

  await falar('negTeste', 'NEGOCIAÇÃO', 'E se o contrato mudar de novo?',
    `Vamos alterar o contrato ${CTR.numero} outra vez.`)
  await ir('Fornecedores & Contratos')
  await pg.locator('tr', { hasText: CTR.numero }).filter({ hasText: 'Ajustar royalty' }).first()
    .getByText('Ajustar royalty…', { exact: true }).click()
  await esperar(1400)
  const mR2 = pg.locator('div[style*="width: 400px"]').first()
  await mR2.locator('input').first().fill(''); await mR2.locator('input').first().type(String(CTR.royalty + 4), { delay: 300 })
  await pg.getByText('Salvar alteração', { exact: true }).click(); await esperar(2600)

  const nf4 = (await estado()).faturamentos.find((f) => f.id === NF.id)
  await ir('Pedidos')
  await pg.locator('tr', { hasText: nf2.pedidoId }).first().locator('td').first().click()
  await esperar(1700)
  await luz('div[data-roy]')
  await falar('negProva', 'NEGOCIAÇÃO',
    `Contrato a ${String(CTR.royalty + 4).replace('.', ',')}% — a venda segue em ${String(nf4.royaltyPct).replace('.', ',')}%`,
    'A exceção resiste à alteração do contrato.')

  // ══ FECHO ═══════════════════════════════════════════════════════════════
  await cartao('fechaTestes', 'Como isto foi verificado', [
    '<b style="color:#fff">concorrência</b> · <b style="color:#fff">royalty</b> (18) · <b style="color:#fff">listas</b> (12) · <b style="color:#fff">reinicialização</b> (46)',
  ], 'npm run test:e2e — sobre um banco novo a cada execução')
  await cartao('fechaDeploy', 'Para entrar no ar', [
    '1. Atualizar o código e <b style="color:#fff">republicar a interface</b>.',
    '2. Reiniciar o processo.',
    '3. Pedir a todos que fechem a aba e entrem de novo.',
  ], 'Uma aba aberta desde antes ainda grava do jeito antigo.')

  console.log('roteiro concluído · ' + Math.round(agora()) + ' s')
} catch (e) {
  console.log('ERRO no roteiro: ' + e.message)
  try { await pg.screenshot({ path: join(OUT, 'falha.png') })
    console.log((await pg.locator('body').innerText()).slice(0, 600)) } catch (e2) { /* nada a fotografar */ }
}

const video = pg.video()
await ctx.close()
await br.close()

// ── Montagem: vídeo + narração posicionada na linha do tempo ────────────────
const bruto = await video.path()
const webm = join(OUT, 'BRAVVA-Entregas-22-12.webm')
const mp4 = join(OUT, 'BRAVVA-Entregas-22-12.mp4')
if (existsSync(webm)) rmSync(webm)
renameSync(bruto, webm)
writeFileSync(join(OUT, 'trilha.json'), JSON.stringify(trilha, null, 1))

const entradas = []
const filtros = []
trilha.forEach((f, i) => {
  entradas.push('-i', AUDIO[f.id].arq)
  filtros.push(`[${i + 1}:a]adelay=${Math.max(0, Math.round(f.at * 1000))}:all=1[a${i}]`)
})
const mistura = filtros.length
  ? filtros.join(';') + ';' + trilha.map((_, i) => `[a${i}]`).join('')
    + `amix=inputs=${trilha.length}:normalize=0:dropout_transition=0[a]`
  : ''

const args = ['-y', '-i', webm, ...entradas]
if (mistura) args.push('-filter_complex', mistura, '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '128k')
else args.push('-map', '0:v')
args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', '-r', '24', mp4)
execFileSync('ffmpeg', args, { stdio: 'ignore' })
rmSync(TMP, { recursive: true, force: true })

const total = dur(mp4)
console.log('mp4 : ' + mp4)
console.log('      ' + Math.floor(total / 60) + 'min' + String(Math.round(total % 60)).padStart(2, '0')
  + ' · ' + trilha.length + ' falas narradas')
