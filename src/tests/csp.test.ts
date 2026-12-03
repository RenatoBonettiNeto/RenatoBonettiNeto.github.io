import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  contentSecurityPolicy,
  withContentSecurityPolicy,
} from '../../scripts/csp';

const sha256 = (code: string) =>
  `'sha256-${createHash('sha256').update(code).digest('base64')}'`;

const page = (head: string) =>
  `<!doctype html><html><head>\n    <meta charset="UTF-8" />\n${head}</head><body></body></html>`;

describe('Content-Security-Policy do build', () => {
  it('libera só os scripts inline presentes, pelo hash exato, e nada de fora da origem', () => {
    const inline =
      "\n      document.documentElement.dataset.route = 'client';\n    ";
    const html = withContentSecurityPolicy(
      page(
        `<script>${inline}</script>\n<script type="module" crossorigin src="/assets/index.js"></script>`,
      ),
    );
    const policy = html.match(
      /<meta http-equiv="Content-Security-Policy" content="([^"]+)" \/>/,
    )![1];
    const directives = Object.fromEntries(
      policy.split('; ').map((directive) => {
        const [name, ...values] = directive.split(' ');
        return [name, values];
      }),
    );
    expect(directives['script-src']).toEqual(["'self'", sha256(inline)]);
    expect(directives['default-src']).toEqual(["'self'"]);
    expect(directives['object-src']).toEqual(["'none'"]);
    expect(directives['base-uri']).toEqual(["'none'"]);
    // Nada de exceções amplas para scripts.
    expect(policy).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline|\*/);
    // Diretivas que só valem como cabeçalho geram erro no console em <meta>.
    expect(policy).not.toMatch(/frame-ancestors|report-uri|sandbox/);
  });

  it('vem antes de qualquer script do <head>', () => {
    const html = withContentSecurityPolicy(page('<script>1</script>'));
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(
      html.indexOf('<script>'),
    );
  });

  it('um script alterado depois do hash deixa de ser liberado', () => {
    expect(contentSecurityPolicy(['a'])).not.toBe(
      contentSecurityPolicy(['a ']),
    );
  });

  it('recusa um index.html sem o charset esperado', () => {
    expect(() =>
      withContentSecurityPolicy('<html><head></head></html>'),
    ).toThrow(/charset/);
  });
});
