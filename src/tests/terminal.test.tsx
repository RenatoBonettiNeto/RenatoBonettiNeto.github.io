import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Practice } from '../components/home/Practice';
import {
  staggerLines,
  terminalTiming,
  typeCommand,
  typeLines,
} from '../utils/terminal';
import { portfolio } from './fixtures';
import { FakeObserver } from './observer';

const bugCase = portfolio.practice.cases.find((item) => item.fix)!;
const testCase = portfolio.practice.cases.find((item) => item.kind === 'test')!;

describe('tempos de digitação', () => {
  it('preserva o texto e distribui as linhas em ordem, dentro do orçamento', () => {
    const { lines, end } = typeLines(testCase.code, {
      start: 100,
      budget: 2000,
    });
    expect(lines.map((line) => line.text).join('\n')).toBe(testCase.code);
    const typed = lines.filter((line) => line.text);
    expect(typed[0].at).toBe(100);
    typed.slice(1).forEach((line, index) => {
      expect(line.at).toBeGreaterThanOrEqual(
        typed[index].at + typed[index].typing,
      );
    });
    const typing = typed.reduce((total, line) => total + line.typing, 0);
    expect(typing).toBeLessThanOrEqual(2000 + typed.length);
    expect(end).toBeGreaterThanOrEqual(typed.at(-1)!.at + typed.at(-1)!.typing);
  });

  it('não desacelera textos curtos além do limite por caractere', () => {
    const { lines } = typeLines('ok', { maxPerChar: 20 });
    expect(lines[0].typing).toBe(40);
  });

  it('digita comandos em ritmo de terminal e revela linhas em sequência', () => {
    const { line, end } = typeCommand('git diff', 200);
    expect(line.typing).toBe(8 * terminalTiming.commandPerChar);
    expect(end).toBe(200 + line.typing + terminalTiming.afterCommand);
    expect(staggerLines(3, 1000)).toEqual({
      times: [1000, 1160, 1320],
      end: 1480,
    });
  });
});

function cardOf(title: string) {
  return screen.getByRole('heading', { name: title }).closest('article')!;
}

describe('animação dos cards "Na prática"', () => {
  beforeEach(() => {
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('sem animação, o código aparece completo e idêntico ao JSON', () => {
    vi.unstubAllGlobals();
    render(<Practice practice={portfolio.practice} />);
    const card = cardOf(testCase.title);
    expect(card).not.toHaveAttribute('data-play');
    expect(card.querySelector('code')).toHaveTextContent(testCase.code, {
      normalizeWhitespace: false,
    });
    expect(within(card).queryByText('› executando…')).toBeNull();
  });

  it('espera fora da tela e começa a digitar quando o card aparece', () => {
    render(<Practice practice={portfolio.practice} />);
    const card = cardOf(testCase.title);
    const observer = FakeObserver.for(card);
    observer.show(false);
    expect(card).toHaveAttribute('data-play', 'waiting');
    expect(within(card).getByText('› executando…')).toBeInTheDocument();
    observer.show(true);
    expect(card).toHaveAttribute('data-play', 'playing');
    expect(observer.disconnected).toBe(true);
  });

  it('o card do bug avança sozinho, em silêncio, e para quando uma etapa é escolhida', () => {
    vi.useFakeTimers();
    render(<Practice practice={portfolio.practice} />);
    const card = cardOf(bugCase.title);
    const button = (name: string) => within(card).getByRole('button', { name });
    const status = within(card).getByRole('status');
    FakeObserver.for(card).show(true);
    expect(status).toHaveAttribute('aria-live', 'off');
    expect(button('Bug')).toHaveAttribute('aria-pressed', 'true');

    act(() => vi.advanceTimersByTime(60_000));
    expect(button('Correção')).toHaveAttribute('aria-pressed', 'true');
    act(() => vi.advanceTimersByTime(60_000));
    expect(button('Reteste')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button('Bug'));
    expect(card).not.toHaveAttribute('data-play');
    expect(status).not.toHaveAttribute('aria-live');
    act(() => vi.advanceTimersByTime(60_000));
    expect(button('Bug')).toHaveAttribute('aria-pressed', 'true');
  });

  it('com movimento reduzido, não anima', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
    }));
    render(<Practice practice={portfolio.practice} />);
    expect(FakeObserver.instances).toEqual([]);
    expect(cardOf(bugCase.title)).not.toHaveAttribute('data-play');
  });
});
