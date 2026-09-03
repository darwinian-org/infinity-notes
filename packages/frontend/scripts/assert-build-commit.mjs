// ABOUTME: Post-build guard: the built index.html must carry a full build-commit marker.
// ABOUTME: A deployment without the marker cannot be verified by a release, so the build fails closed here.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const html = readFileSync(fileURLToPath(new URL('../dist/index.html', import.meta.url)), 'utf8')
const match = /<meta\s+name="build-commit"\s+content="([a-f0-9]{40})"/u.exec(html)
if (!match) {
  console.error('dist/index.html carries no build-commit marker; the deployment could not be verified by a release')
  process.exit(1)
}
console.log(`build-commit ${match[1]}`)
