// OtoDita — documentos gerados a partir do registo (com IA local ou por modelo fixo)
import { SECTIONS } from './orl.js';

export const DOCS = [
  {
    id: 'mf', name: 'Informação clínica para o médico de família',
    prompt: 'Redige uma informação clínica (carta) de um médico otorrinolaringologista para o médico de família, em português europeu, tom profissional e conciso. Inclui: motivo de consulta, achados relevantes, diagnóstico, plano/terapêutica e seguimento, e o que se pede ao médico de família (se aplicável). Começa por "Exmo(a). Colega," e termina com "Com os melhores cumprimentos,". Não inventes dados; não incluas nome do doente (usa "o(a) doente").',
  },
  {
    id: 'mcdt', name: 'Justificação de pedido de MCDT',
    prompt: 'Redige uma justificação clínica curta (3 a 5 linhas) para os exames complementares pedidos no plano, em português europeu, adequada ao campo "informação clínica" de uma requisição. Indica o quadro clínico, a suspeita diagnóstica e o objetivo do exame. Não inventes exames que não estejam no plano.',
  },
  {
    id: 'doente', name: 'Resumo para o doente',
    prompt: 'Escreve um resumo da consulta para entregar ao doente, em português europeu, linguagem simples e sem jargão médico (explica termos técnicos entre parênteses). Inclui: o que foi encontrado, o diagnóstico explicado, como fazer a medicação (dose, quando, quanto tempo), cuidados a ter, sinais de alarme e quando voltar. Usa frases curtas e listas. Não inventes informação.',
    needsAI: true,
  },
];

export function noteToPlainText(note) {
  return SECTIONS.filter((s) => (note[s.id] || '').trim()).map((s) => `${s.label}: ${note[s.id].trim()}`).join('\n');
}

export function docMessages(docId, note) {
  const d = DOCS.find((x) => x.id === docId);
  return [
    { role: 'system', content: `${d.prompt}\nResponde apenas com o texto final, sem títulos adicionais, sem markdown (sem **, #) e sem comentários.` },
    { role: 'user', content: `Registo da consulta de ORL:\n"""\n${noteToPlainText(note)}\n"""` },
  ];
}

const join = (...xs) => xs.map((x) => (x || '').trim()).filter(Boolean).join(' ');

/** Versão sem IA (modelo fixo) para quando a IA local não está disponível. */
export function docFallback(docId, note) {
  const g = (id) => (note[id] || '').trim();
  const exam = SECTIONS.filter((s) => s.group === 'O' && g(s.id)).map((s) => `${s.short}: ${g(s.id)}`).join('\n');
  if (docId === 'mf') {
    return [
      'Exmo(a). Colega,',
      '',
      `Observei em consulta de Otorrinolaringologia o(a) doente${g('motivo') ? ` por ${g('motivo').replace(/\.$/, '').toLowerCase()}` : ''}.`,
      g('hda') && `\nHistória: ${g('hda')}`,
      exam && `\nObservação:\n${exam}`,
      g('diagnostico') && `\nDiagnóstico: ${g('diagnostico')}`,
      (g('plano') || g('seguimento')) && `\nPlano: ${join(g('plano'), g('seguimento'))}`,
      '',
      'Com os melhores cumprimentos,',
    ].filter((x) => x !== false && x !== '' ? x : x === '').join('\n').replace(/\n{3,}/g, '\n\n');
  }
  if (docId === 'mcdt') {
    return join(
      g('hda') && `Quadro clínico: ${g('hda')}`,
      g('diagnostico') && `Hipótese diagnóstica: ${g('diagnostico')}`,
      g('plano') && `Pedido: ${g('plano')}`,
    );
  }
  return '';
}
