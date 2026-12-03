import { createHash } from 'node:crypto';

/**
 * Content-Security-Policy do site publicado. O GitHub Pages não permite
 * cabeçalhos próprios, então a política vai em `<meta http-equiv>`; por isso
 * ficam de fora diretivas que só valem como cabeçalho (`frame-ancestors`,
 * `report-uri`, `sandbox`). Tudo é servido pela própria origem; scripts inline
 * só rodam se o hash deles estiver na política.
 */
export function contentSecurityPolicy(inlineScripts: string[]) {
  const hashes = inlineScripts.map(
    (code) =>
      `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`,
  );
  return [
    "default-src 'self'",
    ['script-src', "'self'", ...hashes].join(' '),
    "style-src 'self'",
    // Atributos style do HTML pré-renderizado (variáveis CSS das animações).
    "style-src-attr 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

const charset = '<meta charset="UTF-8" />';

/** Insere a política logo após o charset, antes de qualquer script do `<head>`. */
export function withContentSecurityPolicy(html: string) {
  if (!html.includes(charset))
    throw new Error(`index.html precisa de ${charset} para receber a CSP.`);
  const inlineScripts = [
    ...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi),
  ].map(([, code]) => code);
  const policy = contentSecurityPolicy(inlineScripts);
  return html.replace(
    charset,
    () =>
      `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
  );
}
