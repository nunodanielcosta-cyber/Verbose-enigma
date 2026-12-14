// Regras da aplicação. Funções puras (sem interface), fáceis de testar.

export const GROUPS = [
  { id: 'alimentar', label: 'Alimentar', emoji: '🍎' },
  { id: 'bebidas', label: 'Bebidas', emoji: '🥤' },
  { id: 'limpeza', label: 'Limpeza', emoji: '🧽' },
  { id: 'higiene', label: 'Higiene', emoji: '🧴' },
  { id: 'casa', label: 'Casa', emoji: '🏠' },
  { id: 'animais', label: 'Animais', emoji: '🐾' },
  { id: 'bebe', label: 'Bebé', emoji: '🍼' },
  { id: 'outros', label: 'Outros', emoji: '📦' },
];
export const groupOf = (id) => GROUPS.find((g) => g.id === id) || GROUPS[GROUPS.length - 1];

export const STORES = [
  { id: 'continente', label: 'Continente', color: '#e30613', online: true },
  { id: 'pingodoce', label: 'Pingo Doce', color: '#5aa531', online: true },
  { id: 'auchan', label: 'Auchan', color: '#e2001a', online: true },
  { id: 'mercadona', label: 'Mercadona', color: '#00a650', online: false }, // sem loja online em Portugal: só preços manuais/talão
  { id: 'lidl', label: 'Lidl', color: '#0050aa', online: false }, // sem loja online de alimentação: só preços manuais/talão
];
export const storeOf = (id) => STORES.find((s) => s.id === id) || { id, label: id, color: '#888' };

export const UNITS = ['un', 'kg', 'g', 'L', 'ml', 'pacote', 'lata', 'frasco', 'garrafa', 'caixa', 'rolo', 'saco'];
export const MEALS = [{ id: 'almoco', label: 'Almoço' }, { id: 'jantar', label: 'Jantar' }];

// ---------- Datas ----------
export const todayISO = () => toISO(new Date());
export function toISO(d) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function daysUntil(iso, from = todayISO()) {
  if (!iso) return null;
  return Math.round((new Date(iso + 'T00:00:00') - new Date(from + 'T00:00:00')) / 86400000);
}

/** Validade real: a mais próxima entre a da embalagem e a "depois de aberto". */
export function effectiveExpiry(p) {
  let exp = p.expiry || null;
  if (p.opened_at && p.open_days) {
    const opened = addDays(p.opened_at, p.open_days);
    if (!exp || opened < exp) exp = opened;
  }
  return exp;
}

export function expiryStatus(p, warnDays = 5) {
  if (!(p.qty > 0)) return null;
  // frescos que duram poucos dias (ex.: bananas, 5 dias) só avisam no último terço, senão estariam sempre "a expirar"
  if (p.shelf_days && !p.opened_at) warnDays = Math.min(warnDays, Math.max(1, Math.round(p.shelf_days / 3)));
  const d = daysUntil(effectiveExpiry(p));
  if (d === null) return null;
  if (d < 0) return { level: 'past', days: d, text: d === -1 ? 'Expirou ontem' : `Expirou há ${-d} dias` };
  if (d === 0) return { level: 'past', days: 0, text: 'Expira hoje' };
  if (d <= warnDays) return { level: 'soon', days: d, text: d === 1 ? 'Expira amanhã' : `Expira em ${d} dias` };
  return { level: 'ok', days: d, text: '' };
}

// ---------- Unidades ----------
const FACTORS = { g: ['kg', 0.001], kg: ['kg', 1], mg: ['kg', 1e-6], ml: ['L', 0.001], cl: ['L', 0.01], dl: ['L', 0.1], l: ['L', 1], lt: ['L', 1] };
const base = (u) => FACTORS[(u || '').toLowerCase()];

/** Converte uma quantidade de uma receita (ex.: 200 g) para a unidade do produto (ex.: 0,2 kg ou 0,2 pacotes de 1 kg). */
export function convertToProduct(qty, unit, p) {
  if (!unit || !p || unit === p.unit) return qty;
  const from = base(unit);
  const to = base(p.unit);
  // "2 cebolas" numa receita e a cebola guardada em kg: usa o peso médio de uma unidade
  if (unit === 'un' && p.unit_kg > 0 && to && to[0] === base('kg')[0]) return (qty * p.unit_kg) / to[1];
  if (from && to && from[0] === to[0]) return (qty * from[1]) / to[1];
  const pkg = base(p.package_unit);
  if (from && pkg && from[0] === pkg[0] && p.package_size > 0) return (qty * from[1]) / (pkg[1] * p.package_size);
  return qty;
}

/** Quantidade de uma embalagem na unidade base (kg/L), para calcular preço por kg/L. */
export function packageBase(p) {
  const b = base(p.package_unit);
  return b && p.package_size > 0 ? { amount: p.package_size * b[1], unit: b[0] } : null;
}

