// Lê uma receita de uma página web através dos dados schema.org/Recipe (JSON-LD),
// que a maioria dos sites de receitas inclui (Pingo Doce, Continente, Teleculinária, 24Kitchen, Bimby…).

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ordm: 'º', ordf: 'ª', frac12: '½', frac14: '¼', frac34: '¾', deg: '°' };
export function decode(s) {
  return String(s ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

const isType = (o, t) => o && (o['@type'] === t || (Array.isArray(o['@type']) && o['@type'].includes(t)));

/** Procura recursivamente um objeto Recipe (pode estar dentro de @graph, listas, mainEntity…). */
function findRecipe(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (Array.isArray(node)) { for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; } return null; }
  if (isType(node, 'Recipe')) return node;
  for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const r = findRecipe(node[k], depth + 1);
    if (r) return r;
  }
  return null;
}

function servingsOf(y) {
  const v = Array.isArray(y) ? y.find((x) => /\d/.test(String(x))) ?? y[0] : y;
  const m = String(v ?? '').match(/\d+/);
  return m ? Math.min(50, parseInt(m[0], 10)) : null;
}

function steps(ins) {
  if (!ins) return [];
  if (typeof ins === 'string') return ins.replace(/<\/(p|li|div|h\d)>|<br\s*\/?>/gi, '\n').split(/\n|(?<=\.)\s+(?=\d+[.)]\s)/).map(decode).filter(Boolean);
  if (Array.isArray(ins)) return ins.flatMap(steps);
  if (isType(ins, 'HowToSection')) return [...(ins.name ? [decode(ins.name) + ':'] : []), ...steps(ins.itemListElement)];
  if (ins.text) return [decode(ins.text)];
  if (ins.name) return [decode(ins.name)];
  return [];
}

function imageOf(img) {
  if (!img) return null;
  if (typeof img === 'string') return img;
  if (Array.isArray(img)) return imageOf(img[0]);
  return img.url || img.contentUrl || null;
}

export function extractRecipe(html, url = '') {
  const blocks = [...String(html).matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const raw of blocks) {
    let data;
    try { data = JSON.parse(raw.trim().replace(/^<!--|-->$/g, '')); } catch { continue; }
    const r = findRecipe(data);
    if (!r) continue;
    const ings = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : [])
      .map(decode).filter(Boolean);
    return {
      name: decode(r.name) || null,
      servings: servingsOf(r.recipeYield),
      ingredients: ings,
      instructions: steps(r.recipeInstructions),
      image: imageOf(r.image),
      tags: [r.recipeCategory, r.recipeCuisine].flat().filter((t) => t && !/sem tipo/i.test(t)).map(decode).slice(0, 4),
      source: url,
    };
  }
  return null;
}

/** Só aceita endereços públicos http(s) — nunca a rede interna do servidor. */
export function safeUrl(input) {
  let u;
  try { u = new URL(String(input).trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host) || host.endsWith('.supabase.co')) return null;
  if (u.port && !['80', '443'].includes(u.port)) return null;
  return u.toString();
}

/** Primeiro link http(s) num texto partilhado ("Vê esta receita! https://…"). */
export function firstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;!?]+$/, '') : null;
}
