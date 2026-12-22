import { query, withTx } from './db.js'

// The 10 persistent collections that make up the application state.
// For each array collection we describe how to derive the typed scalar columns
// from the full entity object; the entity itself is always stored losslessly in
// the `data` JSONB column and is what we read back.

const ARRAY_TABLES = [
  {
    name: 'fornecedores',
    columns: ['id', 'ord', 'nome', 'cnpj', 'cidade', 'contato', 'ativo', 'data'],
    row: (o, i) => [o.id, i, o.nome, o.cnpj, o.cidade, o.contato, o.ativo, o],
  },
  {
    name: 'contratos',
    columns: ['id', 'ord', 'fornecedor_id', 'numero', 'royalty', 'inicio', 'fim', 'vigente', 'data'],
    row: (o, i) => [o.id, i, o.fornecedorId, o.numero, o.royalty, o.inicio, o.fim, o.vigente, o],
  },
  {
    name: 'produtos',
    columns: ['id', 'ord', 'codigo', 'descricao', 'unidade', 'preco', 'fornecedor_id', 'ativo', 'data'],
    row: (o, i) => [o.id, i, o.codigo, o.descricao, o.unidade, o.preco, o.fornecedorId, o.ativo, o],
  },
  {
    name: 'revendas',
    columns: ['id', 'ord', 'nome', 'cnpj', 'cidade', 'ativo', 'email', 'data'],
    row: (o, i) => [o.id, i, o.nome, o.cnpj, o.cidade, o.ativo, o.email, o],
  },
  {
    name: 'pedidos',
    idSql: 'text',
    columns: ['id', 'ord', 'revenda_id', 'fornecedor_id', 'cotacao_id', 'total', 'status', 'data_criacao', 'data'],
    row: (o, i) => [o.id, i, o.revendaId, o.fornecedorId, o.cotacaoId, o.total, o.status, o.data, o],
  },
  {
    name: 'cotacoes',
    idSql: 'text',
    columns: ['id', 'ord', 'pedido_id', 'prazo', 'status', 'vencedor_id', 'data'],
    row: (o, i) => [o.id, i, o.pedidoId, o.prazo, o.status, o.vencedorId, o],
  },
  {
    name: 'faturamentos',
    idSql: 'text',
    columns: ['id', 'ord', 'pedido_id', 'fornecedor_id', 'revenda_id', 'valor', 'competencia', 'royalty_pct', 'royalty_valor', 'data'],
    row: (o, i) => [o.id, i, o.pedidoId, o.fornecedorId, o.revendaId, o.valor, o.competencia, o.royaltyPct, o.royaltyValor, o],
  },
  {
    name: 'inventarios',
    columns: ['id', 'ord', 'data_lanc', 'usuario', 'data'],
    row: (o, i) => [o.id, i, o.data, o.usuario, o],
  },
  {
    name: 'usuarios',
    columns: ['id', 'ord', 'nome', 'email', 'papel', 'ativo', 'data'],
    row: (o, i) => [o.id, i, o.nome, o.email, o.papel, o.ativo, o],
  },
  {
    name: 'categorias',
    columns: ['id', 'ord', 'nome', 'ativo', 'data'],
    row: (o, i) => [o.id, i, o.nome, o.ativo, o],
  },
]

const ARRAY_KEYS = ARRAY_TABLES.map((t) => t.name)

// ── Credenciais ficam no servidor ────────────────────────────────────────────
// O hash da senha e o controle de tentativas nunca são entregues ao navegador,
// e o cliente também não consegue sobrescrevê-los pelo PUT /api/state: quem
// manda neles são os endpoints de autenticação.
const CAMPOS_SECRETOS = ['senhaHash', 'bloqLogin']