// ---------- Lista de compras ----------
export const isTracked = (p) => p.min > 0 || p.max > 0;

/** Quanto falta de cada produto para as refeições planeadas (de hoje até +days). */
export function planNeeds(products, recipes, plan, { from = todayISO(), days = 7 } = {}) {
  const to = addDays(from, days - 1);
  const byId = new Map(products.map((p) => [p.id, p]));
  const recipesById = new Map(recipes.map((r) => [r.id, r]));
  const needs = new Map(); // product_id -> { qty, recipes:Set }
  const loose = new Map(); // ingredientes sem produto associado -> { name, qty, unit, recipes }
  for (const m of plan) {
    if (m.cooked || m.day < from || m.day > to) continue;
    const r = recipesById.get(m.recipe_id);
    if (!r) continue;
    const factor = (m.servings || r.servings || 1) / (r.servings || 1);
    for (const ing of r.ingredients || []) {
      const q = (Number(ing.qty) || 0) * factor;
      const p = ing.product_id && byId.get(ing.product_id);
      if (p) {
        const e = needs.get(p.id) || { qty: 0, recipes: new Set() };
        e.qty += convertToProduct(q, ing.unit, p);
        e.recipes.add(r.name);
        needs.set(p.id, e);
      } else if (ing.name) {
        const key = ing.name.trim().toLowerCase() + '|' + (ing.unit || '');
        const e = loose.get(key) || { name: ing.name.trim(), unit: ing.unit || '', qty: 0, recipes: new Set() };
        e.qty += q;
        e.recipes.add(r.name);
        loose.set(key, e);
      }
    }
  }
  return { needs, loose };
}

/**
 * Lista de compras completa:
 *  - produtos com quantidade ≤ mínimo → comprar até ao máximo
 *  - ingredientes das refeições planeadas que não chegam
 *  - itens adicionados à mão
 */
export function shoppingList({ products, recipes = [], plan = [], extras = [] }, opts = {}) {
  const { needs, loose } = planNeeds(products, recipes, plan, opts);
  const out = [];
  for (const p of products) {
    const meal = needs.get(p.id)?.qty || 0;
    const after = (Number(p.qty) || 0) - meal; // o que sobra depois de cozinhar o plano
    const tracked = isTracked(p);
    let buy = 0;
    const reasons = [];
    if (tracked && after <= p.min) {
      // Atingiu o mínimo: comprar até ao máximo (e repor o que as receitas vão gastar).
      const target = Math.max(p.max || 0, p.min || 0);
      buy = target - after;
      if (buy <= 0) buy = 1; // mínimo = máximo: compra pelo menos 1
      if ((Number(p.qty) || 0) <= p.min) reasons.push('mínimo');
      if (meal > 0) reasons.push('receitas');
    } else if (!tracked && after < 0) {
      buy = -after;
      reasons.push('receitas');
    }
    if (buy > 0) {
      out.push({
        key: 'p:' + p.id, product: p, name: p.name, unit: p.unit, qty: roundUp(buy, p.unit),
        reasons, recipes: [...(needs.get(p.id)?.recipes || [])],
      });
    }
  }
  for (const l of loose.values()) {
    out.push({ key: 'l:' + l.name + l.unit, product: null, name: l.name, unit: l.unit, qty: roundUp(l.qty, l.unit), reasons: ['receitas'], recipes: [...l.recipes] });
  }
  for (const x of extras) {
    const p = x.product_id && products.find((pp) => pp.id === x.product_id);
    const existing = p && out.find((o) => o.product?.id === p.id);
    if (existing) { existing.qty += Number(x.qty) || 0; existing.extra = x; existing.reasons.push('manual'); continue; }
    out.push({ key: 'x:' + x.id, product: p || null, extra: x, name: p?.name || x.name, unit: x.unit || p?.unit || '', qty: Number(x.qty) || 1, reasons: ['manual'], recipes: [], note: x.note });
  }
  return out.sort((a, b) => (a.product?.category || 'zz').localeCompare(b.product?.category || 'zz', 'pt') || a.name.localeCompare(b.name, 'pt'));
}

// Para unidades contáveis arredonda para cima (não se compra meio pacote).
const COUNTABLE = new Set(['un', 'pacote', 'lata', 'frasco', 'garrafa', 'caixa', 'rolo', 'saco', '']);
function roundUp(q, unit) {
  return COUNTABLE.has(unit || '') ? Math.ceil(q - 1e-9) : Math.round(q * 1000) / 1000;
}

