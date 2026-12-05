import { useEffect, useState, type CSSProperties } from 'react';

type Mark = { id: string; at: number };

const sameMarks = (a: Mark[], b: Mark[]) =>
  a.length === b.length &&
  a.every((mark, index) => mark.id === b[index].id && mark.at === b[index].at);

/**
 * Posição de cada seção na rolagem da página, de 0 (topo) a 1 (fim): o ponto
 * em que a navegação a deixa logo abaixo do cabeçalho (`scroll-margin-top`).
 */
function measure(sections: { id: string }[]): Mark[] {
  const root = document.documentElement;
  const range = root.scrollHeight - root.clientHeight;
  if (range <= 0) return [];
  return sections.flatMap(({ id }) => {
    const section = document.getElementById(id);
    if (!section) return [];
    const top =
      section.getBoundingClientRect().top +
      scrollY -
      parseFloat(getComputedStyle(section).scrollMarginTop || '0');
    return [{ id, at: Math.min(Math.max(top / range, 0), 1) }];
  });
}

/**
 * Linha do tempo da rolagem, no estilo do Trace Viewer do Playwright, na borda
 * do cabeçalho. O preenchimento e as marcas que já passaram são só CSS
 * (`animation-timeline: scroll()`): acompanham a rolagem sem JavaScript. Cada
 * marca é o início de uma seção do menu, medido aqui e atualizado quando o
 * tamanho da página muda. Decorativa: fica fora da árvore de acessibilidade.
 */
export function TraceTimeline({ sections }: { sections: { id: string }[] }) {
  const [marks, setMarks] = useState<Mark[]>([]);

  useEffect(() => {
    function update() {
      const next = measure(sections);
      setMarks((current) => (sameMarks(current, next) ? current : next));
    }
    update();
    window.addEventListener('resize', update);
    // Conteúdo que muda de altura (imagens, experiências) move as seções.
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(update);
    observer?.observe(document.body);
    return () => {
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [sections]);

  return (
    <div className="trace" data-testid="trace" aria-hidden="true">
      <span className="trace-fill" data-testid="trace-fill" />
      {marks.map(({ id, at }) => (
        <span
          key={id}
          className="trace-mark"
          data-testid="trace-mark"
          data-section={id}
          style={{ '--at': at } as CSSProperties}
        />
      ))}
    </div>
  );
}
