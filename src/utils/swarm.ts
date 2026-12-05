import { checkMark } from './checkMark';

/** Área do canvas, em pixels CSS. */
export type Bounds = { width: number; height: number };
/** Quadrado onde o ✓ se forma, em pixels CSS a partir do canto do canvas. */
export type Box = { x: number; y: number; size: number };
export type Point = { x: number; y: number };

/** Tempos da animação, em milissegundos. */
export const swarmTiming = {
  /** Espera máxima de cada agente, ainda vagando, antes de procurar seu lugar. */
  stagger: 700,
  /**
   * Sem interação, quem ainda não chegou assume o lugar aqui: o movimento
   * automático dura menos de 5 s (WCAG 2.2.2).
   */
  limit: 4500,
  /** Passo fixo da simulação: o resultado não depende da taxa de quadros. */
  step: 1000 / 60,
};

/** Comportamento dos agentes, em pixels CSS e segundos. */
const physics = {
  maxSpeed: 650,
  /** Aceleração máxima para corrigir o rumo: as curvas dos caminhos. */
  maxForce: 2600,
  /** Distância em que o agente começa a frear. */
  slowRadius: 90,
  /** Agitação enquanto vaga, antes de procurar o lugar. */
  wander: 1400,
  drag: 2.5,
  /** Chegou: a menos disso do lugar e quase parado. */
  arrival: 0.6,
  rest: 12,
  /** Empurrão do ponteiro, no centro do toque. */
  repel: 12000,
  /** Raio do toque, como fração do lado do ✓. */
  reach: 0.35,
};

/** Cor de cada nível, do vermelho (longe, "falhou") ao verde (no lugar, "passou"). */
export const swarmColors = {
  fail: [3, 92, 63],
  pass: [128, 49, 49],
  levels: 8,
} as const;

const palette = Array.from({ length: swarmColors.levels }, (_, level) => {
  const t = level / (swarmColors.levels - 1);
  const [h, s, l] = swarmColors.fail.map(
    (from, index) => from + (swarmColors.pass[index] - from) * t,
  );
  // Quem ainda se move fica um pouco transparente sobre o texto.
  const alpha = level === swarmColors.levels - 1 ? 1 : 0.8;
  return `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${alpha})`;
});

/** Gerador pseudoaleatório com semente (mulberry32): testes reproduzíveis. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distância de um ponto do quadrado de lado 1 até a linha central do ✓. */
export function distanceToCheck(x: number, y: number) {
  const { points } = checkMark;
  let best = Infinity;
  for (let index = 1; index < points.length; index++) {
    const [ax, ay] = points[index - 1];
    const [bx, by] = points[index];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)),
    );
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

let lattice: Float32Array | undefined;

/**
 * Pontos da grade dentro do traço do ✓, no quadrado de lado 1 (x e y
 * alternados). Cada um é o lugar de um agente: o ✓ final é "pixelado".
 */
export function checkLattice() {
  if (lattice) return lattice;
  const { grid, thickness } = checkMark;
  const points: number[] = [];
  for (let row = 0; row < grid; row++)
    for (let column = 0; column < grid; column++) {
      const x = (column + 0.5) / grid;
      const y = (row + 0.5) / grid;
      if (distanceToCheck(x, y) <= thickness / 2) points.push(x, y);
    }
  lattice = Float32Array.from(points);
  return lattice;
}

/**
 * Agentes que saem do caos e formam o ✓. Cada um segue regras simples (vagar,
 * procurar seu lugar, frear ao chegar e fugir do ponteiro); o ✓ surge do
 * conjunto. Só cálculo: quem desenha é `drawSwarm`.
 */
export class Swarm {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  /** Lugar de cada agente no ✓. */
  readonly tx: Float32Array;
  readonly ty: Float32Array;
  /** Quanto cada agente vaga antes de procurar o lugar, em ms. */
  readonly delay: Float32Array;
  readonly arrived: Uint8Array;
  /** Tempo desde o início ou a última interação, em ms. */
  elapsed = 0;
  /** Ponteiro sobre a área (mouse ou toque), em pixels CSS. */
  pointer: Point | null = null;
  bounds: Bounds;
  /** Lado do quadrado de cada agente, em pixels CSS. */
  dot = 1;
  private reach = 0;
  private fade = 1;
  /** Ponto da grade de cada agente: sorteado, para os caminhos se cruzarem. */
  private readonly order: Uint32Array;
  private readonly random: () => number;

  constructor(bounds: Bounds, box: Box, random: () => number) {
    this.count = checkLattice().length / 2;
    this.x = new Float32Array(this.count);
    this.y = new Float32Array(this.count);
    this.vx = new Float32Array(this.count);
    this.vy = new Float32Array(this.count);
    this.tx = new Float32Array(this.count);
    this.ty = new Float32Array(this.count);
    this.delay = new Float32Array(this.count);
    this.arrived = new Uint8Array(this.count);
    this.order = new Uint32Array(this.count);
    this.bounds = bounds;
    this.random = random;
    for (let index = 0; index < this.count; index++) this.order[index] = index;
    for (let index = this.count - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [this.order[index], this.order[other]] = [
        this.order[other],
        this.order[index],
      ];
    }
    this.place(box);
    this.scatter();
  }