/** Embalagens a comprar, para estimar o custo. */
export function packsFor(item) {
  const p = item.product;
  if (!p) return Math.max(1, Math.ceil(item.qty));
  if (p.package_unit === 'un' && p.package_size > 1) return Math.max(1, Math.ceil(item.qty / p.package_size - 1e-9)); // ex.: pacote de 12 rolos
  const b = base(p.unit);
  const pkg = packageBase(p);
  if (b && pkg && b[0] === pkg.unit) return Math.max(1, Math.ceil((item.qty * b[1]) / pkg.amount - 1e-9));
  return Math.max(1, Math.ceil(item.qty - 1e-9));
}

// ---------- Preços ----------
/** Preço mais recente de cada loja para um produto/tipo. */
export function latestPrices(prices, productId, kinds = ['same', 'manual', 'receipt']) {
  const best = new Map();
  for (const pr of prices) {
    if (pr.product_id !== productId || !kinds.includes(pr.kind)) continue;
    const cur = best.get(pr.store);
    if (!cur || pr.fetched_at > cur.fetched_at) best.set(pr.store, pr);
  }
  return best;
}

export function bestStoreFor(prices, productId) {
  let best = null;
  for (const pr of latestPrices(prices, productId).values()) {
    if (!best || pr.price < best.price) best = pr;
  }
  return best;
}

// ---------- Consumo ----------
/** Sugere mínimo e máximo com base no consumo dos últimos 90 dias. */
export function suggestMinMax(events, productId, now = Date.now()) {
  const since = now - 90 * 86400000;
  let used = 0;
  let first = now;
  for (const e of events) {
    if (e.product_id !== productId || !['consume', 'cook'].includes(e.type)) continue;
    const t = new Date(e.at).getTime();
    if (t < since) continue;
    used += Math.abs(Number(e.delta) || 0);
    first = Math.min(first, t);
  }
  if (!used) return null;
  const days = Math.max(14, (now - first) / 86400000);
  const perWeek = (used / days) * 7;
  return {
    perWeek,
    min: Math.max(1, Math.ceil(perWeek * 0.5)),
    max: Math.max(2, Math.ceil(perWeek * 2)),
  };
}

// ---------- Receitas ----------
export function recipeStatus(recipe, products, servings) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const factor = (servings || recipe.servings || 1) / (recipe.servings || 1);
  const rows = (recipe.ingredients || []).map((ing) => {
    const p = ing.product_id && byId.get(ing.product_id);
    const need = p ? convertToProduct((Number(ing.qty) || 0) * factor, ing.unit, p) : null;
    const ok = p ? (Number(p.qty) || 0) >= need - 1e-9 && p.qty > 0 : null;
    return { ing, product: p || null, need, ok };
  });
  const missing = rows.filter((r) => r.ok === false).length;
  const unknown = rows.filter((r) => r.ok === null).length;
  return { rows, missing, unknown, canCook: missing === 0 };
}

/** Receitas que usam produtos a expirar — "usar primeiro". */
export function useFirst(recipes, products, warnDays = 5) {
  const expiring = new Map();
  for (const p of products) {
    const st = expiryStatus(p, warnDays);
    if (st && st.level !== 'ok') expiring.set(p.id, p);
  }
  return recipes
    .map((r) => {
      const uses = (r.ingredients || []).map((i) => expiring.get(i.product_id)).filter(Boolean);
      return { recipe: r, uses, status: recipeStatus(r, products) };
    })
    .filter((x) => x.uses.length)
    .sort((a, b) => b.uses.length - a.uses.length || a.status.missing - b.status.missing);
}

// ---------- Texto ----------
export const normalize = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Semelhança entre dois textos (0–1), tolerante a ordem das palavras e abreviaturas de talões. */
export function similarity(a, b) {
  const ta = normalize(a).split(' ').filter((w) => w.length > 1);
  const tb = normalize(b).split(' ').filter((w) => w.length > 1);
  if (!ta.length || !tb.length) return 0;
  let hit = 0;
  for (const w of ta) {
    if (tb.some((x) => x === w || (w.length >= 3 && x.length >= 3 && (x.startsWith(w) || w.startsWith(x))))) hit++;
  }
  return hit / Math.max(ta.length, Math.min(tb.length, ta.length + 1));
}

export function bestMatch(text, products, min = 0.5) {
  let best = null;
  for (const p of products) {
    const s = Math.max(similarity(text, p.name), similarity(text, [p.brand, p.name].filter(Boolean).join(' ')));
    if (s >= min && (!best || s > best.score)) best = { product: p, score: s };
  }
  return best;
}

