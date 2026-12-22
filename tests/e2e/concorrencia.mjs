// Duas pessoas usando a plataforma ao mesmo tempo não podem apagar o trabalho
// uma da outra. Era o que acontecia quando o navegador gravava o estado
// inteiro: a foto recém-anexada e o usuário recém-cadastrado sumiam assim que
// outra pessoa salvava qualquer coisa.
//
// Aqui cada "navegador" manda só o que mudou nele, como o cliente faz.
const B = 'http://localhost:3344';
const get = async () => (await (await fetch(B + '/api/state')).json());
const merge = async (d) => (await fetch(B + '/api/state/merge', { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json();

// reproduz o cálculo de diferença que o cliente faz
const COLS = ['fornecedores', 'contratos', 'produtos', 'revendas', 'pedidos',
  'cotacoes', 'faturamentos', 'usuarios', 'inventarios', 'categorias'];
const base = (s) => { const b = {}; COLS.forEach((k) => { const m = {};
  (s[k] || []).forEach((o) => { m[String(o.id)] = JSON.stringify(o); }); b[k] = m; });
  b.auditoria = (s.auditoria || []).length; return b; };
const delta = (b, s) => { const d = { colecoes: {} };
  COLS.forEach((k) => { const antes = b[k] || {}; const gravar = []; const vistos = {};
    (s[k] || []).forEach((o) => { const id = String(o.id), txt = JSON.stringify(o);
      vistos[id] = txt; if (antes[id] !== txt) gravar.push(o); });
    const remover = Object.keys(antes).filter((id) => vistos[id] === undefined)
      .map((id) => /^\d+$/.test(id) ? +id : id);
    if (gravar.length || remover.length) d.colecoes[k] = { gravar, remover }; });
  const aud = s.auditoria || []; if (aud.length > b.auditoria) d.auditoria = aud.slice(0, aud.length - b.auditoria);
  return d; };

const ok = (c, m) => console.log((c ? '  OK  ' : '  XX  ') + m);
let falhas = 0;
const chk = (c, m) => { if (!c) falhas++; ok(c, m); };

// ── A e B abrem a plataforma ao mesmo tempo ──────────────────────────────
const sA = await get(), bA = base(sA);
const sB = await get(), bB = base(sB);
const prodId = sA.produtos[0].id;
const nFotos = (sA.produtos[0].fotos || []).length;

// B anexa uma foto
sB.produtos = sB.produtos.map((p) => p.id !== prodId ? p
  : { ...p, fotos: [...(p.fotos || []), '/api/anexos/ax-foto-nova'] });
await merge(delta(bB, sB));
chk((await get()).produtos.find((p) => p.id === prodId).fotos.length === nFotos + 1,
  'B anexa a foto e ela é gravada');

// B cadastra um usuário de revenda
const sB2 = await get(), bB2 = base(sB2);
sB2.usuarios = [...sB2.usuarios, { id: Math.max(...sB2.usuarios.map((u) => u.id)) + 1,
  nome: 'Revenda Nova', email: 'nova@revenda.com.br', papel: 'revenda', fornecedorId: null,
  revendaId: 1, revendaIds: [1], ativo: true, permissoes: {}, ultimoAcesso: null,
  criadoEm: '22/12/2026', enviosAcesso: [] }];
await merge(delta(bB2, sB2));
const nUsr = (await get()).usuarios.length;
chk(nUsr === sA.usuarios.length + 1, 'B cadastra o usuário de revenda e ele é gravado');

// ── A, com a página aberta desde antes, salva outra coisa ────────────────
sA.revendas = sA.revendas.map((r, i) => i === 0 ? { ...r, telefone: '(24) 0000-0000' } : r);
sA.fornecedores = sA.fornecedores.map((f, i) => i === 0 ? { ...f, cidade: 'Nova Friburgo/RJ' } : f);
await merge(delta(bA, sA));

const fim = await get();
chk(fim.produtos.find((p) => p.id === prodId).fotos.length === nFotos + 1,
  'depois de A salvar, a foto de B continua lá');
chk(fim.usuarios.length === nUsr, 'depois de A salvar, o usuário de B continua lá');
chk(fim.revendas[0].telefone === '(24) 0000-0000', 'a alteração de A foi gravada');
chk(fim.fornecedores[0].cidade === 'Nova Friburgo/RJ', 'a outra alteração de A também');

// ── Remoção continua funcionando ─────────────────────────────────────────
const sC = await get(), bC = base(sC);
const alvo = sC.usuarios[sC.usuarios.length - 1].id;
sC.usuarios = sC.usuarios.filter((u) => u.id !== alvo);
await merge(delta(bC, sC));
chk((await get()).usuarios.every((u) => u.id !== alvo), 'remover um registro continua removendo');

// ── Sequências não andam para trás ───────────────────────────────────────
const sD = await get();
await merge({ seq: { ...sD.seq, ped: 1 } });
chk((await get()).seq.ped === sD.seq.ped, 'um navegador antigo não faz a numeração retroceder');

console.log('\nfalhas: ' + falhas);
process.exit(falhas ? 1 : 0);
