/** Linha digitada: instante em que começa e duração da digitação, em ms. */
export type TypedLine = { text: string; at: number; typing: number };

/** Ritmo das animações dos cards "Na prática", em milissegundos. */
export const terminalTiming = {
  /** Digitação de um comando (`$ git diff`), por caractere. */
  commandPerChar: 45,
  /** Pausa entre o fim do comando e a saída. */
  afterCommand: 300,
  /** Intervalo entre linhas de diff reveladas em sequência. */
  lineStep: 160,
  /** Tempo de leitura antes de o card do bug avançar de etapa. */
  hold: 1800,
};

/**
 * Distribui a digitação de um texto, linha a linha, dentro de `budget` ms
 * (no máximo `maxPerChar` ms por caractere), para que blocos longos não
 * demorem mais que blocos curtos. Função pura: o servidor e o navegador
 * geram o mesmo HTML.
 */
export function typeLines(
  text: string,
  { start = 250, budget = 2200, maxPerChar = 22, pause = 60 } = {},
) {
  const lines = text.split('\n');
  const chars = lines.reduce((total, line) => total + line.length, 0);
  const perChar = Math.min(maxPerChar, budget / Math.max(chars, 1));
  let time = start;
  const typed = lines.map((line): TypedLine => {
    const typing = Math.round(line.length * perChar);
    const entry = { text: line, at: time, typing };
    if (line) time += typing + pause;
    return entry;
  });
  return { lines: typed, end: time };
}

/** Comando digitado em ritmo de terminal, seguido de uma pausa. */
export function typeCommand(text: string, start = 200) {
  const line = {
    text,
    at: start,
    typing: text.length * terminalTiming.commandPerChar,
  };
  return { line, end: start + line.typing + terminalTiming.afterCommand };
}

/** Instantes de linhas reveladas uma a uma. */
export function staggerLines(count: number, start: number) {
  const times = Array.from(
    { length: count },
    (_, index) => start + index * terminalTiming.lineStep,
  );
  return { times, end: start + count * terminalTiming.lineStep };
}
