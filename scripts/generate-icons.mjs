/**
 * Rasterises the SVG icon sources into the PNG sizes the web manifest and iOS
 * need. Run once (and whenever the SVGs change):
 *
 *   npm i -D sharp && npm run icons && npm rm sharp
 *
 * `sharp` is intentionally not a permanent dependency — the generated PNGs are
 * committed so installs stay lean.
 */
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'

const outDir = 'public/icons'
await mkdir(outDir, { recursive: true })

const icon = readFileSync(`${outDir}/icon.svg`)
const maskable = readFileSync(`${outDir}/maskable.svg`)

const jobs = [
  { input: icon, size: 192, file: 'icon-192.png' },
  { input: icon, size: 512, file: 'icon-512.png' },
  { input: icon, size: 180, file: 'apple-touch-icon.png' },
  { input: maskable, size: 512, file: 'maskable-512.png' },
]

for (const job of jobs) {
  await sharp(job.input, { density: 384 })
    .resize(job.size, job.size)
    .png({ compressionLevel: 9 })
    .toFile(`${outDir}/${job.file}`)
  console.log(`✓ ${outDir}/${job.file}`)
}