// ---------- Voz ----------
const NUMBERS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, meio: 0.5, meia: 0.5, doze: 12, duzia: 12 };
const VERBS = [
  { type: 'consume', words: ['gastei', 'usei', 'tirei', 'consumi', 'comi', 'bebi', 'acabou', 'acabaram', 'retira', 'tira', 'gasta'] },
  { type: 'add', words: ['comprei', 'adiciona', 'adicionar', 'junta', 'juntar', 'mete', 'arrumei', 'chegou', 'chegaram', 'trouxe'] },
  { type: 'shop', words: ['lista', 'comprar', 'falta', 'faltam', 'precisamos', 'preciso'] },
];
const FILLER = new Set(['de', 'do', 'da', 'dos', 'das', 'o', 'a', 'os', 'as', 'e', 'na', 'no', 'para', 'à', 'ao', 'mais', 'pacote', 'pacotes', 'lata', 'latas', 'garrafa', 'garrafas', 'unidade', 'unidades', 'frasco', 'frascos', 'caixa', 'caixas', 'kg', 'quilo', 'quilos', 'litro', 'litros', 'rolo', 'rolos', 'saco', 'sacos']);

/** "Gastei dois pacotes de arroz e um leite" → [{type:'consume', qty:2, text:'arroz'}, {type:'consume', qty:1, text:'leite'}] */
export function parseVoice(text) {
  const words = normalize(text).split(' ');
  let type = 'add';
  for (const v of VERBS) if (words.some((w) => v.words.includes(w))) { type = v.type; break; }
  const verbWords = new Set(VERBS.flatMap((v) => v.words));
  const parts = normalize(text).split(/\s(?:e|mais)\s|,/);
  const out = [];
  for (const part of parts) {
    let qty = null;
    const rest = [];
    for (const w of part.split(' ')) {
      if (!w || verbWords.has(w)) continue;
      if (qty === null && /^\d+([.,]\d+)?$/.test(w)) { qty = parseFloat(w.replace(',', '.')); continue; }
      if (qty === null && NUMBERS[w] !== undefined) { qty = NUMBERS[w]; continue; }
      if (FILLER.has(w) || w === 'a' || w === 'compras') continue;
      rest.push(w);
    }
    if (rest.length) out.push({ type, qty: qty ?? 1, text: rest.join(' ') });
  }
  return out;
}

// ---------- Leitura de datas (OCR) ----------
const MONTHS = { jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12 };

/** Procura uma data de validade num texto lido por OCR. Devolve 'AAAA-MM-DD' ou null. */
export function findDate(text, today = todayISO()) {
  const t = (text || '').toLowerCase().replace(/[oO]/g, (m, i, s) => (/\d/.test(s[i - 1] || '') || /\d/.test(s[i + 1] || '') ? '0' : m));
  const found = [];
  const push = (d, m, y) => {
    y = y < 100 ? 2000 + y : y;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return;
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!isNaN(new Date(iso + 'T00:00:00'))) found.push(iso);
  };
  for (const m of t.matchAll(/\b(\d{1,2})\s*[./\-\s]\s*(\d{1,2})\s*[./\-\s]\s*(\d{2,4})\b/g)) push(+m[1], +m[2], +m[3]);
  for (const m of t.matchAll(/\b(\d{1,2})\s*[./\-\s]?\s*([a-z]{3})[a-z]*\.?\s*[./\-\s]?\s*(\d{2,4})\b/g)) if (MONTHS[m[2]]) push(+m[1], MONTHS[m[2]], +m[3]);
  // só mês/ano (ex.: 08/2027) → último dia do mês
  if (!found.length) {
    for (const m of t.matchAll(/\b(\d{1,2})\s*[./\-]\s*(20\d{2}|\d{2})\b/g)) {
      const mo = +m[1];
      let y = +m[2];
      y = y < 100 ? 2000 + y : y;
      if (mo >= 1 && mo <= 12) push(new Date(y, mo, 0).getDate(), mo, y);
    }
  }
  // preferir a data futura mais próxima (a de produção costuma ser anterior)
  const future = found.filter((d) => d >= addDays(today, -30)).sort();
  return future[0] || found.sort().pop() || null;
}

/** Códigos GS1 (DataMatrix / GS1-128) podem trazer validade: (17)AAMMDD. */
export function parseGS1(raw) {
  if (!raw) return null;
  const s = raw.replace(/^\]\w\d/, '').replace(/[()]/g, (c) => (c === '(' ? '\x1d' : '')).replace(/^\x1d/, '');
  const gtin = s.match(/(?:^|\x1d)01(\d{14})/);
  if (!gtin) return null;
  // procurar a validade só DEPOIS do GTIN (senão os dígitos do próprio código confundem)
  const rest = s.slice(gtin.index + gtin[0].length);
  const exp = rest.match(/(?:^|\x1d)(?:17|15)(\d{2})(\d{2})(\d{2})/) || s.slice(0, gtin.index).match(/^(?:17|15)(\d{2})(\d{2})(\d{2})/);
  let expiry = null;
  if (exp) {
    const y = 2000 + +exp[1];
    const m = +exp[2];
    let d = +exp[3];
    if (d === 0) d = new Date(y, m, 0).getDate();
    expiry = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return { gtin: gtin[1].replace(/^0+(?=\d{13}$)/, ''), expiry };
}

