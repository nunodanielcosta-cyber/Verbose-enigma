// Arranque: escolher modo (Supabase ou demonstração), iniciar sessão e escolher/criar a casa.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { h, icon, toast, prefs, field } from './ui.js';
import { supabaseAdapter, localAdapter } from './store.js';

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm';

/** Devolve { ctx, adapter } quando a pessoa está pronta para usar a app. */
export async function boot(root) {
  const cfg = SUPABASE_URL ? { url: SUPABASE_URL, key: SUPABASE_ANON_KEY } : prefs.get('supabase', null);
  if (!cfg) {
    const choice = await welcome(root);
    if (choice === 'demo') return demo();
    return boot(root);
  }
  if (cfg === 'demo') return demo();

  const { createClient } = await import(SUPABASE_JS);
  const sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });
  let { data: { session } } = await sb.auth.getSession();
  const last = prefs.get('lastUser', null); // para conseguir abrir sem rede (ex.: no supermercado)
  if (!session && !navigator.onLine && last) session = { user: last.user };
  if (!session) session = await login(root, sb);

  const user = session.user;
  let { data: memberships, error } = await sb.from('members').select('household_id, display_name, households(id, name, invite_code)').eq('user_id', user.id);
  if (error && last?.user.id === user.id && (!navigator.onLine || /fetch|network|load failed/i.test(error.message))) {
    memberships = last.memberships;
    error = null;
  }
  if (error) throw error;
  prefs.set('lastUser', { user: { id: user.id, email: user.email }, memberships });
  let m = memberships.find((x) => x.household_id === prefs.get('household')) || memberships[0];
  if (!m) m = await chooseHousehold(root, sb, user);
  prefs.set('household', m.household_id);

  return {
    adapter: supabaseAdapter(sb, m.household_id),
    ctx: {
      mode: 'supabase', client: sb, householdId: m.household_id, household: m.households,
      households: memberships, userId: user.id, userEmail: user.email,
      userName: m.display_name || user.email.split('@')[0],
    },
  };
}

function demo() {
  return {
    adapter: localAdapter(),
    ctx: { mode: 'demo', householdId: 'demo', household: { id: 'demo', name: 'Casa de demonstração', invite_code: 'DEMO1234' }, userId: 'demo-user', userName: 'Eu' },
  };
}

function screen(root, ...content) {
  root.replaceChildren(h('div', { class: 'auth' },
    h('div', { class: 'auth-card' },
      h('div', { class: 'auth-logo' }, h('img', { src: 'icon.svg', alt: '' })),
      ...content)));
}

function welcome(root) {
  return new Promise((resolve) => {
    const url = h('input', { placeholder: 'https://xxxx.supabase.co', type: 'url', required: true });
    const key = h('input', { placeholder: 'eyJhbGciOi…', required: true });
    screen(root,
      h('h1', {}, 'Despensa'),
      h('p', { class: 'muted' }, 'A despensa da família, sempre em dia: stock, validades, lista de compras, receitas e preços.'),
      h('button', { class: 'btn primary block', onclick: () => { prefs.set('supabase', 'demo'); resolve('demo'); } }, icon('sparkles'), 'Experimentar com dados de exemplo'),
      h('div', { class: 'divider' }, 'ou ligar à base de dados da família'),
      h('form', {
        class: 'stack', onsubmit: (e) => {
          e.preventDefault();
          prefs.set('supabase', { url: url.value.trim().replace(/\/$/, ''), key: key.value.trim() });
          resolve('supabase');
        },
      },
      field('URL do projeto Supabase', url),
      field('Chave pública (anon key)', key, 'Supabase → Project Settings → API. Para não pedir isto a cada pessoa, coloca os valores em js/config.js.'),
      h('button', { class: 'btn block' }, 'Ligar')));
  });
}

