/**
 * Forma do ✓ do Contato num quadrado de lado 1, compartilhada pelo SVG
 * estático e pela simulação dos agentes (utils/swarm.ts), para que os dois
 * desenhem o mesmo ✓.
 */
export const checkMark = {
  /** Pontos do traço: canto esquerdo, vértice de baixo e ponta direita. */
  points: [
    [0.12, 0.55],
    [0.4, 0.82],
    [0.88, 0.2],
  ],
  /** Espessura do traço, com pontas e junção arredondadas. */
  thickness: 0.13,
  /** Pontos por lado na grade: cada agente ocupa um ponto da grade. */
  grid: 90,
  /** Lado do quadrado de cada agente, como fração do espaço da grade. */
  dot: 0.62,
} as const;