// ---------- Talões ----------
/**
 * Extrai os produtos de um talão lido por OCR. Entende:
 *   "LEITE MIMOSA M/G 1L      0,95"
 *   "2 x IOG NAT DANONE      1,58"           (quantidade antes do nome)
 *   "BANANA 0,856 kg x 1,29  1,10"           (peso na mesma linha)
 *   "BANANA                  1,10"  +  "  0,856 kg x 1,29 €/kg"   (peso na linha seguinte)
 *   "AGUA LUSO 1,5L          1,78"  +  "  2 X 0,89"                (quantidade na linha seguinte)
 * Devolve [{ name, qty, price, kg }] — price é o total da linha.
 */
export function parseReceipt(text) {
  const skip = /total|subtotal|iva|troco|multibanco|visa|mb way|desconto|cart[aã]o|poupan|saldo|nif|contribuinte|fatura|factura|data|hora|obrigado|pagamento|numer[aá]rio|entregue|talão|cupão|cupao|artigos|pontos/i;
  const num = (x) => parseFloat(String(x).replace(',', '.'));
  const out = [];
  for (const raw of (text || '').split(/\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line || skip.test(line)) continue;
    const kg = line.match(/(\d+[.,]\d{1,3})\s*kg\b/i);
    const letters = line.replace(/\d+[.,]?\d*|kg|eur|€|\/|\*|×|\bx\b/gi, '').replace(/[^a-zà-ú]/gi, '');
    if (letters.length < 3) {
      // linha só com números: peso ou quantidade do produto anterior
      const prev = out[out.length - 1];
      if (!prev) continue;
      if (kg) prev.kg = num(kg[1]);
      else { const q = line.match(/^(\d+)\s*[x×*]/i); if (q) prev.qty = +q[1]; }
      continue;
    }
    const m = line.match(/^(?:(\d+)\s*[xX×]\s+)?(.{3,}?)\s+(-?\d{1,4}[.,]\d{2})\s*(?:€|eur|[a-z])?$/i);
    if (!m) continue;
    const price = num(m[3]);
    if (!(price > 0)) continue;
    let name = m[2];
    if (kg) name = name.replace(/\s*\d+[.,]\d{1,3}\s*kg.*$/i, '');
    name = name.replace(/^[\d\s.*%]+/, '').replace(/\s+\d+[.,]\d{2}$/, '').trim();
    if (name.replace(/[^a-zà-ú]/gi, '').length < 3) continue;
    out.push({ name, qty: m[1] ? +m[1] : 1, price, kg: kg ? num(kg[1]) : null });
  }
  return out;
}

// ---------- Emoji do produto (quando não há fotografia) ----------
const CAT_EMOJI = [
  ['latic|leite|iogurte|queijo|manteiga', '🥛'], ['ovo', '🥚'], ['conserva|atum|sardinha|polpa', '🥫'], ['talho|carne|frango|peru|porco', '🍗'],
  ['peixe|bacalhau|marisco', '🐟'], ['fruta|legume|cebola|batata|tomate|alface', '🥕'], ['padaria|pao|tosta', '🍞'], ['congel|gelado', '🧊'],
  ['cafe|cha|capsula', '☕'], ['agua', '💧'], ['sumo|refrigerante', '🧃'], ['vinho|cerveja', '🍷'], ['bolach|doce|chocolate|snack', '🍪'],
  ['cereal|pequeno almoco', '🥣'], ['azeite|oleo', '🫒'], ['arroz', '🍚'], ['massa|esparguete', '🍝'], ['mercearia|farinha|acucar|sal', '🌾'],
  ['roupa|amaciador', '👕'], ['loica|cozinha', '🍽️'], ['lixivia|desinfet|wc|casa', '🧽'], ['papel|guardanapo|rolo', '🧻'],
  ['oral|dent', '🪥'], ['champo|gel|banho|sabonete', '🧴'], ['gato', '🐱'], ['cao', '🐶'], ['fralda|bebe', '🍼'], ['pilha|lampada', '🔋'],
];
export function productEmoji(p) {
  const t = normalize(`${p.category || ''} ${p.name || ''}`);
  for (const [re, e] of CAT_EMOJI) if (new RegExp(re).test(t)) return e;
  return groupOf(p.grp).emoji;
}

// ---------- Sugerir o plano da semana ----------
/**
 * Preenche as refeições vazias com receitas: primeiro as que aproveitam o que está a expirar,
 * depois as que já se podem fazer com o que há em casa; evita repetir receitas na mesma semana
 * e as feitas nos últimos 7 dias. Devolve [{ day, meal, recipe_id, servings }].
 */
