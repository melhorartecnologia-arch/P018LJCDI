// Relatório das entregas de 22/12/2026, com uma evidência por item. PNG + PDF.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const DIR = resolve(here, '../evidencias/lote-22-12')
const GOLD = '#B38335', DARK = '#272525', VERDE = '#2f6b39', VERM = '#a33a2b'
const img = (f) => `data:image/png;base64,${readFileSync(resolve(DIR, f)).toString('base64')}`
const D = JSON.parse(readFileSync(resolve(DIR, 'dados.json'), 'utf8'))
const LOGO = 'data:image/png;base64,' +
  readFileSync(resolve(here, '../../web/public/img/logo-bravva-selo.png')).toString('base64')
// recortes têm proporções muito diferentes; cada um ganha a altura que o deixa legível
const ALTURA = { '03a-login.png': 430, '03b-cabecalho.png': 90,
  '02d-negociacao.png': 360, '02e-cartao-negociado.png': 150,
  '05a-fornecedores.png': 250, '05b-revendas.png': 250 }
const br$ = (v) => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pc = (v) => String(v).replace('.', ',') + '%'

const ITENS = [
  { n: '01', t: 'Registros sumindo quando duas pessoas usam a plataforma',
    pedido: 'As fotos adicionadas por um usuário não apareciam para os outros, e usuários de revenda recém-cadastrados desapareciam.',
    feito: `Os dois relatos eram <b>o mesmo defeito</b>. O navegador gravava o <b>estado inteiro</b> a cada alteração e o servidor apagava cada tabela para regravar o que recebeu: quem salvasse por último apagava tudo o que outra pessoa tivesse cadastrado desde que a página dela foi aberta — não só fotos e usuários, mas qualquer dado. Agora o navegador manda <b>só o que mudou na sessão dele</b> e o servidor não toca no que não foi citado.`,
    prova: 'prova-01',
    fotos: [['01a-usuario-sobreviveu.png', 'cheia', 'O usuário de revenda cadastrado numa sessão continua na lista depois de outra sessão salvar.']] },

  { n: '02', t: 'Royalty pela vigência do contrato, com reprocessamento',
    pedido: 'O percentual deve respeitar as datas de vigência e, se for alterado, as transações ocorridas dentro da vigência devem ser reprocessadas por completo.',
    feito: `O percentual passou a sair do contrato que vale <b>na data da transação</b>, não do contrato "atual": uma nota de julho é regida pelo contrato que valia em julho. Alterar o percentual <b>reprocessa toda a vigência</b>, grava em cada faturamento de quanto para quanto mudou e por quê, e avisa quando a competência já estava quitada — pagamento recebido não é apagado em silêncio.`,
    prova: 'prova-02',
    fotos: [['02b-reprocessamento.png', 'cheia', 'Ao salvar o novo percentual, a plataforma informa quantos faturamentos da vigência foram recalculados e a diferença.']] },

  { n: '03', t: 'Royalty negociado por venda',
    pedido: 'O royalty pode ser negociado por venda; neste caso é informado pela Loja Cidade Imperial e prevalece sobre o contrato.',
    feito: `O pedido ganhou o cartão <b>"Royalty desta venda"</b>. Sem negociação, ele mostra qual contrato rege a venda e o percentual. A Loja pode informar um percentual só para aquela venda, com <b>justificativa obrigatória</b>: ele prevalece sobre o contrato, recalcula o faturamento daquele pedido na hora e <b>não é alcançado</b> por alterações posteriores de contrato. Removida a negociação, a venda volta ao contrato.`,
    prova: 'prova-03',
    fotos: [['02e-cartao-negociado.png', 'O cartão depois da negociação: percentual, justificativa, quem informou e quando.'],
            ['02d-negociacao.png', 'A janela de negociação deixa explícito que o percentual vale só para aquela venda.']] },

  { n: '04', t: 'Logo BRAVVA em toda a aplicação',
    pedido: 'O logo da aplicação como um todo deve ser alterado para o da BRAVVA.',
    feito: 'O selo anterior era desenhado em CSS. Entrou o logo BRAVVA na tela de entrada, no cabeçalho de todas as telas, no documento do Pedido de Compra, no documento de cobrança de royalty e no topo dos e-mails. <b>Os nomes continuam como estavam</b> — "Loja Cidade Imperial" segue designando o papel de quem compra do fornecedor.',
    fotos: [['03a-login.png', 'A tela de entrada.'],
            ['03b-cabecalho.png', 'O cabeçalho, presente em todas as telas.']] },

  { n: '05', t: 'Quantidade digitável no catálogo',
    pedido: 'No catálogo de pedidos, permitir digitar a quantidade a quem está montando o carrinho.',
    feito: 'Cada produto do catálogo passou a ter um campo de quantidade. Para pedir 120 unidades ninguém precisa mais clicar 120 vezes no "+". Os botões + e − continuam valendo a partir do que foi digitado, o campo aceita apenas dígitos e zerá-lo tira o item do pedido.',
    prova: 'prova-05',
    fotos: [['04a-catalogo-quantidade.png', 'cheia', 'Quantidades digitadas direto nos cartões; o rodapé soma o pedido.']] },

  { n: '06', t: 'Fornecedores e revendas em ordem alfabética',
    pedido: 'As listas de fornecedores e revendas devem estar sempre em ordem alfabética.',
    feito: 'A ordenação foi aplicada <b>na origem</b> de onde todas as telas derivam suas listas. Vale para as tabelas, os seletores, as faixas de seleção, o De/Para, as exportações — e para as telas que ainda vierem. Ignora maiúscula e acento, como o usuário lê.',
    prova: 'prova-06',
    fotos: [['05a-fornecedores.png', 'A lista de fornecedores.'],
            ['05b-revendas.png', 'A lista de revendas.']] },
]

