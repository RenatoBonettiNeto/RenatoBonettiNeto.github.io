import { act } from '@testing-library/react';

/** IntersectionObserver controlado pelo teste. */
export class FakeObserver {
  static instances: FakeObserver[] = [];
  target: Element | null = null;
  disconnected = false;
  constructor(private callback: IntersectionObserverCallback) {
    FakeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.target = target;
  }
  disconnect() {
    this.disconnected = true;
  }
  unobserve() {}
  takeRecords() {
    return [];
  }
  /** Observador cujo alvo está dentro de `container` (ou é ele). */
  static for(container: Element) {
    return FakeObserver.instances.find(
      (observer) => observer.target && container.contains(observer.target),
    )!;
  }
  show(isIntersecting: boolean) {
    act(() =>
      this.callback(
        [{ isIntersecting } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      ),
    );
  }
}