export function suggestWeek({ recipes, products, plan, from, days = 7, meals = MEALS.map((m) => m.id), warnDays = 5, today = todayISO() }) {
  if (!recipes.length) return [];
  const expiring = new Set(products.filter((p) => ['soon', 'past'].includes(expiryStatus(p, warnDays)?.level)).map((p) => p.id));
  const recent = new Map(); // receita → vezes usada recentemente / nesta semana
  const bump = (id, n = 1) => recent.set(id, (recent.get(id) || 0) + n);
  const end = addDays(from, days - 1);
  for (const e of plan) {
    if (e.day >= addDays(from, -7) && e.day <= end) bump(e.recipe_id);
  }
  const base = new Map(recipes.map((r) => {
    const st = recipeStatus(r, products);
    const uses = (r.ingredients || []).filter((i) => expiring.has(i.product_id)).length;
    return [r.id, uses * 3 - st.missing * 2 - st.unknown * 0.5];
  }));
  const out = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    if (day < today) continue;
    for (const meal of meals) {
      if (plan.some((e) => e.day === day && e.meal === meal)) continue;
      let best = null;
      for (const r of recipes) {
        const s = base.get(r.id) - (recent.get(r.id) || 0) * 4;
        if (!best || s > best.s || (s === best.s && r.name.localeCompare(best.r.name, 'pt') < 0)) best = { r, s };
      }
      out.push({ day, meal, recipe_id: best.r.id, servings: best.r.servings || 2 });
      bump(best.r.id);
      // o que expira só conta uma vez: depois de usado, deixa de dar pontos
      for (const ing of best.r.ingredients || []) {
        if (expiring.delete(ing.product_id)) for (const r of recipes) if ((r.ingredients || []).some((x) => x.product_id === ing.product_id)) base.set(r.id, base.get(r.id) - 3);
      }
    }
  }
  return out;
}

// ---------- Texto da lista para partilhar ----------
export function listToText(items, { title = 'Lista de compras' } = {}) {
  const groups = new Map();
  for (const it of items) {
    const k = it.product?.category || 'Outros';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  const keys = [...groups.keys()].sort((a, b) => (a === 'Outros') - (b === 'Outros') || a.localeCompare(b, 'pt'));
  const fmt = (n) => Number(Number(n).toFixed(2)).toLocaleString('pt-PT');
  const lines = [`🛒 ${title}`];
  for (const k of keys) {
    lines.push('', `*${k}*`);
    for (const it of groups.get(k).sort((a, b) => a.name.localeCompare(b.name, 'pt'))) {
      lines.push(`☐ ${it.name} — ${fmt(it.qty)}${it.unit ? ' ' + it.unit : ''}`);
    }
  }
  return lines.join('\n');
}

// ---------- Receita a partir de texto colado (site, WhatsApp, livro) ----------
const UNIT_WORDS = [
  [/^(kg|quilos?|kilos?)$/, 'kg'], [/^(g|gr|grs|gramas?)$/, 'g'], [/^(l|lt|litros?)$/, 'L'], [/^(ml|mililitros?)$/, 'ml'],
  [/^(dl|decilitros?)$/, 'dl'], [/^(cl)$/, 'cl'],
  [/^(colher(es)?|c\.?)$/, 'colher'], [/^(chávenas?|chavenas?|copos?)$/, 'chávena'], [/^(dentes?)$/, 'dente'],
  [/^(latas?)$/, 'lata'], [/^(pacotes?|embalag(em|ens))$/, 'pacote'], [/^(fatias?)$/, 'fatia'], [/^(unidades?|unid|un|uni)$/, 'un'], [/^(folhas?)$/, 'folha'], [/^(molhos?)$/, 'molho'],
  [/^(raminhos?|ramos?)$/, 'ramo'], [/^(pitadas?)$/, 'pitada'], [/^(frascos?)$/, 'frasco'], [/^(saquetas?|saquinhos?)$/, 'saqueta'],
];
const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const WORD_NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, seis: 6, meia: 0.5, meio: 0.5 };

