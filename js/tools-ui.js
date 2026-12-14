// OtoDita — janelas de ferramentas: audiograma/impedancimetria, escalas e documentos
import { FREQS, BONE_FREQS, EARS, TYMP_TYPES, audiogramText, audiogramSvg, analyzeEar } from './audiogram.js';
import { SCALES, SCALE_BY_ID, scoreScale, scaleText } from './scales.js';
import { DOCS, docMessages, docFallback } from './documents.js';
import { generateText } from './llm.js';
import { copyText } from './sclinico.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let deps = {};
/** deps: { toast, toastError, getSettings, isAiOnline } */
export function initTools(d) {
  deps = d;
  buildAudioDialog();
  buildScaleDialog();
  buildDocDialog();
}

function makeDialog(id, title, body, footer) {
  const dlg = document.createElement('dialog');
  dlg.id = id;
  dlg.className = 'dlg';
  dlg.innerHTML = `
    <form method="dialog" class="dlg-head"><h2>${title}</h2><button class="icon-btn" value="close" aria-label="Fechar">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4Z"/></svg></button></form>
    <div class="dlg-body">${body}</div>
    <div class="dlg-foot">${footer}</div>`;
  document.body.appendChild(dlg);
  return dlg;
}

/* =========================== AUDIOGRAMA =========================== */
let audio = emptyAudio();
let audioTarget = null;
function emptyAudio() {
  return { od: { air: {}, bone: {} }, oe: { air: {}, bone: {} } };
}

function buildAudioDialog() {
  const rows = EARS.flatMap((e) => [
    { ear: e, kind: 'air', label: `${e.label} — via aérea` },
    { ear: e, kind: 'bone', label: `${e.label} — via óssea` },
  ]);
  const table = `
    <div class="ag-wrap"><table class="ag-table">
      <thead><tr><th>dB HL</th>${FREQS.map((f) => `<th>${f >= 1000 ? f / 1000 + ' k' : f}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.ear.id}"><th>${r.label}</th>${FREQS.map((f) => (r.kind === 'bone' && !BONE_FREQS.includes(f)
        ? '<td></td>'
        : `<td><input type="number" inputmode="numeric" min="-10" max="120" step="5" data-ear="${r.ear.id}" data-kind="${r.kind}" data-f="${f}"></td>`)).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  const extra = EARS.map((e) => `
    <fieldset class="ag-ear ${e.id}"><legend>${e.label} (${e.name})</legend>
      <label>SRT (dB)<input type="number" step="5" data-ear="${e.id}" data-x="srt"></label>
      <label>Discriminação máx. (%)<input type="number" min="0" max="100" step="5" data-ear="${e.id}" data-x="disc"></label>
      <label>Timpanograma<select data-ear="${e.id}" data-x="tymp"><option value="">—</option>${TYMP_TYPES.map((t) => `<option>${t}</option>`).join('')}</select></label>
      <label>Reflexos estapédicos<select data-ear="${e.id}" data-x="reflex"><option value="">—</option><option>presentes</option><option>ausentes</option><option>presentes com limiar elevado</option><option>não avaliados</option></select></label>
    </fieldset>`).join('');
  const body = `
    <p class="note">Introduza os limiares em dB HL (passo de 5). Grau segundo a classificação BIAP (média de 500, 1000, 2000 e 4000 Hz). Tipo: gap aéreo-ósseo ≥ 15 dB.</p>
    ${table}
    <div class="ag-grid2">
      <div><div id="agSvg"></div><p class="ag-legend"><span class="od">○ OD</span> <span class="oe">✕ OE</span> · &lt; &gt; via óssea</p></div>
      <div>${extra}</div>
    </div>
    <label class="field-label">Texto a inserir <span class="muted">(pode editar)</span></label>
    <textarea id="agText" rows="4"></textarea>`;
  const dlg = makeDialog('dlgAudio', 'Audiograma e impedancimetria', body,
    `<button class="btn ghost" id="agClear">Limpar</button><span class="spacer"></span>
     <button class="btn" id="agCancel">Cancelar</button><button class="btn primary" id="agInsert">Inserir em «Exames complementares»</button>`);
  dlg.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'agText') { el.dataset.edited = '1'; return; }
    const ear = el.dataset.ear;
    if (!ear) return;
    if (el.dataset.kind) audio[ear][el.dataset.kind][el.dataset.f] = el.value;
    else audio[ear][el.dataset.x] = el.value;
    refreshAudio();
  });
  dlg.addEventListener('change', (e) => e.target.dispatchEvent(new Event('input', { bubbles: true })));
  $('#agCancel').onclick = () => dlg.close();
  $('#agClear').onclick = () => { audio = emptyAudio(); fillAudioInputs(); refreshAudio(true); };
  $('#agInsert').onclick = () => {
    const t = $('#agText').value.trim();
    if (!t) return deps.toast('Introduza pelo menos os limiares da via aérea.');
    audioTarget?.insert('complementares', t);
    dlg.close();
    deps.toast('Resultado do audiograma inserido.');
  };
}