function login(root, sb) {
  return new Promise((resolve) => {
    const { data: sub } = sb.auth.onAuthStateChange((_ev, session) => { if (session) { sub.subscription.unsubscribe(); resolve(session); } });
    const redirect = location.origin + location.pathname;
    const email = h('input', { type: 'email', placeholder: 'o.teu@email.pt', required: true, autocomplete: 'email', value: prefs.get('email', '') });
    const pass = h('input', { type: 'password', placeholder: 'mínimo 6 caracteres', minlength: 6, autocomplete: 'current-password' });
    const errText = (error) => (/rate limit/i.test(error.message) ? 'Foram pedidos demasiados emails na última hora. Tenta daqui a pouco — ou entra com palavra-passe.'
      : /invalid login/i.test(error.message) ? 'Email ou palavra-passe errados. Se até agora entraste com o link do email, usa o link e depois define a palavra-passe em Mais → Definições.'
        : /not confirmed/i.test(error.message) ? 'Falta confirmar o email: abre o email que te enviámos (só é preciso uma vez).'
          : /already registered/i.test(error.message) ? 'Esse email já tem conta — usa “Entrar”.'
            : /fetch|network|load failed/i.test(error.message) ? 'Sem ligação à internet. Tenta outra vez quando tiveres rede.'
            : error.message);
    const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } };
    const need = () => {
      if (!email.reportValidity()) return false;
      prefs.set('email', email.value.trim());
      return true;
    };

    const sent = h('div', { class: 'stack', hidden: true },
      h('div', { class: 'tip' }, icon('check', 18), h('div', {}, h('strong', {}, 'Enviámos-te um email.'), h('span', { class: 'sent-text' }, ' Abre-o neste mesmo telemóvel/computador e carrega no link.'))),
      h('p', { class: 'muted small' }, 'Não chegou? Vê a pasta de spam. No iPhone: entra primeiro pelo Safari e só depois usa “Adicionar ao ecrã principal”.'),
      h('button', { class: 'btn ghost block', onclick: () => { sent.hidden = true; form.hidden = false; } }, 'Voltar'));
    const showSent = (text) => { if (text) sent.querySelector('.sent-text').textContent = ' ' + text; form.hidden = true; sent.hidden = false; };

    const signIn = h('button', { class: 'btn primary block' }, icon('key', 18), 'Entrar');
    const signUp = h('button', {
      type: 'button', class: 'btn soft block', onclick: () => {
        if (!need()) return;
        if ((pass.value || '').length < 6) return toast('Escolhe uma palavra-passe com pelo menos 6 caracteres', { type: 'error' });
        busy(signUp, async () => {
          const { data, error } = await sb.auth.signUp({ email: email.value.trim(), password: pass.value, options: { emailRedirectTo: redirect } });
          if (error) return toast(errText(error), { type: 'error', ms: 7000 });
          if (!data.session) showSent('Para confirmar que o email é teu, carrega no link (só desta vez). Depois entras sempre com a palavra-passe.');
        });
      },
    }, 'Criar conta nova');
    const magic = h('button', {
      type: 'button', class: 'link small', onclick: () => {
        if (!need()) return;
        busy(magic, async () => {
          const { error } = await sb.auth.signInWithOtp({ email: email.value.trim(), options: { emailRedirectTo: redirect } });
          if (error) return toast(errText(error), { type: 'error', ms: 7000 });
          showSent();
        });
      },
    }, 'Sem palavra-passe? Receber um link por email');

    const form = h('form', {
      class: 'stack', onsubmit: (e) => {
        e.preventDefault();
        if (!need()) return;
        if (!pass.value) return pass.focus();
        busy(signIn, async () => {
          const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
          if (error) toast(errText(error), { type: 'error', ms: 8000 });
        });
      },
    }, field('Email', email), field('Palavra-passe', pass), signIn, signUp, magic);
    screen(root, h('h1', {}, 'Entrar'), h('p', { class: 'muted' }, 'Entra com o teu email e palavra-passe. Só é preciso fazer isto uma vez em cada dispositivo.'), form, sent);
  });
}

function chooseHousehold(root, sb, user) {
  return new Promise((resolve) => {
    const name = h('input', { required: true, placeholder: 'Ex.: Nuno', value: user.email.split('@')[0] });
    const house = h('input', { placeholder: 'Ex.: Casa Costa' });
    const code = h('input', { placeholder: 'Ex.: 4F9A12BC', style: { textTransform: 'uppercase' } });
    const finish = async (rpc, args) => {
      if (!name.value.trim()) return toast('Indica o teu nome', { type: 'error' });
      const { data: id, error } = await sb.rpc(rpc, { ...args, p_display_name: name.value.trim() });
      if (error) return toast(error.message, { type: 'error' });
      const { data: hh } = await sb.from('households').select('id, name, invite_code').eq('id', id).single();
      resolve({ household_id: id, display_name: name.value.trim(), households: hh });
    };
    screen(root,
      h('h1', {}, 'Bem-vindo(a)!'),
      field('Como te chamas?', name, 'Aparece no histórico ("Rita gastou 1 leite").'),
      h('div', { class: 'auth-choice' },
        h('div', { class: 'stack' }, h('h3', {}, icon('home'), ' Criar casa nova'), field('Nome da casa', house),
          h('button', { class: 'btn primary block', onclick: () => finish('create_household', { p_name: house.value }) }, 'Criar')),
        h('div', { class: 'stack' }, h('h3', {}, icon('users'), ' Juntar-me à família'), field('Código de convite', code, 'Quem criou a casa encontra-o em Mais → Família.'),
          h('button', { class: 'btn block', onclick: () => finish('join_household', { p_code: code.value }) }, 'Entrar na casa'))));
  });
}