/** "200 g de arroz" → { qty: 200, unit: 'g', name: 'Arroz' }; "sal q.b." → { qty: 0, unit: '', name: 'Sal' } */
export function parseIngredientLine(line) {
  let s = String(line).replace(/^\s*\d+[.)]\s+/, '').replace(/^[\s\-–•*·▪◦●✓☐□]+/, '').trim();
  s = s.replace(/[½¼¾⅓⅔]/g, (c) => ' ' + FRACTIONS[c] + ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  let qty = 0;
  const mixed = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)\s*/); // "1 1/2"
  const m = !mixed && s.match(/^(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?(?:\s+(0?\.\d+))?\s*/);
  if (mixed) {
    qty = parseInt(mixed[1], 10) + parseInt(mixed[2], 10) / parseInt(mixed[3], 10);
    s = s.slice(mixed[0].length);
  } else if (m) {
    qty = m[2] ? parseFloat(m[1]) / parseFloat(m[2]) : parseFloat(m[1].replace(',', '.'));
    if (m[3]) qty += parseFloat(m[3]);
    s = s.slice(m[0].length);
  } else {
    const w = s.split(' ')[0].toLowerCase();
    if (WORD_NUM[w] !== undefined) { qty = WORD_NUM[w]; s = s.slice(w.length).trim(); }
  }
  let unit = '';
  const first = (s.match(/^\S+/) || [''])[0];
  for (const [re, u] of UNIT_WORDS) {
    if (re.test(first.toLowerCase().replace(/\.$/, '')) || re.test(first.toLowerCase())) { unit = u; s = s.slice(first.length).trim(); break; }
  }
  if (unit === 'colher') {
    const sp = s.match(/^(de\s+)?(sopa|sobremesa|chá|cha|café|cafe)\b/i);
    if (sp) { unit = 'colher ' + sp[2].toLowerCase().replace(/^cha$/, 'chá').replace(/^cafe$/, 'café'); s = s.slice(sp[0].length).trim(); }
  }
  s = s.replace(/^(de|do|da|dos|das)\s+/i, '');
  const qb = /\bq\.?\s?b\.?|a gosto|q\/b/i.test(s);
  const name = s.replace(/\(.*?\)/g, '').replace(/,.*$/, '').replace(/\bq\.?\s?b\.?|a gosto|q\/b/gi, '').replace(/\s+/g, ' ').trim();
  if (!name) return null;
  return { qty: qb ? 0 : +qty.toFixed(3), unit, name: name[0].toUpperCase() + name.slice(1) };
}

/** Separa título, pessoas, ingredientes e preparação de uma receita colada. */
export function parseRecipeText(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim());
  const ING = /^(ingredientes?|lista de ingredientes|vai precisar de)$/;
  const PREP = /^(preparacao|modo de preparacao|confecao|confeccao|instrucoes|passos|como fazer|metodo)$/;
  let name = '';
  let servings = null;
  const ingredients = [];
  const prep = [];
  let mode = 'head';
  for (const l of lines) {
    if (!l) continue;
    const n = normalize(l);
    const sv = n.match(/^(?:para|serve|doses?|porcoes|rende)\D{0,12}(\d+)/) || n.match(/^(\d+)\s*(?:pessoas|doses|porcoes)$/);
    if (sv && mode !== 'prep' && l.length < 40) { servings = parseInt(sv[1], 10); continue; }
    if (ING.test(n)) { mode = 'ing'; continue; }
    if (PREP.test(n)) { mode = 'prep'; continue; }
    if (mode === 'head') {
      // Sem cabeçalho "Ingredientes": as linhas que começam por quantidade já são ingredientes
      if (name && /^[\-•*·]?\s*(\d|½|¼|¾|um |uma |dois |duas |meia |meio )/i.test(l)) mode = 'ing';
      else { if (!name) name = l.replace(/[#*_]/g, '').trim(); continue; }
    }
    if (mode === 'ing') {
      if (l.length > 70 && /[.!]/.test(l) && !/^\d/.test(l)) { mode = 'prep'; prep.push(l); continue; } // parece um passo
      const ing = parseIngredientLine(l);
      if (ing) ingredients.push(ing);
    } else prep.push(l.replace(/^\d+[.)]\s*/, ''));
  }
  return { name, servings, ingredients, instructions: prep.join('\n') };
}

// ---------- Tendência de preço ----------
/** Compara o preço mais recente de cada loja com o anterior diferente (mesmo produto; ignora "mais barato da categoria"). */
export function priceTrends(prices, productId) {
  const by = new Map();
  for (const x of prices) {
    if (x.product_id !== productId || x.kind === 'cheapest') continue;
    if (!by.has(x.store)) by.set(x.store, []);
    by.get(x.store).push(x);
  }
  const out = new Map();
  for (const [st, rows] of by) {
    rows.sort((a, b) => (b.fetched_at || '').localeCompare(a.fetched_at || ''));
    const cur = rows[0];
    const prev = rows.find((r) => r.price !== cur.price && (r.fetched_at || '') < (cur.fetched_at || ''));
    if (prev) out.set(st, { diff: +(cur.price - prev.price).toFixed(2), prev: prev.price, since: prev.fetched_at });
  }
  return out;
}

/** Produtos comprados pelo menos 2 vezes nos últimos 90 dias que não estão na lista. */
export function frequentBuys(events, inList, { days = 90, limit = 8, now = Date.now() } = {}) {
  const since = new Date(now - days * 86400e3).toISOString();
  const count = new Map();
  for (const e of events) {
    if (e.type !== 'buy' || e.at < since || !e.product_name) continue;
    const k = e.product_id || e.product_name;
    const c = count.get(k) || { id: e.product_id, name: e.product_name, n: 0 };
    c.n++;
    count.set(k, c);
  }
  return [...count.values()].filter((c) => c.n >= 2 && !inList(c)).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'pt')).slice(0, limit);
}

