// Edge Function "receita": recebe { url } e devolve a receita lida da página (schema.org/Recipe).
// Só aceita pedidos de utilizadores com sessão iniciada (verificação JWT ativa).
import { extractRecipe, safeUrl } from './lib.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function getPage(url: string): Promise<string> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) { // segue redirecionamentos, verificando cada destino
    const res = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Despensa/1.0; leitor de receitas)', 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-PT,pt;q=0.9' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      const next = safeUrl(new URL(res.headers.get('location')!, current).toString());
      if (!next) throw new Error('Endereço não permitido');
      current = next;
      continue;
    }
    if (!res.ok) throw new Error(`O site respondeu ${res.status}`);
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4_000_000) { await reader.cancel(); break; }
      chunks.push(value);
    }
    const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) { all.set(c, at); at += c.length; }
    return new TextDecoder().decode(all);
  }
  throw new Error('Demasiados redirecionamentos');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { url } = await req.json();
    const safe = safeUrl(url);
    if (!safe) return json({ error: 'Link inválido' }, 400);
    const html = await getPage(safe);
    const recipe = extractRecipe(html, safe);
    if (!recipe || !recipe.ingredients.length) return json({ error: 'Não encontrei uma receita nesta página. Experimenta copiar o texto e usar “Colar receita”.' }, 422);
    return json(recipe);
  } catch (e) {
    return json({ error: (e as Error).message || String(e) }, 502);
  }
});
