// Build the runtime texture set from the original CC0 Poly Haven downloads.
// Requires ImageMagick 7. Raw source cache is outside the distribution.
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { FloatType } from 'three'

const cache = '.work/raw'
const out = 'public/textures'
for (const path of [cache, out]) mkdirSync(path, { recursive: true })
function source(folder, name) {
  const local = cache + '/' + name
  if (!existsSync(local)) {
    const url = 'https://dl.polyhaven.org/file/ph-assets/' + folder + '/' + name
    execFileSync('curl', ['-fsSL', '--retry', '2', url, '-o', local])
  }
  return local
}
const textures = {
  asphalt: ['asphalt_02', '2k', 1536],
  dust: ['asphalt_04', '1k', 1024],
  sand: ['coast_sand_03', '2k', 1536],
  bark: ['palm_tree_bark', '1k', 1024],
  stone: ['cobblestone_floor_05', '2k', 1024],
  tiles: ['concrete_pavement_02', '2k', 1024],
  wall: ['concrete_wall_004', '1k', 768],
  earth: ['grass_ground', '1k', 768],
  rock: ['aerial_rocks_01', '1k', 1024],
  plaster: ['worn_plaster_wall', '1k', 768],
}
for (const [name, [id, res, size]] of Object.entries(textures)) {
  for (const layer of ['diff', 'nor_gl']) {
    const normal = layer === 'nor_gl'
    if (normal && ['wall','plaster','earth','rock'].includes(name)) continue
    const path = source('Textures/jpg/' + res + '/' + id, [id, layer, res].join('_') + '.jpg')
    const px = normal ? Math.min(size, 1024) : size
    const asset = out + '/' + name + (normal ? '-n' : '') + '.webp'
    execFileSync('magick', [path, '-resize', px + 'x' + px + '>', '-quality', normal ? '82' : '85', asset])
    console.log(asset)
  }
}

// Range-compress the top hemisphere in log space, 4k wide. The sky and water shaders
// reconstruct radiance and add a finite analytic sun disc in the recorded direction.
for (const [name,id,avg] of [
  ['dawn','table_mountain_2_puresky',.1695],
  ['noon','evening_road_01_puresky',.8257],
  ['dusk','industrial_sunset_02_puresky',.643],
  ['blue','kloppenheim_06_puresky',.6488],
]) {
  const bytes = readFileSync(source('HDRIs/hdr/4k', id + '_4k.hdr'))
  const { width, height, data } = new HDRLoader().setDataType(FloatType).parse(bytes.buffer)
  const n = width * height / 2
  const rgb = Buffer.alloc(3 * n)
  for (let i = 0; i < n; ++i) {
    for (let k = 0; k < 3; k++) {
      const v = data[i * 4 + k] / avg
      rgb[i * 3 + k] = Math.min(255, Math.round(255 * Math.log2(1 + 6 * v) / 8))
    }
  }
  const asset = out + '/' + name + '.webp'
  execFileSync('magick', ['-size', width + 'x' + (height / 2), '-depth', '8', 'rgb:-', '-quality', '94', asset], { input: rgb })
  console.log(asset)
}