  /** Posiciona o ✓ (o lugar de cada agente) no quadrado `box`. */
  private place(box: Box) {
    const unit = checkLattice();
    for (let index = 0; index < this.count; index++) {
      const point = this.order[index] * 2;
      this.tx[index] = box.x + unit[point] * box.size;
      this.ty[index] = box.y + unit[point + 1] * box.size;
    }
    this.dot = (box.size / checkMark.grid) * checkMark.dot;
    this.reach = box.size * physics.reach;
    this.fade = box.size;
  }

  /** Espalha os agentes pela área toda, cada um num rumo: o caos. */
  scatter() {
    const { width, height } = this.bounds;
    for (let index = 0; index < this.count; index++) {
      this.x[index] = this.random() * width;
      this.y[index] = this.random() * height;
      const angle = this.random() * Math.PI * 2;
      const speed = this.random() * physics.maxSpeed * 0.4;
      this.vx[index] = Math.cos(angle) * speed;
      this.vy[index] = Math.sin(angle) * speed;
      this.delay[index] = this.random() * swarmTiming.stagger;
      this.arrived[index] = 0;
    }
    this.elapsed = 0;
  }

  /** Todos no lugar, parados: o ✓ pronto. */
  settle() {
    this.x.set(this.tx);
    this.y.set(this.ty);
    this.vx.fill(0);
    this.vy.fill(0);
    this.arrived.fill(1);
  }

  get settled() {
    return this.arrived.every(Boolean);
  }

  /** A área mudou de tamanho: o ✓ vai para o novo quadrado. */
  resize(bounds: Bounds, box: Box) {
    const settled = this.settled;
    this.bounds = bounds;
    this.place(box);
    if (settled) this.settle();
    else this.arrived.fill(0);
  }

  /**
   * Interação: o ponteiro entra, se move ou sai (`null`). Recomeça a contagem
   * do limite, sem a espera inicial de cada agente.
   */
  disturb(pointer: Point | null) {
    this.pointer = pointer;
    this.elapsed = swarmTiming.stagger;
  }

  /** Avança a simulação `dt` ms. Retorna se algo ainda se move. */
  step(dt: number) {
    this.elapsed += dt;
    if (this.elapsed >= swarmTiming.limit && !this.pointer) {
      this.settle();
      return false;
    }
    const seconds = dt / 1000;
    const { pointer, reach } = this;
    const steer = physics.maxForce * seconds;
    const damping = Math.max(0, 1 - physics.drag * seconds);
    let moving = false;
    for (let index = 0; index < this.count; index++) {
      let x = this.x[index];
      let y = this.y[index];
      let vx = this.vx[index];
      let vy = this.vy[index];
      if (pointer) {
        const px = x - pointer.x;
        const py = y - pointer.y;
        const distance = Math.hypot(px, py);
        if (distance < reach) {
          const push = physics.repel * (1 - distance / reach) ** 2 * seconds;
          if (distance > 0.01) {
            vx += (px / distance) * push;
            vy += (py / distance) * push;
          } else vy -= push;
          this.arrived[index] = 0;
        }
      }
      if (this.arrived[index]) continue;
      if (this.elapsed < this.delay[index]) {
        // Ainda no caos: vaga sem rumo.
        vx =
          (vx + (this.random() - 0.5) * 2 * physics.wander * seconds) * damping;
        vy =
          (vy + (this.random() - 0.5) * 2 * physics.wander * seconds) * damping;
      } else {
        const dx = this.tx[index] - x;
        const dy = this.ty[index] - y;
        const distance = Math.hypot(dx, dy);
        if (distance < physics.arrival && Math.hypot(vx, vy) < physics.rest) {
          this.x[index] = this.tx[index];
          this.y[index] = this.ty[index];
          this.vx[index] = 0;
          this.vy[index] = 0;
          this.arrived[index] = 1;
          continue;
        }
        // Procura o lugar e freia ao se aproximar ("arrive", de Reynolds).
        const desired =
          (physics.maxSpeed * Math.min(1, distance / physics.slowRadius)) /
          (distance || 1);
        let sx = dx * desired - vx;
        let sy = dy * desired - vy;
        const force = Math.hypot(sx, sy);
        if (force > steer) {
          sx *= steer / force;
          sy *= steer / force;
        }
        vx += sx;
        vy += sy;
      }
      x += vx * seconds;
      y += vy * seconds;
      this.x[index] = x;
      this.y[index] = y;
      this.vx[index] = vx;
      this.vy[index] = vy;
      moving = true;
    }
    return moving;
  }

  /** Nível de cor do agente: 0 longe do lugar, o último quando chegou. */
  level(index: number) {
    const last = swarmColors.levels - 1;
    if (this.arrived[index]) return last;
    const distance = Math.hypot(
      this.tx[index] - this.x[index],
      this.ty[index] - this.y[index],
    );
    return Math.min(
      last - 1,
      Math.floor((1 - Math.min(1, distance / this.fade)) * last),
    );
  }
}

/** Desenha os agentes como quadrados, agrupados por cor. */
export function drawSwarm(context: CanvasRenderingContext2D, swarm: Swarm) {
  const { width, height } = swarm.bounds;
  context.clearRect(0, 0, width, height);
  const size = Math.max(swarm.dot, 1);
  const half = size / 2;
  const levels = new Uint8Array(swarm.count);
  for (let index = 0; index < swarm.count; index++)
    levels[index] = swarm.level(index);
  for (let level = 0; level < palette.length; level++) {
    context.fillStyle = palette[level];
    for (let index = 0; index < swarm.count; index++)
      if (levels[index] === level)
        context.fillRect(
          swarm.x[index] - half,
          swarm.y[index] - half,
          size,
          size,
        );
  }
}
