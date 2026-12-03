import { readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Pré-renderiza a Home em dist/index.html usando o bundle SSR de src/entry-server.tsx
// e os mesmos JSONs que serão publicados em dist/data.
type Server = typeof import('../src/entry-server.tsx');

const server: Server = await import(
  pathToFileURL(resolve('dist-ssr/entry-server.js')).href
);
const files = Object.fromEntries(
  await Promise.all(
    server.contentFiles.map(async (name) => [
      name,
      JSON.parse(await readFile(`dist/data/${name}.json`, 'utf8')),
    ]),
  ),
) as Parameters<Server['render']>[0];
const { html, version } = server.render(files);

const root = '<div id="root"></div>';
const page = await readFile('dist/index.html', 'utf8');
if (!page.includes(root))
  throw new Error(`dist/index.html não contém ${root}.`);
await writeFile(
  'dist/index.html',
  page.replace(
    root,
    () => `<div id="root" data-content-version="${version}">${html}</div>`,
  ),
);
await rm('dist-ssr', { recursive: true, force: true });
console.log(
  `Home pré-renderizada: ${(html.length / 1024).toFixed(1)} kB, versão ${version}.`,
);