function fillAudioInputs() {
  $$('#dlgAudio [data-ear]').forEach((el) => {
    const a = audio[el.dataset.ear];
    el.value = el.dataset.kind ? (a[el.dataset.kind][el.dataset.f] ?? '') : (a[el.dataset.x] ?? '');
  });
}

function refreshAudio(force = false) {
  $('#agSvg').innerHTML = audiogramSvg(audio);
  const ta = $('#agText');
  if (force || !ta.dataset.edited) { ta.value = audiogramText(audio); delete ta.dataset.edited; }
  // destaca o resumo de cada ouvido na legenda da tabela
  for (const e of EARS) {
    const r = analyzeEar(audio[e.id]);
    const lg = $(`#dlgAudio .ag-ear.${e.id} legend`);
    lg.textContent = `${e.label} (${e.name})${r.ptaAir != null ? ` — média ${r.ptaAir} dB` : ''}`;
  }
}

export function openAudiogram(target) {
  audioTarget = target;
  fillAudioInputs();
  refreshAudio(true);
  $('#dlgAudio').showModal();
}

/* ============================= ESCALAS ============================= */
let answers = {};
let scaleTarget = null;
let currentScale = SCALES[0].id;

function buildScaleDialog() {
  const body = `
    <div class="scale-tabs">${SCALES.map((s) => `<button type="button" class="chip" data-scale="${s.id}">${s.name}</button>`).join('')}</div>
    <p class="note" id="scHint"></p>
    <div id="scItems" class="sc-items"></div>
    <p class="note">As descrições são resumos para registo das respostas. O doente deve preencher a versão portuguesa validada de cada questionário.</p>`;
  const dlg = makeDialog('dlgScale', 'Escalas e questionários', body,
    `<div class="sc-score" id="scScore"></div><span class="spacer"></span>
     <button class="btn ghost" id="scClear">Limpar escala</button><button class="btn primary" id="scInsert">Inserir em «Escalas»</button>`);
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-scale]');
    if (b) { currentScale = b.dataset.scale; renderScale(); }
  });
  dlg.addEventListener('change', (e) => {
    const el = e.target;
    if (el.name?.startsWith('sc-')) {
      const i = Number(el.name.slice(3));
      (answers[currentScale] ||= [])[i] = Number(el.value);
      updateScore();
    }
  });
  $('#scClear').onclick = () => { answers[currentScale] = []; renderScale(); };
  $('#scInsert').onclick = () => {
    const a = answers[currentScale] || [];
    if (!a.some((v) => v != null)) return deps.toast('Ainda não há respostas nesta escala.');
    scaleTarget?.insert('escalas', scaleText(currentScale, a));
    dlg.close();
    deps.toast(`${SCALE_BY_ID[currentScale].name} inserida no registo.`);
  };
}