function semSegredo(u) {
  const limpo = { ...u }
  for (const k of CAMPOS_SECRETOS) delete limpo[k]
  // o cliente precisa saber se há senha definida e se a troca é obrigatória —
  // nenhum dos dois revela a senha
  limpo.temSenha = !!u.senhaHash
  limpo.trocarSenha = !!u.trocarSenha
  limpo.bloqueadoAte = (u.bloqLogin && u.bloqLogin.ate) || null
  return limpo
}

function insertSql(table, columns) {
  const cols = columns.join(', ')
  const params = columns.map((_, i) => `$${i + 1}`).join(', ')
  return `INSERT INTO ${table} (${cols}) VALUES (${params})`
}

// ---- Read the whole application state back into the shape the client uses ----
export async function loadState() {
  const state = {}

  const seq = await query('SELECT ped, cot, forn, prod, rev, ctr, nf FROM app_seq WHERE id = 1')
  state.seq = seq.rows[0] || { ped: 1, cot: 1, forn: 1, prod: 1, rev: 1, ctr: 1, nf: 1 }

  for (const key of ARRAY_KEYS) {
    const res = await query(`SELECT data FROM ${key} ORDER BY ord`)
    state[key] = key === 'usuarios' ? res.rows.map((r) => semSegredo(r.data)) : res.rows.map((r) => r.data)
  }

  const pg = await query('SELECT chave, data FROM pagamentos')
  state.pagamentos = {}
  for (const r of pg.rows) state.pagamentos[r.chave] = r.data

  const aud = await query('SELECT data FROM auditoria ORDER BY ord')
  state.auditoria = aud.rows.map((r) => r.data)

  // Configuração de e-mail (SMTP) — só inclui se já existir uma linha, para não
  // sobrescrever os padrões do cliente na primeira carga.
  const ce = await query('SELECT data FROM config_email WHERE id = 1')
  if (ce.rows[0]) state.configEmail = ce.rows[0].data

  // Configurações gerais da plataforma (flags administrativas) — idem.
  const cp = await query('SELECT data FROM config_plataforma WHERE id = 1')
  if (cp.rows[0]) state.configPlataforma = cp.rows[0].data

  return state
}

// ---- Replace the whole application state transactionally ----
export async function saveState(state) {
  await withTx(async (client) => {
    if (state.seq) {
      const s = state.seq
      await client.query(
        `INSERT INTO app_seq (id, ped, cot, forn, prod, rev, ctr, nf)
         VALUES (1, $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           ped = EXCLUDED.ped, cot = EXCLUDED.cot, forn = EXCLUDED.forn,
           prod = EXCLUDED.prod, rev = EXCLUDED.rev, ctr = EXCLUDED.ctr, nf = EXCLUDED.nf`,
        [s.ped, s.cot, s.forn, s.prod, s.rev, s.ctr, s.nf]
      )
    }

    for (const t of ARRAY_TABLES) {
      let list = state[t.name]
      if (!Array.isArray(list)) continue
      // Usuários: o que vem do navegador não carrega (nem pode alterar) hash de
      // senha e bloqueio. O que já está gravado é mantido; usuário novo entra
      // sem senha e só passa a ter uma pelos endpoints de autenticação.
      if (t.name === 'usuarios') {
        const atuais = new Map((await client.query('SELECT id, data FROM usuarios')).rows
          .map((r) => [String(r.id), r.data || {}]))
        list = list.map((u) => {
          const antigo = atuais.get(String(u.id)) || {}
          const novo = { ...u }
          for (const k of CAMPOS_SECRETOS) delete novo[k]
          delete novo.temSenha; delete novo.bloqueadoAte
          if (antigo.senhaHash) novo.senhaHash = antigo.senhaHash
          if (antigo.bloqLogin) novo.bloqLogin = antigo.bloqLogin
          // a obrigatoriedade de trocar a senha é decidida no servidor
          novo.trocarSenha = antigo.senhaHash ? !!antigo.trocarSenha : true
          return novo
        })
      }
      await client.query(`DELETE FROM ${t.name}`)
      const sql = insertSql(t.name, t.columns)
      for (let i = 0; i < list.length; i++) {
        await client.query(sql, t.row(list[i], i))
      }
    }

    if (state.pagamentos && typeof state.pagamentos === 'object') {
      await client.query('DELETE FROM pagamentos')
      const sql = insertSql('pagamentos', ['chave', 'status', 'valor', 'data'])
      for (const [chave, v] of Object.entries(state.pagamentos)) {
        await client.query(sql, [chave, v && v.status, v && v.valor != null ? v.valor : null, v])
      }
    }

    if (Array.isArray(state.auditoria)) {
      await client.query('DELETE FROM auditoria')
      const sql = insertSql('auditoria', ['ord', 'quando', 'usuario', 'acao', 'detalhe', 'data'])
      for (let i = 0; i < state.auditoria.length; i++) {
        const a = state.auditoria[i]
        await client.query(sql, [i, a.quando, a.usuario, a.acao, a.detalhe, a])
      }
    }

    if (state.configEmail && typeof state.configEmail === 'object') {
      await client.query(
        `INSERT INTO config_email (id, data) VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
        [state.configEmail]
      )
    }

    if (state.configPlataforma && typeof state.configPlataforma === 'object') {
      await client.query(
        `INSERT INTO config_plataforma (id, data) VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
        [state.configPlataforma]
      )
    }
  })
}

