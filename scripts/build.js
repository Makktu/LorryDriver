import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'

// Keep the regular Vite output as well as a file:// version with no network requests.
await build({ base: './', build: { assetsInlineLimit: 64000, chunkSizeWarningLimit: 800 } })
const read = (path) => readFile(path, 'utf8')
const html = await read('dist/index.html')
const jsTag = html.match(/<script[^>]+src="(.+?\.js)"[^>]*><\/script>/)
const cssTag = html.match(/<link[^>]+href="(.+?\.css)"[^>]*>/)
const js = await read('dist/' + jsTag[1]),
  css = await read('dist/' + cssTag[1])
const licences = await Promise.all(
  ['three', 'lucide', '@fontsource/barlow', '@fontsource/barlow-condensed'].map(
    async (pkg) => pkg + '\n' + (await read('node_modules/' + pkg + '/LICENSE')),
  ),
)
const region = JSON.parse(await read('src/coventry.json'))
const archives = await Promise.all(
  [...Object.values(region.manifest), 'overview'].map(
    async (id) =>
      '<script type="application/octet-stream" id="map-' +
      id +
      '">' +
      (await readFile('public/coventry/' + id + '.bin')).toString('base64') +
      '</script>',
  ),
)
const offline = html
  .replace('</head>', () => archives.join('') + '</head>')
  .replace(
    jsTag[0],
    () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(cssTag[0], () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () =>
      '<pre hidden>' +
      licences.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</pre></body>',
  )
await writeFile('dist/Westway.html', offline)
console.log('Standalone build ready in dist/Westway.html')
