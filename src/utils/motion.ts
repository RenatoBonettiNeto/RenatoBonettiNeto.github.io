/** Indica se o usuário pediu menos movimento no sistema. */
export function prefersReducedMotion() {
  return Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
}
