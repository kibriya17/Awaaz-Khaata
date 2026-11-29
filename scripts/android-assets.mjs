/**
 * Regenerates the Android launcher icons, adaptive foregrounds and splash
 * screens from the app's own SVG logo, so the APK never ships with the default
 * Capacitor artwork.
 *
 * Run after `npx cap sync android`:  node scripts/android-assets.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const RES = 'android/app/src/main/res'

/** Same emblem as public/icons/icon.svg, but without the green background tile. */
const GLYPH = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <path d="M144 120h176a32 32 0 0 1 32 32v216a32 32 0 0 0-32-32H144V120Z" fill="#ffffff" />
  <path d="M184 184h96M184 232h96M184 280h56" stroke="#15803d" stroke-width="19" stroke-linecap="round" />
  <circle cx="352" cy="336" r="96" fill="#14532d" />
  <rect x="333" y="284" width="38" height="72" rx="19" fill="#ffffff" />
  <path d="M310 346a42 42 0 0 0 84 0" stroke="#ffffff" stroke-width="15" stroke-linecap="round" fill="none" />
  <path d="M352 390v24" stroke="#ffffff" stroke-width="15" stroke-linecap="round" />
</svg>`

const ICON = 'public/icons/icon.svg'
const MASKABLE = 'public/icons/maskable.svg'

/** density → scale factor (mdpi = 1x) */
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }

async function transparent(width, height) {
  return sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
}

async function buildLauncherIcons() {
  for (const [density, scale] of Object.entries(DENSITIES)) {
    const dir = path.join(RES, `mipmap-${density}`)
    await fs.mkdir(dir, { recursive: true })

    const legacy = Math.round(48 * scale)
    await sharp(ICON).resize(legacy, legacy).png().toFile(path.join(dir, 'ic_launcher.png'))

    // Round icon: the maskable tile cropped to a circle.
    const circle = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${legacy}" height="${legacy}"><circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}" fill="#fff"/></svg>`,
    )
    await sharp(MASKABLE)
      .resize(legacy, legacy)
      .composite([{ input: circle, blend: 'dest-in' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher_round.png'))

    // Adaptive foreground: 108dp canvas, emblem inside the 72dp safe zone.
    const canvas = Math.round(108 * scale)
    const glyphSize = Math.round(canvas * 0.56)
    const glyph = await sharp(Buffer.from(GLYPH)).resize(glyphSize, glyphSize).png().toBuffer()
    const foreground = await (await transparent(canvas, canvas))
      .composite([{ input: glyph, gravity: 'centre' }])
      .png()
      .toBuffer()
    await fs.writeFile(path.join(dir, 'ic_launcher_foreground.png'), foreground)
  }
}

async function buildSplashes() {
  const files = [
    'drawable/splash.png',
    'drawable-land-hdpi/splash.png',
    'drawable-land-mdpi/splash.png',
    'drawable-land-xhdpi/splash.png',
    'drawable-land-xxhdpi/splash.png',
    'drawable-land-xxxhdpi/splash.png',
    'drawable-port-hdpi/splash.png',
    'drawable-port-mdpi/splash.png',
    'drawable-port-xhdpi/splash.png',
    'drawable-port-xxhdpi/splash.png',
    'drawable-port-xxxhdpi/splash.png',
  ]

  for (const relative of files) {
    const file = path.join(RES, relative)
    const meta = await sharp(file).metadata()
    const width = meta.width ?? 480
    const height = meta.height ?? 320
    const size = Math.round(Math.min(width, height) * 0.22)

    const emblem = await sharp(Buffer.from(GLYPH)).resize(size, size).png().toBuffer()
    const splash = await sharp({
      create: { width, height, channels: 4, background: { r: 22, g: 163, b: 74, alpha: 1 } },
    })
      .composite([{ input: emblem, gravity: 'centre' }])
      .png()
      .toBuffer()

    await fs.writeFile(file, splash)
  }
}

await buildLauncherIcons()
await buildSplashes()

// Adaptive icon background must be the brand green, not Capacitor white.
await fs.writeFile(
  path.join(RES, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#16A34A</color>\n</resources>\n`,
)

console.log('Android icons + splash regenerated.')
