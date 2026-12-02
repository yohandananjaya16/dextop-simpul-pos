const { build } = require('esbuild');
const { mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

async function main() {
  const root = __dirname;
  await build({absWorkingDir:root,entryPoints:['report-source.cjs'],bundle:true,platform:'node',target:'node22',outfile:'reports.cjs'});
  const source = path.join(root, '..', 'Source');
  const backend = path.join(root, 'backend');
  await mkdir(backend, { recursive: true });
  const bundled = await build({
    absWorkingDir: root, entryPoints: ['register.jsx'], bundle: true, minify: true, write: false,
    loader: { '.svg': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"' }
  });
  const script = bundled.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = await readFile(path.join(root, 'register.css'), 'utf8');
  const html = path.join(backend, 'register.html');
  await writeFile(html, '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Counter POS</title><style>' + css + '</style><!--DESKTOP_BOOT--><div id="root"></div><script>' + script + '</script></html>');
  const compiler = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  execFileSync(compiler, [
    '/nologo', '/target:winexe', '/platform:anycpu', '/optimize+', '/codepage:65001',
    '/out:' + path.join(backend, 'RegisterService.exe'), '/resource:' + html + ',Counter.POS.html',
    ...['Program.cs', 'RegisterDatabase.cs'].map(file => path.join(source, file))
  ], { stdio: 'inherit' });
  await writeFile(path.join(backend, 'erp-sync.json'), '{ "endpoint": "" }\n');
  await writeFile(path.join(backend, 'pos-version.txt'), require('./package.json').version+'\n');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
