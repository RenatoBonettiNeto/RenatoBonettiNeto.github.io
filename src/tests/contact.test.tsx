import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Contact } from '../components/home/Contact';
import { setInspectorOn } from '../hooks/useInspection';
import { portfolio } from './fixtures';
import { FakeObserver } from './observer';

function renderContact() {
  render(
    <MemoryRouter>
      <Contact profile={portfolio.profile} />
    </MemoryRouter>,
  );
  return screen.getByTestId('contact-check');
}

/** Observador da simulação: o que vigia o quadrado do ✓ (e não a seção). */
const loader = (check: HTMLElement) =>
  FakeObserver.instances.find((observer) => observer.target === check);

beforeEach(() => {
  FakeObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.inspector;
  localStorage.clear();
});

describe('✓ do Contato', () => {
  it('vem pronto no HTML, decorativo, sem os agentes', () => {
    const check = renderContact();
    expect(check).toHaveAttribute('aria-hidden', 'true');
    expect(check).not.toHaveAttribute('data-live');
    expect(check.querySelector('polyline')).toHaveAttribute(
      'stroke',
      'url(#contact-check-dots)',
    );
    expect(screen.queryByTestId('swarm')).not.toBeInTheDocument();
  });

  it('com movimento reduzido, nem baixa a simulação', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
    }));
    const check = renderContact();
    expect(loader(check)).toBeUndefined();
  });

  it('com o inspetor pausado, nem baixa a simulação', () => {
    document.documentElement.dataset.inspector = 'off';
    const check = renderContact();
    expect(loader(check)).toBeUndefined();
  });

  it('perto da tela, troca o ✓ estático pelos agentes; pausar traz o ✓ estático de volta', async () => {
    const context = {
      setTransform() {},
      clearRect() {},
      fillRect() {},
      fillStyle: '',
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );
    const check = renderContact();
    loader(check)!.show(true);
    const swarm = await screen.findByTestId('swarm');
    expect(swarm).toHaveAttribute('aria-hidden', 'true');
    expect(check).toHaveAttribute('data-live');
    // Espalhados, esperando a seção aparecer.
    expect(check).toHaveAttribute('data-swarm', 'waiting');

    act(() => setInspectorOn(false));
    expect(screen.queryByTestId('swarm')).not.toBeInTheDocument();
    expect(check).not.toHaveAttribute('data-live');
    expect(check).not.toHaveAttribute('data-swarm');

    // Retomar volta aos agentes, sem baixar de novo.
    act(() => setInspectorOn(true));
    expect(screen.getByTestId('swarm')).toBeInTheDocument();
    expect(check).toHaveAttribute('data-swarm', 'waiting');
  });
});
