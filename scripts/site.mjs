/**
 * The site is a folder of plain pages (site/) plus the studio app, which Vite builds into
 * dist/music. `clean` empties dist, `copy` lays site/ over it, `serve` previews the result.
 */
import { cpSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const command = process.argv[2]
if (command === 'clean') rmSync('dist', { recursive: true, force: true })
else if (command === 'copy') {
  cpSync('site', 'dist', { recursive: true })
  console.log('site/ copied into dist/')
} else if (command === 'serve') {
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
    '.woff2': 'font/woff2',
  }
  const port = Number(process.env.PORT || 4173)
  createServer((req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
    let file = join('dist', path)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file) && path.startsWith('/music')) file = 'dist/music/index.html'
    if (!existsSync(file)) {
      res.writeHead(404).end('not found')
      return
    }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
    res.end(readFileSync(file))
  }).listen(port, () => console.log(`dist/ at http://localhost:${port}/`))
}