// ---- Gravação por diferença (o caminho normal do aplicativo) ----
//
// O `saveState` acima substitui o estado inteiro: apaga cada tabela e regrava
// o que o navegador mandou. Isso faz o último a salvar apagar o trabalho de
// quem salvou antes — a foto que um usuário acabou de anexar, o usuário que
// outro acabou de cadastrar. Era a causa de registros "sumindo".
//
// Aqui o navegador manda só o que mudou na sessão dele: as linhas a gravar e
// os ids a remover. O que ele não citou não é tocado, então duas pessoas
// trabalhando ao mesmo tempo não se apagam.
function tabelaPorNome(nome) {
  return ARRAY_TABLES.find((t) => t.name === nome)
}

export async function mergeState(delta) {
  const aplicado = {}
  await withTx(async (client) => {
    // Sequências: cada contador só anda para a frente. Um navegador com a
    // página aberta há horas não pode fazer a numeração retroceder e repetir
    // um número de pedido já usado.
    if (delta.seq && typeof delta.seq === 'object') {
      const campos = ['ped', 'cot', 'forn', 'prod', 'rev', 'ctr', 'nf']
      const atual = (await client.query('SELECT * FROM app_seq WHERE id = 1')).rows[0]
      const vals = campos.map((c) => Math.max(Number(delta.seq[c]) || 1, (atual && Number(atual[c])) || 1))
      await client.query(
        `INSERT INTO app_seq (id, ped, cot, forn, prod, rev, ctr, nf)
         VALUES (1, $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           ped = EXCLUDED.ped, cot = EXCLUDED.cot, forn = EXCLUDED.forn,
           prod = EXCLUDED.prod, rev = EXCLUDED.rev, ctr = EXCLUDED.ctr, nf = EXCLUDED.nf`,
        vals
      )
    }

    for (const [nome, mudanca] of Object.entries(delta.colecoes || {})) {
      const t = tabelaPorNome(nome)
      if (!t || !mudanca || typeof mudanca !== 'object') continue
      let gravar = Array.isArray(mudanca.gravar) ? mudanca.gravar : []
      const remover = Array.isArray(mudanca.remover) ? mudanca.remover : []

      // Credenciais continuam sendo assunto do servidor, como no saveState.
      if (nome === 'usuarios' && gravar.length) {
        const ids = gravar.map((u) => u.id)
        const atuais = new Map((await client.query(
          `SELECT id, data FROM usuarios WHERE id = ANY($1::int[])`, [ids])).rows
          .map((r) => [String(r.id), r.data || {}]))
        gravar = gravar.map((u) => {
          const antigo = atuais.get(String(u.id)) || {}
          const novo = { ...u }
          for (const k of CAMPOS_SECRETOS) delete novo[k]
          delete novo.temSenha; delete novo.bloqueadoAte
          if (antigo.senhaHash) novo.senhaHash = antigo.senhaHash
          if (antigo.bloqLogin) novo.bloqLogin = antigo.bloqLogin
          novo.trocarSenha = antigo.senhaHash ? !!antigo.trocarSenha : true
          return novo
        })
      }

      if (remover.length) {
        await client.query(`DELETE FROM ${nome} WHERE id = ANY($1::${t.idSql || 'int'}[])`, [remover])
      }
      if (gravar.length) {
        // `ord` mantém a ordem do array como o aplicativo a usa. Linha já
        // existente conserva a sua; linha nova entra no fim.
        const ordAtual = new Map((await client.query(`SELECT id, ord FROM ${nome}`)).rows
          .map((r) => [String(r.id), r.ord]))
        let proximo = ordAtual.size ? Math.max(...ordAtual.values()) + 1 : 0
        const cols = t.columns
        const set = cols.filter((c) => c !== 'id').map((c) => `${c} = EXCLUDED.${c}`).join(', ')
        const sql = `${insertSql(nome, cols)} ON CONFLICT (id) DO UPDATE SET ${set}`
        for (const item of gravar) {
          const ord = ordAtual.has(String(item.id)) ? ordAtual.get(String(item.id)) : proximo++
          await client.query(sql, t.row(item, ord))
        }
      }
      aplicado[nome] = { gravadas: gravar.length, removidas: remover.length }
    }

    // Pagamentos: mapa por chave, mesma regra.
    if (delta.pagamentos && typeof delta.pagamentos === 'object') {
      const { gravar = {}, remover = [] } = delta.pagamentos
      if (remover.length) await client.query('DELETE FROM pagamentos WHERE chave = ANY($1::text[])', [remover])
      const sql = `${insertSql('pagamentos', ['chave', 'status', 'valor', 'data'])}
        ON CONFLICT (chave) DO UPDATE SET status = EXCLUDED.status, valor = EXCLUDED.valor, data = EXCLUDED.data`
      for (const [chave, v] of Object.entries(gravar)) {
        await client.query(sql, [chave, v && v.status, v && v.valor != null ? v.valor : null, v])
      }
      aplicado.pagamentos = { gravadas: Object.keys(gravar).length, removidas: remover.length }
    }

    // Auditoria só cresce, e `ord` menor é mais recente: entrada nova recebe
    // um ord abaixo do menor que existe, sem renumerar o histórico inteiro.
    if (Array.isArray(delta.auditoria) && delta.auditoria.length) {
      const min = (await client.query('SELECT COALESCE(MIN(ord), 0) AS n FROM auditoria')).rows[0].n
      const sql = insertSql('auditoria', ['ord', 'quando', 'usuario', 'acao', 'detalhe', 'data'])
      let ord = Number(min) - 1
      // o cliente manda da mais recente para a mais antiga
      for (const a of delta.auditoria) {
        await client.query(sql, [ord--, a.quando, a.usuario, a.acao, a.detalhe, a])
      }
      aplicado.auditoria = { gravadas: delta.auditoria.length, removidas: 0 }
    }

    for (const [chave, tabela] of [['configEmail', 'config_email'], ['configPlataforma', 'config_plataforma']]) {
      if (delta[chave] && typeof delta[chave] === 'object') {
        await client.query(
          `INSERT INTO ${tabela} (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
          [delta[chave]]
        )
        aplicado[chave] = { gravadas: 1, removidas: 0 }
      }
    }
  })
  return aplicado
}

// Configuração de e-mail atual (usada pelo envio via SMTP quando o cliente não
// manda a config no corpo da requisição).
export async function loadConfigEmail() {
  const res = await query('SELECT data FROM config_email WHERE id = 1')
  return res.rows[0] ? res.rows[0].data : null
}

export async function loadConfigPlataforma() {
  const res = await query('SELECT data FROM config_plataforma WHERE id = 1')
  return res.rows[0] ? res.rows[0].data : null
}

// ---- Anexos (documentos fiscais do faturamento) ----
// Gravados uma única vez (imutáveis) e lidos por id; `dados` é base64.
export async function saveAnexo({ id, nome, tipo, tamanho, criadoEm, dados }) {
  await query(
    `INSERT INTO anexos (id, nome, tipo, tamanho, criado_em, dados)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    [id, nome, tipo, tamanho, criadoEm, dados]
  )
}

export async function loadAnexo(id) {
  const res = await query('SELECT id, nome, tipo, tamanho, criado_em, dados FROM anexos WHERE id = $1', [id])
  return res.rows[0] || null
}

// ---- Credenciais (uso exclusivo dos endpoints de autenticação) ----
// Estas são as únicas funções que enxergam `senhaHash`/`bloqLogin`.
export async function lerUsuarioPorEmail(email) {
  const alvo = String(email || '').trim().toLowerCase()
  if (!alvo) return null
  const res = await query('SELECT data FROM usuarios WHERE lower(email) = $1', [alvo])
  return res.rows[0] ? res.rows[0].data : null
}

export async function lerUsuarioPorId(id) {
  const res = await query('SELECT data FROM usuarios WHERE id = $1', [id])
  return res.rows[0] ? res.rows[0].data : null
}

// Grava apenas os campos indicados do usuário, sem tocar no resto do estado.
export async function atualizarUsuario(id, patch) {
  const atual = await lerUsuarioPorId(id)
  if (!atual) return null
  const novo = { ...atual, ...patch }
  await query('UPDATE usuarios SET data = $2, ativo = $3 WHERE id = $1', [id, novo, !!novo.ativo])
  return novo
}

// ---- Reinicialização de dados (Configurações Técnicas › Zerar ambiente) ----
//
// Apagar é operação de banco, não de tela: o cliente não manda um estado vazio
// (isso correria com outra sessão gravando e deixaria anexos órfãos). Aqui cada
// alvo vira um DELETE, tudo numa transação só, e o que depende cai junto.
//
// `arrasta` são as tabelas que não fazem sentido sobreviver ao alvo: contrato
// sem fornecedor, anexo sem faturamento.
const ALVOS_RESET = {
  pedidos: { rotulo: 'Pedidos', tabelas: ['pedidos'] },
  cotacoes: { rotulo: 'Cotações e propostas', tabelas: ['cotacoes'] },
  faturamentos: { rotulo: 'Faturamentos', tabelas: ['faturamentos'], arrasta: ['anexos'] },
  pagamentos: { rotulo: 'Pagamentos de royalties', tabelas: ['pagamentos'] },
  inventarios: { rotulo: 'Inventários de estoque', tabelas: ['inventarios'] },
  auditoria: { rotulo: 'Trilha de auditoria', tabelas: ['auditoria'] },
  produtos: { rotulo: 'Produtos homologados', tabelas: ['produtos'] },
  categorias: { rotulo: 'Categorias de produtos', tabelas: ['categorias'] },
  fornecedores: { rotulo: 'Fornecedores', tabelas: ['fornecedores'], arrasta: ['contratos'] },
  revendas: { rotulo: 'Revendas', tabelas: ['revendas'] },
  usuarios: { rotulo: 'Usuários', tabelas: [] }, // tratado à parte: preserva quem executa
  configEmail: { rotulo: 'Configuração de e-mail', tabelas: ['config_email'] },
  configPlataforma: { rotulo: 'Configurações da plataforma', tabelas: ['config_plataforma'] },
}

export const ALVOS_RESET_VALIDOS = Object.keys(ALVOS_RESET)

async function contar(client, tabela) {
  const r = await client.query(`SELECT COUNT(*)::int AS n FROM ${tabela}`)
  return r.rows[0].n
}

// Apaga os alvos pedidos. `preservarUsuarioId` nunca é removido — a plataforma
// não pode ficar sem ninguém que entre nela.
export async function resetarDados({ alvos, preservarUsuarioId, zerarSequencias, registro }) {
  const apagados = {}
  await withTx(async (client) => {
    for (const alvo of alvos) {
      const def = ALVOS_RESET[alvo]
      if (!def) continue
      let n = 0
      for (const t of [...def.tabelas, ...(def.arrasta || [])]) {
        n += await contar(client, t)
        await client.query(`DELETE FROM ${t}`)
      }
      if (alvo === 'usuarios') {
        n = await contar(client, 'usuarios')
        await client.query('DELETE FROM usuarios WHERE id <> $1', [preservarUsuarioId])
        n -= await contar(client, 'usuarios')
      }
      apagados[alvo] = n
    }

    if (zerarSequencias) {
      await client.query(
        `INSERT INTO app_seq (id, ped, cot, forn, prod, rev, ctr, nf)
         VALUES (1, 1, 1, 1, 1, 1, 1, 1)
         ON CONFLICT (id) DO UPDATE SET
           ped = 1, cot = 1, forn = 1, prod = 1, rev = 1, ctr = 1, nf = 1`
      )
    }

    // A trilha recomeça com o próprio apagamento: zerar a auditoria não pode
    // apagar o registro de quem zerou. `ord` 0 é a entrada mais recente, então
    // o registro entra na frente e o resto é renumerado.
    if (registro) {
      const antigas = (await client.query('SELECT data FROM auditoria ORDER BY ord')).rows.map((r) => r.data)
      await client.query('DELETE FROM auditoria')
      const linhas = [registro, ...antigas]
      for (let i = 0; i < linhas.length; i++) {
        const a = linhas[i]
        await client.query(
          'INSERT INTO auditoria (ord, quando, usuario, acao, detalhe, data) VALUES ($1, $2, $3, $4, $5, $6)',
          [i, a.quando, a.usuario, a.acao, a.detalhe, a]
        )
      }
    }

    // Marca o banco como já inicializado: sem isso, a carga inicial voltaria a
    // semear os dados de demonstração na próxima subida do servidor, e o
    // ambiente zerado duraria até o primeiro restart.
    await client.query(
      `INSERT INTO app_meta (chave, valor) VALUES ('inicializado', 'true'::jsonb)
       ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`
    )
  })
  return apagados
}

// O banco já passou por carga inicial (ou por uma reinicialização deliberada)?
export async function jaInicializado() {
  try {
    const r = await query("SELECT valor FROM app_meta WHERE chave = 'inicializado'")
    return r.rows.length > 0
  } catch { return false }
}

export async function marcarInicializado() {
  await query(
    `INSERT INTO app_meta (chave, valor) VALUES ('inicializado', 'true'::jsonb)
     ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`
  )
}

export async function isEmpty() {
  const res = await query('SELECT COUNT(*)::int AS n FROM fornecedores')
  return res.rows[0].n === 0
}

// Single collection reads for the REST resource endpoints.
export async function loadCollection(key) {
  if (key === 'auditoria') {
    const res = await query('SELECT data FROM auditoria ORDER BY ord')
    return res.rows.map((r) => r.data)
  }
  if (key === 'pagamentos') {
    const res = await query('SELECT chave, data FROM pagamentos')
    const out = {}
    for (const r of res.rows) out[r.chave] = r.data
    return out
  }
  if (!ARRAY_KEYS.includes(key)) return null
  const res = await query(`SELECT data FROM ${key} ORDER BY ord`)
  if (key === 'usuarios') return res.rows.map((r) => semSegredo(r.data))
  return res.rows.map((r) => r.data)
}

export const COLLECTION_KEYS = [...ARRAY_KEYS, 'pagamentos', 'auditoria']