function renderScale() {
  const s = SCALE_BY_ID[currentScale];
  $$('#dlgScale [data-scale]').forEach((b) => b.classList.toggle('on', b.dataset.scale === s.id));
  $('#scHint').textContent = `${s.title}. ${s.hint}`;
  const a = answers[s.id] || [];
  $('#scItems').innerHTML = s.items.map((it, i) => `
    <div class="sc-item"><span class="sc-q"><b>${i + 1}.</b> ${esc(it)}${s.sub ? ` <em>(${{ P: 'F', E: 'E', F: 'Fu' }[s.sub[i]]})</em>` : ''}</span>
      <span class="sc-opts">${s.options.map((o) => `<label title="${esc(o.t)}"><input type="radio" name="sc-${i}" value="${o.v}" ${a[i] === o.v ? 'checked' : ''}><span>${esc(String(o.t).split(' — ')[0])}</span></label>`).join('')}</span>
    </div>`).join('');
  $('#scItems').insertAdjacentHTML('afterbegin', `<div class="sc-legend">${s.options.map((o) => esc(String(o.t))).join(' · ')}</div>`);
  updateScore();
}

function updateScore() {
  const r = scoreScale(currentScale, answers[currentScale] || []);
  const s = SCALE_BY_ID[currentScale];
  $('#scScore').innerHTML = `<b>${r.total}</b>/${r.max} · ${esc(r.interpretation)} <span class="muted">(${r.answered}/${s.items.length})</span>`;
}

export function openScales(target, scaleId) {
  scaleTarget = target;
  if (scaleId && SCALE_BY_ID[scaleId]) currentScale = scaleId;
  renderScale();
  $('#dlgScale').showModal();
}

/* ============================ DOCUMENTOS ============================ */
let docAbort = null;
let docNote = null;

function buildDocDialog() {
  const body = `
    <div class="actions doc-pick">${DOCS.map((d) => `<label class="radio"><input type="radio" name="docType" value="${d.id}"${d.id === 'mf' ? ' checked' : ''}> ${esc(d.name)}</label>`).join('')}</div>
    <div class="actions">
      <button class="btn primary" id="docGen">Gerar com IA local</button>
      <button class="btn" id="docBasic">Gerar sem IA (modelo fixo)</button>
      <span class="muted small" id="docStatus"></span>
    </div>
    <textarea id="docText" rows="14" placeholder="O documento aparece aqui. Pode editar antes de copiar."></textarea>
    <p class="note">Reveja sempre o documento antes de o entregar ou registar.</p>`;
  const dlg = makeDialog('dlgDoc', 'Documentos', body,
    `<span class="spacer"></span><button class="btn" id="docClose">Fechar</button><button class="btn primary" id="docCopy">Copiar documento</button>`);
  const type = () => $('input[name=docType]:checked', dlg).value;
  dlg.addEventListener('change', () => { $('#docBasic').disabled = !!DOCS.find((d) => d.id === type()).needsAI; });
  dlg.addEventListener('close', () => docAbort?.abort());
  $('#docClose').onclick = () => dlg.close();
  $('#docCopy').onclick = async () => {
    const t = $('#docText').value.trim();
    if (!t) return deps.toast('Gere primeiro o documento.');
    await copyText(t);
    deps.toast('Documento copiado.');
  };
  $('#docBasic').onclick = () => {
    $('#docText').value = docFallback(type(), docNote);
    $('#docStatus').textContent = 'Gerado por modelo fixo.';
  };
  $('#docGen').onclick = async (e) => {
    const btn = e.currentTarget;
    docAbort = new AbortController();
    btn.classList.add('busy'); btn.disabled = true;
    $('#docText').value = '';
    $('#docStatus').textContent = 'A IA local está a escrever…';
    try {
      const text = await generateText(docMessages(type(), docNote), deps.getSettings(), {
        signal: docAbort.signal,
        onProgress: (n, partial) => { if (partial) $('#docText').value = partial.replace(/<think>[\s\S]*?(<\/think>|$)/g, ''); },
      });
      $('#docText').value = text;
      $('#docStatus').textContent = 'Gerado pela IA local — reveja antes de usar.';
    } catch (err) {
      $('#docStatus').textContent = '';
      deps.toastError(err);
    } finally {
      btn.classList.remove('busy'); btn.disabled = false;
    }
  };
}

export function openDocuments(note) {
  docNote = note;
  $('#docText').value = '';
  $('#docStatus').textContent = deps.isAiOnline() ? '' : 'IA local desligada — use «Gerar sem IA».';
  $('#dlgDoc').showModal();
}

/** Apaga os dados clínicos guardados nas ferramentas (nova consulta). */
export function resetTools() {
  audio = emptyAudio();
  answers = {};
  docNote = null;
}
