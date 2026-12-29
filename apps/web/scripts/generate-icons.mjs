import { deflateSync } from "node:zlib"
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const publicDir = path.join(root, "public")
mkdirSync(publicDir, { recursive: true })

const BACKGROUND = [25, 93, 204]
const FOREGROUND = [255, 255, 255]

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i]
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii")
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBytes, data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([length, typeBytes, data, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }
  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

function sdRoundRect(px, py, halfW, halfH, radius) {
  const qx = Math.abs(px) - halfW + radius
  const qy = Math.abs(py) - halfH + radius
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    radius
  )
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function insideShape(x, y) {
  const px = x - 0.5
  const py = y - 0.5
  const border = Math.abs(sdRoundRect(px, py, 0.27, 0.27, 0.085)) - 0.039
  if (border <= 0) return true
  const stroke = 0.052
  if (distanceToSegment(x, y, 0.365, 0.51, 0.46, 0.605) <= stroke) return true
  if (distanceToSegment(x, y, 0.46, 0.605, 0.65, 0.4) <= stroke) return true
  return false
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const samples = 4
  const total = samples * samples
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let foregroundCount = 0
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const nx = (x + (sx + 0.5) / samples) / size
          const ny = (y + (sy + 0.5) / samples) / size
          if (insideShape(nx, ny)) foregroundCount += 1
        }
      }
      const coverage = foregroundCount / total
      const offset = (y * size + x) * 4
      for (let channel = 0; channel < 3; channel += 1) {
        rgba[offset + channel] = Math.round(
          BACKGROUND[channel] * (1 - coverage) + FOREGROUND[channel] * coverage,
        )
      }
      rgba[offset + 3] = 255
    }
  }
  return encodePng(size, size, rgba)
}

const outputs = [
  ["pwa-192x192.png", 192],
  ["pwa-512x512.png", 512],
  ["apple-touch-icon.png", 180],
]

for (const [filename, size] of outputs) {
  const png = renderIcon(size)
  writeFileSync(path.join(publicDir, filename), png)
  console.log(`wrote public/${filename} (${size}x${size}, ${png.length} bytes)`)
}