/** Liga um ingrediente ("Cebola grande", "Azeite virgem extra") ao produto do stock ("Cebola", "Azeite"). */
export function linkIngredient(name, products) {
  const sing = (w) => w.replace(/(oes|aes)$/, 'ao').replace(/(?<=[aeiou])s$/, '').replace(/res$/, 'r');
  const words = (s) => normalize(s).split(' ').filter((w) => w.length > 1 && !['de', 'do', 'da', 'dos', 'das', 'e', 'com', 'em'].includes(w)).map(sing);
  const iw = words(name);
  const key = iw.join(' ');
  let best = null;
  for (const p of products) {
    const pw = words(p.name);
    if (!pw.length) continue;
    const pk = pw.join(' ');
    let score = 0;
    if (pk === key) score = 100;
    else if ((' ' + key + ' ').includes(' ' + pk + ' ')) score = 50 + pk.length + (key.startsWith(pk) ? 10 : 0);
    if (score && (!best || score > best.score)) best = { product: p, score };
  }
  return best?.product || bestMatch(name, products, 0.75)?.product || null;
}

// ---------- Descidas de preço ----------
/**
 * Compara os preços novos ("same", manual ou talão) com o último preço conhecido do mesmo produto na mesma loja.
 * Devolve as descidas de pelo menos `minPct` (5 %) — para avisar de promoções nos produtos da lista.
 */
export function priceDrops(oldPrices, newRows, { minPct = 0.05 } = {}) {
  const last = new Map();
  for (const x of oldPrices) {
    if (x.kind === 'cheapest' || !x.product_id) continue;
    const k = x.product_id + '|' + x.store;
    if (!last.has(k) || (x.fetched_at || '') > (last.get(k).fetched_at || '')) last.set(k, x);
  }
  const out = [];
  for (const n of newRows) {
    if (n.kind === 'cheapest' || !n.product_id) continue;
    const prev = last.get(n.product_id + '|' + n.store);
    if (prev && n.price > 0 && n.price <= prev.price * (1 - minPct)) out.push({ product_id: n.product_id, name: n.item_name || n.name, store: n.store, price: n.price, before: prev.price });
  }
  return out.sort((a, b) => (b.before - b.price) / b.before - (a.before - a.price) / a.before);
}

// ---------- Resumo da semana ----------
/** Os últimos 7 dias: gasto, compras, desperdício (com valor estimado), mais consumidos e o que vem aí. */
export function weeklySummary({ events, products, prices = [], now = new Date(), warnDays = 5 }) {
  const since = new Date(now.getTime() - 7 * 86400e3).toISOString();
  const prevSince = new Date(now.getTime() - 14 * 86400e3).toISOString();
  const week = events.filter((e) => e.at >= since);
  const spentOf = (list) => list.filter((e) => e.type === 'buy').reduce((s, e) => s + (Number(e.price) || 0), 0);
  const lastPrice = new Map();
  for (const x of prices) {
    if (!x.product_id || x.kind === 'cheapest') continue;
    if (!lastPrice.has(x.product_id) || (x.fetched_at || '') > (lastPrice.get(x.product_id).fetched_at || '')) lastPrice.set(x.product_id, x);
  }
  const byId = new Map(products.map((p) => [p.id, p]));
  let wastedValue = 0;
  const wasted = [];
  for (const e of week.filter((x) => x.type === 'waste')) {
    wasted.push(e.product_name);
    const p = byId.get(e.product_id);
    const pr = lastPrice.get(e.product_id);
    if (p && pr) wastedValue += (Math.abs(Number(e.delta) || 0) / Math.max(1, Number(p.package_size && p.unit === p.package_unit ? p.package_size : 1))) * pr.price;
  }
  const used = new Map();
  for (const e of week) if (['consume', 'cook'].includes(e.type) && e.product_name) used.set(e.product_name, (used.get(e.product_name) || 0) + 1);
  const today = toISO(now);
  const expiringSoon = products.filter((p) => {
    const st = expiryStatus(p, warnDays);
    return st && st.level !== 'ok' && effectiveExpiry(p) >= today;
  }).length;
  return {
    spent: +spentOf(week).toFixed(2),
    spentBefore: +spentOf(events.filter((e) => e.at >= prevSince && e.at < since)).toFixed(2),
    buys: week.filter((e) => e.type === 'buy').length,
    cooked: new Set(week.filter((e) => e.type === 'cook').map((e) => e.at.slice(0, 10) + (e.recipe_name || ''))).size,
    wasted, wastedValue: +wastedValue.toFixed(2),
    topUsed: [...used].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n),
    expiringSoon,
    low: products.filter((p) => isTracked(p) && p.qty <= p.min).length,
    people: [...new Set(week.map((e) => e.user_name).filter(Boolean))],
  };
}
