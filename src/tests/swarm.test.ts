import { describe, expect, it } from 'vitest';
import { checkMark } from '../utils/checkMark';
import {
  Swarm,
  checkLattice,
  createRandom,
  distanceToCheck,
  drawSwarm,
  swarmTiming,
} from '../utils/swarm';

// Contato no desktop: a seção toda e o quadrado do ✓ à direita.
const bounds = { width: 1200, height: 520 };
const box = { x: 940, y: 140, size: 240 };
const { step, limit, stagger } = swarmTiming;

const arrivedCount = (swarm: Swarm) => swarm.arrived.filter(Boolean).length;

/** Avança até `until` ms (ou até parar) e retorna quando parou. */
function run(swarm: Swarm, until: number) {
  for (let time = 0; time < until; time += step)
    if (!swarm.step(step)) return time + step;
  return null;
}

function atTargets(swarm: Swarm) {
  for (let index = 0; index < swarm.count; index++)
    if (
      swarm.x[index] !== swarm.tx[index] ||
      swarm.y[index] !== swarm.ty[index]
    )
      return false;
  return true;
}

describe('do caos ao ✓', () => {
  it('cada agente tem um ponto da grade dentro do traço do ✓', () => {
    const lattice = checkLattice();
    expect(lattice.length / 2).toBeGreaterThan(1200);
    for (let index = 0; index < lattice.length; index += 2) {
      expect(
        distanceToCheck(lattice[index], lattice[index + 1]),
      ).toBeLessThanOrEqual(checkMark.thickness / 2);
    }
    const swarm = new Swarm(bounds, box, createRandom(1));
    expect(swarm.count).toBe(lattice.length / 2);
    // Os lugares ficam no quadrado do ✓.
    for (let index = 0; index < swarm.count; index++) {
      expect(swarm.tx[index]).toBeGreaterThanOrEqual(box.x);
      expect(swarm.tx[index]).toBeLessThanOrEqual(box.x + box.size);
      expect(swarm.ty[index]).toBeGreaterThanOrEqual(box.y);
      expect(swarm.ty[index]).toBeLessThanOrEqual(box.y + box.size);
    }
  });

  it('começa espalhado e forma o ✓ sozinho, antes do limite, e para', () => {
    const swarm = new Swarm(bounds, box, createRandom(7));
    expect(arrivedCount(swarm)).toBe(0);
    const away = swarm.x.filter((x) => x < box.x).length;
    expect(away / swarm.count).toBeGreaterThan(0.6);

    // Pelos próprios passos, sem o encaixe do limite.
    const stopped = run(swarm, limit);
    expect(stopped).not.toBeNull();
    expect(stopped!).toBeLessThan(limit - 500);
    expect(swarm.settled).toBe(true);
    expect(atTargets(swarm)).toBe(true);
    expect(swarm.step(step)).toBe(false);
  });

  it('quem não chega a tempo assume o lugar no limite: menos de 5 s de movimento', () => {
    // Área larga demais para todos chegarem pelos próprios passos.
    const swarm = new Swarm({ width: 9000, height: 520 }, box, createRandom(7));
    expect(run(swarm, limit - step)).toBeNull();
    expect(swarm.settled).toBe(false);
    const stopped = run(swarm, 1000);
    expect(stopped).not.toBeNull();
    expect(swarm.elapsed).toBeLessThanOrEqual(limit + step);
    expect(limit).toBeLessThan(5000);
    expect(atTargets(swarm)).toBe(true);
  });

  it('cada agente vaga um pouco antes de procurar o lugar', () => {
    const swarm = new Swarm(bounds, box, createRandom(3));
    const late = swarm.delay.findIndex((delay) => delay > stagger / 2);
    const start = Math.hypot(
      swarm.tx[late] - swarm.x[late],
      swarm.ty[late] - swarm.y[late],
    );
    run(swarm, stagger / 4);
    expect(swarm.arrived[late]).toBe(0);
    // Ainda sem rumo: não se aproximou do lugar de forma consistente.
    expect(
      Math.hypot(
        swarm.tx[late] - swarm.x[late],
        swarm.ty[late] - swarm.y[late],
      ),
    ).toBeGreaterThan(start - 200);
  });

  it('o ponteiro espalha só os agentes próximos, e eles voltam ao lugar', () => {
    const swarm = new Swarm(bounds, box, createRandom(11));
    swarm.settle();
    const center = { x: swarm.tx[0], y: swarm.ty[0] };
    swarm.disturb(center);
    for (let frame = 0; frame < 10; frame++) swarm.step(step);
    const moved = swarm.count - arrivedCount(swarm);
    expect(moved).toBeGreaterThan(20);
    expect(moved).toBeLessThan(swarm.count / 2);
    expect(swarm.arrived[0]).toBe(0);

    // Parado sobre o ✓, o ponteiro segura o "buraco": o limite não encaixa ninguém.
    run(swarm, limit + 1000);
    expect(swarm.arrived[0]).toBe(0);

    swarm.disturb(null);
    const back = run(swarm, limit);
    expect(back).not.toBeNull();
    expect(back!).toBeLessThanOrEqual(limit - stagger + step);
    expect(atTargets(swarm)).toBe(true);
  });

  it('com o ponteiro longe do ✓, nada se move', () => {
    const swarm = new Swarm(bounds, box, createRandom(5));
    swarm.settle();
    swarm.disturb({ x: 20, y: 20 });
    expect(swarm.step(step)).toBe(false);
    expect(swarm.settled).toBe(true);
  });

  it('a mesma semente gera o mesmo caos', () => {
    const first = new Swarm(bounds, box, createRandom(42));
    const second = new Swarm(bounds, box, createRandom(42));
    run(first, 1000);
    run(second, 1000);
    expect(first.x).toEqual(second.x);
    expect(first.y).toEqual(second.y);
  });

  it('ao mudar de tamanho, o ✓ pronto vai inteiro para o novo quadrado', () => {
    const swarm = new Swarm(bounds, box, createRandom(9));
    swarm.settle();
    const small = { x: 20, y: 600, size: 140 };
    swarm.resize({ width: 380, height: 780 }, small);
    expect(swarm.settled).toBe(true);
    expect(atTargets(swarm)).toBe(true);
    expect(Math.min(...swarm.tx)).toBeGreaterThanOrEqual(small.x);
    expect(Math.max(...swarm.ty)).toBeLessThanOrEqual(small.y + small.size);
  });

  it('desenha um quadrado por agente, todos verdes quando o ✓ está pronto', () => {
    const swarm = new Swarm(bounds, box, createRandom(2));
    const styles = new Set<string>();
    let rects = 0;
    const context = {
      clearRect() {},
      fillRect() {
        rects++;
        styles.add(context.fillStyle);
      },
      fillStyle: '',
    };
    drawSwarm(context as unknown as CanvasRenderingContext2D, swarm);
    expect(rects).toBe(swarm.count);
    expect(styles.size).toBeGreaterThan(1);

    swarm.settle();
    rects = 0;
    styles.clear();
    drawSwarm(context as unknown as CanvasRenderingContext2D, swarm);
    expect(rects).toBe(swarm.count);
    expect([...styles]).toEqual([
      expect.stringMatching(/^hsla\(128\.0, .*, 1\)$/),
    ]);
  });
});
