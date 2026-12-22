import { copyFile, mkdir, readdir } from 'node:fs/promises'

// Vercel handles api/tts.js separately. Only ship the browser files here.
const files = ['index.html', 'app.js', 'lisensi/three.txt']
await mkdir('dist', { recursive: true })
for (const file of files) {
  await copyFile(file, 'dist/' + file.split('/').at(-1))
}
if ((await readdir('dist')).length !== files.length) {
  throw new Error('Unexpected files in dist. Check the deployment output.')
}
