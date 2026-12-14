// OtoDita — sugestões de códigos CID-10-CM (ICD-10-CM) para diagnósticos frequentes de ORL.
// São apenas sugestões: confirme sempre o código no SClinico / codificação do hospital.
import { normalize } from './orl.js';

// lat: códigos por lateralidade { d, e, b, u } (direito, esquerdo, bilateral, não especificado)
const CODES = [
  { k: ['rolhao de cerumen', 'rolhao ceruminoso', 'cerumen impactado', 'rolhao'], name: 'Cerúmen impactado', lat: { d: 'H61.21', e: 'H61.22', b: 'H61.23', u: 'H61.20' } },
  { k: ['otomicose'], name: 'Otomicose', code: 'B36.9', note: 'micose superficial; confirmar' },
  { k: ['otite externa'], name: 'Otite externa', lat: { d: 'H60.91', e: 'H60.92', b: 'H60.93', u: 'H60.90' } },
  { k: ['otite media aguda supurada', 'otite media aguda supurativa', 'otite media aguda'], name: 'Otite média aguda supurativa', lat: { d: 'H66.001', e: 'H66.002', b: 'H66.003', u: 'H66.009' } },
  { k: ['otite media serosa cronica', 'otite seromucosa cronica', 'otite media com efusao cronica'], name: 'Otite média serosa crónica', lat: { d: 'H65.21', e: 'H65.22', b: 'H65.23', u: 'H65.20' } },
  { k: ['otite media serosa', 'otite seromucosa', 'otite media com efusao', 'otite media seromucosa'], name: 'Otite média serosa aguda', lat: { d: 'H65.01', e: 'H65.02', b: 'H65.03', u: 'H65.00' } },
  { k: ['otite media cronica supurada', 'otite media cronica simples', 'otite media cronica'], name: 'Otite média crónica supurativa tubotimpânica', lat: { d: 'H66.11', e: 'H66.12', b: 'H66.13', u: 'H66.10' } },
  { k: ['colesteatoma'], name: 'Colesteatoma do ouvido médio', lat: { d: 'H71.91', e: 'H71.92', b: 'H71.93', u: 'H71.90' } },
  { k: ['perfuracao timpanica', 'perfuracao da membrana timpanica', 'perfuracao da mt'], name: 'Perfuração da membrana timpânica', lat: { d: 'H72.91', e: 'H72.92', b: 'H72.93', u: 'H72.90' } },
  { k: ['timpanosclerose', 'miringosclerose'], name: 'Timpanosclerose', lat: { d: 'H74.01', e: 'H74.02', b: 'H74.03', u: 'H74.09' } },
  { k: ['disfuncao tubar', 'disfuncao da trompa', 'disfuncao da tuba'], name: 'Disfunção da trompa de Eustáquio', lat: { d: 'H69.81', e: 'H69.82', b: 'H69.83', u: 'H69.80' } },
  { k: ['otosclerose', 'otospongiose'], name: 'Otosclerose', lat: { d: 'H80.91', e: 'H80.92', b: 'H80.93', u: 'H80.90' } },
  { k: ['otalgia'], name: 'Otalgia', lat: { d: 'H92.01', e: 'H92.02', b: 'H92.03', u: 'H92.09' } },
  { k: ['surdez subita', 'hipoacusia subita', 'hipoacusia neurossensorial subita'], name: 'Hipoacusia súbita idiopática', lat: { d: 'H91.21', e: 'H91.22', b: 'H91.23', u: 'H91.20' } },
  { k: ['presbiacusia'], name: 'Presbiacusia', lat: { d: 'H91.11', e: 'H91.12', b: 'H91.13', u: 'H91.10' } },
  { k: ['hipoacusia neurossensorial', 'surdez neurossensorial', 'perda auditiva neurossensorial'], name: 'Hipoacusia neurossensorial', lat: { d: 'H90.41', e: 'H90.42', b: 'H90.3', u: 'H90.5' } },
  { k: ['hipoacusia de transmissao', 'hipoacusia condutiva', 'surdez de transmissao'], name: 'Hipoacusia de transmissão', lat: { d: 'H90.11', e: 'H90.12', b: 'H90.0', u: 'H90.2' } },
  { k: ['hipoacusia mista', 'surdez mista'], name: 'Hipoacusia mista', lat: { d: 'H90.71', e: 'H90.72', b: 'H90.6', u: 'H90.8' } },
  { k: ['hipoacusia', 'surdez'], name: 'Hipoacusia não especificada', lat: { d: 'H91.91', e: 'H91.92', b: 'H91.93', u: 'H91.90' } },
  { k: ['acufeno', 'acufenos', 'tinnitus', 'zumbido'], name: 'Acufeno', lat: { d: 'H93.11', e: 'H93.12', b: 'H93.13', u: 'H93.19' } },
  { k: ['vppb', 'vertigem posicional paroxistica benigna'], name: 'VPPB', lat: { d: 'H81.11', e: 'H81.12', b: 'H81.13', u: 'H81.10' } },
  { k: ['doenca de meniere', 'meniere', 'hidropsia endolinfatica'], name: 'Doença de Ménière', lat: { d: 'H81.01', e: 'H81.02', b: 'H81.03', u: 'H81.09' } },
  { k: ['neuronite vestibular', 'nevrite vestibular', 'neurite vestibular'], name: 'Neuronite vestibular', lat: { d: 'H81.21', e: 'H81.22', b: 'H81.23', u: 'H81.20' } },
  { k: ['labirintite'], name: 'Labirintite', lat: { d: 'H83.01', e: 'H83.02', b: 'H83.03', u: 'H83.09' } },
  { k: ['vertigem central', 'vertigem de origem central'], name: 'Vertigem de origem central', code: 'H81.4' },
  { k: ['tonturas', 'desequilibrio', 'vertigem'], name: 'Tonturas e vertigem (sintoma)', code: 'R42' },
  { k: ['schwannoma vestibular', 'neurinoma do acustico', 'schwannoma do vestibular'], name: 'Schwannoma vestibular (neoplasia benigna de nervo craniano)', code: 'D33.3' },
  { k: ['paralisia de bell', 'paralisia facial periferica', 'paresia facial periferica'], name: 'Paralisia de Bell', code: 'G51.0' },
  { k: ['rinossinusite aguda', 'sinusite aguda'], name: 'Sinusite aguda', code: 'J01.90' },
  { k: ['rinossinusite cronica com polipos', 'polipose nasossinusal', 'polipose nasal', 'polipos nasais', 'polipo nasal'], name: 'Pólipo nasal', code: 'J33.9' },
  { k: ['rinossinusite cronica', 'sinusite cronica'], name: 'Sinusite crónica', code: 'J32.9' },
  { k: ['desvio septal', 'desvio do septo', 'septo desviado'], name: 'Desvio do septo nasal', code: 'J34.2' },
  { k: ['hipertrofia dos cornetos', 'hipertrofia de cornetos', 'hipertrofia turbinal'], name: 'Hipertrofia dos cornetos', code: 'J34.3' },
  { k: ['rinite alergica'], name: 'Rinite alérgica', code: 'J30.9' },
  { k: ['rinite cronica', 'rinite vasomotora', 'rinite nao alergica'], name: 'Rinite crónica', code: 'J31.0' },
  { k: ['epistaxe'], name: 'Epistaxe', code: 'R04.0' },
  { k: ['anosmia'], name: 'Anosmia', code: 'R43.0' },
  { k: ['hiposmia', 'parosmia'], name: 'Alteração do olfato', code: 'R43.8' },
  { k: ['abcesso periamigdalino', 'abcesso peritonsilar', 'fleimao periamigdalino'], name: 'Abcesso periamigdalino', code: 'J36' },
  { k: ['amigdalite cronica', 'amigdalites de repeticao', 'amigdalites recorrentes', 'amigdalite recorrente'], name: 'Amigdalite crónica', code: 'J35.01' },
  { k: ['amigdalite aguda', 'amigdalite'], name: 'Amigdalite aguda', code: 'J03.90' },
  { k: ['faringite aguda', 'faringite'], name: 'Faringite aguda', code: 'J02.9' },
  { k: ['hipertrofia adenoamigdalina', 'hipertrofia das amigdalas e adenoides', 'hipertrofia adenoamigdalar'], name: 'Hipertrofia das amígdalas com hipertrofia dos adenoides', code: 'J35.3' },
  { k: ['hipertrofia dos adenoides', 'hipertrofia adenoideia', 'adenoides hipertrofiados'], name: 'Hipertrofia dos adenoides', code: 'J35.2' },
  { k: ['hipertrofia amigdalina', 'hipertrofia das amigdalas'], name: 'Hipertrofia das amígdalas', code: 'J35.1' },
  { k: ['sindrome de apneia obstrutiva do sono', 'apneia obstrutiva do sono', 'saos'], name: 'Apneia obstrutiva do sono', code: 'G47.33' },
  { k: ['roncopatia', 'ressonar'], name: 'Roncopatia', code: 'R06.83' },
  { k: ['nodulos vocais', 'nodulos das pregas vocais', 'nodulos das cordas vocais'], name: 'Nódulos das pregas vocais', code: 'J38.2' },
  { k: ['polipo vocal', 'polipo da prega vocal', 'polipo da corda vocal', 'polipo laringeo'], name: 'Pólipo da prega vocal / laringe', code: 'J38.1' },
  { k: ['edema de reinke'], name: 'Edema de Reinke (edema da laringe)', code: 'J38.4' },
  { k: ['paralisia da prega vocal bilateral', 'paralisia bilateral das pregas vocais', 'paralisia laringea bilateral'], name: 'Paralisia bilateral das pregas vocais', code: 'J38.02' },
  { k: ['paralisia da prega vocal', 'paralisia da corda vocal', 'paresia da prega vocal', 'paralisia laringea'], name: 'Paralisia unilateral da prega vocal', code: 'J38.01' },
  { k: ['laringite cronica'], name: 'Laringite crónica', code: 'J37.0' },
  { k: ['laringite aguda', 'laringite'], name: 'Laringite aguda', code: 'J04.0' },
  { k: ['refluxo laringofaringeo', 'refluxo gastroesofagico', 'rge', 'rfl'], name: 'Doença de refluxo gastroesofágico sem esofagite', code: 'K21.9' },
  { k: ['disfonia'], name: 'Disfonia', code: 'R49.0' },
  { k: ['carcinoma da laringe', 'neoplasia da laringe', 'cancro da laringe'], name: 'Neoplasia maligna da laringe', code: 'C32.9' },
  { k: ['disfagia'], name: 'Disfagia', code: 'R13.10' },
  { k: ['adenopatia cervical', 'adenomegalia cervical', 'adenopatias cervicais'], name: 'Adenomegalia localizada', code: 'R59.0' },
  { k: ['nodulo tiroideu', 'nodulo da tiroide'], name: 'Nódulo tiroideu único não tóxico', code: 'E04.1' },
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPILED = CODES.map((c) => ({ ...c, res: c.k.map((k) => new RegExp('(?<![a-z])' + esc(k) + '(?![a-z])')) }));

function side(n) {
  if (/bilatera|ambos os|ambas as/.test(n)) return 'b';
  const d = /direit|\bod\b/.test(n); const e = /esquerd|\boe\b/.test(n);
  if (d && e) return 'b';
  if (d) return 'd';
  if (e) return 'e';
  return 'u';
}

/** Divide o texto do diagnóstico em diagnósticos individuais. */
export function splitDiagnoses(text) {
  return (text || '').split(/[;\n]+|\.\s+/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean);
}

/**
 * Sugere códigos para cada diagnóstico.
 * @returns [{ clause, code, name, side }]
 */
export function suggestCodes(diagText) {
  const out = [];
  for (const clause of splitDiagnoses(diagText)) {
    if (/\(CID-10[^)]*\)/.test(clause)) continue; // já codificado
    const n = normalize(clause);
    const match = COMPILED.find((c) => c.res.some((r) => r.test(n)));
    if (!match) continue;
    const sd = side(n);
    const code = match.code || match.lat[sd];
    const sideLabel = match.lat ? { d: 'direito', e: 'esquerdo', b: 'bilateral', u: 'lado não especificado' }[sd] : '';
    out.push({ clause, code, name: match.name + (sideLabel ? ` — ${sideLabel}` : ''), note: match.note });
  }
  return out;
}

/** Acrescenta o código ao diagnóstico correspondente no texto. */
export function applyCode(diagText, clause, code) {
  const tag = ` (CID-10: ${code})`;
  const i = diagText.indexOf(clause);
  if (i < 0) return diagText.trim() + tag;
  return diagText.slice(0, i + clause.length) + tag + diagText.slice(i + clause.length);
}