const PROVAS = {
  'prova-01': `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div style="background:#fdf2f0;border:1px solid #e7c4bc;border-radius:11px;padding:14px 16px">
        <div style="font-size:11.5px;font-weight:700;letter-spacing:.07em;color:${VERM};margin-bottom:8px">ANTES — O DEFEITO, REPRODUZIDO</div>
        ${[['Base inicial', `${D.antes.inicio} usuários · ${D.antes.fotosDepoisDeB - 1} foto`],
           ['Usuário B cadastra e anexa', `${D.antes.depoisDeB} usuários · ${D.antes.fotosDepoisDeB} foto`],
           ['Usuário A salva outra coisa', `${D.antes.depoisDeA} usuários · ${D.antes.fotosDepoisDeA} foto`]]
          .map(([k, v], i) => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:5px 0;${i < 2 ? 'border-bottom:1px solid #f3dcd7' : ''}">
            <span style="color:#6b6459">${k}</span><b style="white-space:nowrap">${v}</b></div>`).join('')}
        <div style="font-size:12px;font-weight:700;color:${VERM};margin-top:9px">O cadastro e a foto de B foram apagados.</div>
      </div>
      <div style="background:#f4f9f4;border:1px solid #cfe0d1;border-radius:11px;padding:14px 16px">
        <div style="font-size:11.5px;font-weight:700;letter-spacing:.07em;color:${VERDE};margin-bottom:8px">DEPOIS — MESMO CENÁRIO, CORRIGIDO</div>
        ${[['Base inicial', `${D.depois.inicio} usuários · ${D.depois.fotosDepoisDeB - 1} foto`],
           ['Usuário B cadastra e anexa', `${D.depois.depoisDeB} usuários · ${D.depois.fotosDepoisDeB} foto`],
           ['Usuário A salva outra coisa', `${D.depois.depoisDeA} usuários · ${D.depois.fotosDepoisDeA} foto`]]
          .map(([k, v], i) => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:5px 0;${i < 2 ? 'border-bottom:1px solid #dcebdd' : ''}">
            <span style="color:#6b6459">${k}</span><b style="white-space:nowrap">${v}</b></div>`).join('')}
        <div style="font-size:12px;font-weight:700;color:${VERDE};margin-top:9px">Tudo preservado — e a alteração de A também foi gravada.</div>
      </div>
    </div>`,
  'prova-02': `
    <div style="background:#faf7f0;border:1px solid #e8e1d2;border-radius:11px;padding:14px 16px;font-size:12.5px;line-height:1.7">
      Contrato <b>${D.ctr.numero}</b>, vigente de ${D.ctr.inicio} a ${D.ctr.fim}, a ${pc(D.ctr.pct)}.<br>
      Faturamento <b>${D.nf.id}</b>, de ${D.nf.data}, no valor de ${br$(D.nf.valor)} — royalty de ${pc(D.nf.pct)} = <b>${br$(D.nf.roy)}</b>.<br>
      O percentual do contrato é alterado para ${pc(D.repro.pct)} → o faturamento <b>dentro da vigência</b> passa a ${pc(D.repro.pct)} = <b>${br$(D.repro.roy)}</b>,
      com ${D.repro.hist} registro de alteração guardado nele e o reprocessamento lançado na auditoria.
    </div>`,
  'prova-03': `
    <div style="background:#faf7f0;border:1px solid #e8e1d2;border-radius:11px;padding:14px 16px;font-size:12.5px;line-height:1.7">
      Negociado <b>${pc(D.neg.pct)}</b> para a venda → o faturamento passa a <b>${br$(D.neg.roy)}</b> e fica marcado como <b>${D.neg.origem}</b>, não como contrato.<br>
      Em seguida o contrato é alterado para ${pc(D.negIntacto.contratoAgora)} e a venda negociada <b>permanece em ${pc(D.negIntacto.pct)}</b> — a exceção resiste à alteração do contrato.
    </div>`,
  'prova-05': `
    <div style="background:#faf7f0;border:1px solid #e8e1d2;border-radius:11px;padding:14px 16px;font-size:12.5px;line-height:1.7">
      Quantidades digitadas diretamente nos cartões: <b>${D.cart.a}</b> e <b>${D.cart.b}</b> unidades, sem um único clique no "+".
    </div>`,
  'prova-06': `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      ${[['Fornecedores', D.forn], ['Revendas', D.rev]].map(([t, l]) => `
        <div style="background:#faf7f0;border:1px solid #e8e1d2;border-radius:11px;padding:13px 16px">
          <div style="font-size:11.5px;font-weight:700;letter-spacing:.06em;color:#a89f90;margin-bottom:6px">${t.toUpperCase()}</div>
          ${l.map((n, i) => `<div style="font-size:12px;padding:3px 0;color:#4a453d"><span style="color:#b0a795">${i + 1}.</span> ${n}</div>`).join('')}
        </div>`).join('')}
    </div>`,
}

const html = `
<div style="width:1400px;background:#f7f4ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:${DARK}">
  <div style="background:${DARK};padding:34px 48px 30px;color:#fff">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:26px">
      <img src="${LOGO}" style="width:44px;height:44px;border-radius:11px;display:block;flex:none">
      <div>
        <div style="font-family:Georgia,serif;font-weight:700;font-size:19px;letter-spacing:.16em">BRAVVA</div>
        <div style="font-size:10.5px;letter-spacing:.16em;color:#b9b0a2;margin-top:2px">PLATAFORMA DA LOJA</div>
      </div>
      <div style="margin-left:auto;font-size:11px;font-weight:700;letter-spacing:.1em;color:#8fd39c;border:1px solid #3f5a45;background:#26332a;border-radius:7px;padding:6px 13px">6 ITENS ENTREGUES ✓</div>
    </div>
    <div style="font-size:30px;font-weight:700;line-height:1.2">Entregas de 22/12/2026 — evidências</div>
    <div style="font-size:14px;color:#b9b0a2;line-height:1.6;margin-top:10px;max-width:1000px">Cada item traz o que foi pedido, o que foi feito e a prova correspondente, capturada da aplicação em execução sobre base limpa. Os números das provas foram medidos na própria execução, não transcritos.</div>
  </div>

  <div style="padding:26px 48px 4px">
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:11px">
      ${ITENS.map((i) => `<div style="background:#fff;border:1px solid #cfe0d1;border-radius:11px;padding:12px 14px">
        <div style="font-size:11px;font-weight:700;color:#a89f90;letter-spacing:.08em">ITEM ${i.n}</div>
        <div style="font-size:12.5px;font-weight:600;line-height:1.4;margin:5px 0 8px;height:36px;overflow:hidden">${i.t}</div>
        <div style="font-size:9.5px;font-weight:700;letter-spacing:.06em;color:${VERDE}">✓ IMPLEMENTADO</div>
      </div>`).join('')}
    </div>
  </div>

  <div style="padding:18px 48px 40px">
    ${ITENS.map((i) => `
    <div style="background:#fff;border:1px solid #eae3d6;border-radius:13px;overflow:hidden;margin-bottom:22px">
      <div style="padding:17px 22px;border-bottom:1px solid #f1ece2">
        <div style="display:flex;align-items:center;gap:13px">
          <div style="width:34px;height:34px;border-radius:9px;background:#faf3e4;border:1px solid #e6cf9e;color:#8f682a;font-size:14px;font-weight:700;display:flex;align-items:center;justify-content:center;flex:none">${i.n}</div>
          <div style="font-size:16px;font-weight:700;flex:1">${i.t}</div>
          <span style="font-size:10.5px;font-weight:700;letter-spacing:.08em;color:${VERDE};background:#e9f3ea;border:1px solid #cfe0d1;border-radius:7px;padding:4px 10px;white-space:nowrap">IMPLEMENTADO ✓</span>
        </div>
        <div style="font-size:12px;color:#8a8378;line-height:1.6;margin-top:11px;background:#faf7f0;border-left:3px solid ${GOLD};padding:8px 12px"><b style="color:#6b6459">Pedido:</b> ${i.pedido}</div>
        <div style="font-size:13px;color:#4a453d;line-height:1.65;margin-top:11px">${i.feito}</div>
        ${i.prova ? `<div style="margin-top:13px">${PROVAS[i.prova]}</div>` : ''}
      </div>
      ${i.fotos.map((ft) => { const cheia = ft[1] === 'cheia'
        const f = ft[0], leg = cheia ? ft[2] : ft[1]
        return `<div style="border-top:1px solid #f5f1e8">
        <div style="font-size:12px;color:#8a8378;line-height:1.5;padding:11px 22px 9px">${leg}</div>
        <img src="${img(f)}" style="width:100%;height:${cheia ? 430 : (ALTURA[f] || 300)}px;object-fit:${cheia ? 'cover' : 'contain'};object-position:top center;background:#f7f4ee;display:block">
      </div>` }).join('')}
    </div>`).join('')}

    <div style="background:#fff;border:1px solid #eae3d6;border-radius:13px;padding:18px 22px">
      <div style="font-size:14px;font-weight:700;margin-bottom:9px">Como isto foi verificado</div>
      <div style="font-size:12.5px;color:#6b6459;line-height:1.7">
        Quatro suítes automatizadas rodam sobre um banco novo a cada execução (<b>npm run test:e2e</b>):
        <b>concorrencia</b> (o defeito do item 01, reproduzido e corrigido), <b>royalty</b> (18 verificações),
        <b>listas</b> (12 verificações) e <b>reinicialização</b> (46 verificações). Todas verdes nesta versão.
        As telas deste documento foram capturadas por um roteiro que percorre a aplicação em execução — não são montagens.
      </div>
    </div>
  </div>

  <div style="background:${DARK};color:#9c948a;font-size:11.5px;padding:17px 48px;display:flex;justify-content:space-between">
    <span>Plataforma BRAVVA · Cervejaria Cidade Imperial · evidências de implementação</span>
    <span>Lote de 22/12/2026</span>
  </div>
</div>`

const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true })
const pg = await br.newPage({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: 1.5 })
await pg.setContent(html)
await pg.waitForTimeout(1200)
if (process.env.FATIAS) {
  await pg.setViewportSize({ width: 1400, height: 1400 })
  const alt = await pg.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0, i = 1; y < alt; y += 1400, i++) {
    await pg.evaluate((yy) => window.scrollTo(0, yy), y); await pg.waitForTimeout(250)
    await pg.screenshot({ path: resolve(DIR, 'fatia-' + String(i).padStart(2, '0') + '.png') })
  }
  await pg.evaluate(() => window.scrollTo(0, 0))
}
const pdf = resolve(here, '../Plataforma-Cidade-Imperial-Evidencias-Lote-22-12.pdf')
await pg.emulateMedia({ media: 'print' })
await pg.addStyleTag({ content: '@page{margin:0;size:1400px 1000px} img{break-inside:avoid} div{break-inside:avoid}' })
await pg.pdf({ path: pdf, width: '1400px', height: '1000px', printBackground: true })
await br.close()
console.log('PDF ok: ' + pdf)
