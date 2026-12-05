import { readFile, writeFile } from 'node:fs/promises';

const modules = ['analysis.mjs', 'beam-design.mjs', 'footing-design.mjs', 'drawings.mjs', 'method.mjs', 'app.mjs'];
const read = name => readFile(new URL(name, import.meta.url), 'utf8');

const [template, css, ...sources] = await Promise.all([read('app.html'), read('styles.css'), ...modules.map(read)]);
const imports = Object.fromEntries(modules.map((name, i) => {
  const source = sources[i].replace(/(from\s+['"])\.\/([\w-]+\.mjs)(['"])/g, '$1@strap/$2$3');
  return [`@strap/${name}`, `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`];
}));
const standalone = template
  .replace('<link rel="stylesheet" href="./styles.css">', `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./app.mjs"></script>',
    `<script type="importmap">${JSON.stringify({ imports })}</script>\n  <script type="module">import '@strap/app.mjs';</script>`);
await writeFile(new URL('index.html', import.meta.url), standalone, 'utf8');
