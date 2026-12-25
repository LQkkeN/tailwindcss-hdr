const REFERENCE_WHITE = 203
const PQ = {
  m1: 2610 / 16384,
  m2: (2523 / 4096) * 128,
  c1: 3424 / 4096,
  c2: (2413 / 4096) * 32,
  c3: (2392 / 4096) * 32,
}
const REC2020_TO_XYZ = [
  [0.636958, 0.1446169, 0.168881],
  [0.2627002, 0.6779981, 0.0593017],
  [0, 0.0280727, 1.0609851],
]
const RAMP_STEPS = 48

const number = (value, digits = 1) =>
  value.toLocaleString('de-DE', { maximumFractionDigits: digits })
const list = (items) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]
const stops = (value) => (Math.abs(value - 1) < 0.005 ? '1 stop' : `${number(value, 2)} stops`)

const pq = (nits) => {
  const y = (Math.max(nits, 0) / 10000) ** PQ.m1
  return ((PQ.c1 + PQ.c2 * y) / (1 + PQ.c3 * y)) ** PQ.m2
}
const pqToNits = (signal) => {
  const p = signal ** (1 / PQ.m2)
  return 10000 * (Math.max(p - PQ.c1, 0) / (PQ.c2 - PQ.c3 * p)) ** (1 / PQ.m1)
}

// The roll-off of ITU-R BT.2408 Annex 5 on the brightest channel, in multiples of white.
function rollOff(light, peak, room) {
  if (peak <= room) return light
  const top = pq(peak * REFERENCE_WHITE)
  const signal = pq(light * REFERENCE_WHITE) / top
  const ceiling = pq(room * REFERENCE_WHITE) / top
  const knee = 1.5 * ceiling - 0.5
  if (signal <= knee) return light
  const t = (signal - knee) / (1 - knee)
  const eased =
    (2 * t ** 3 - 3 * t ** 2 + 1) * knee +
    (t ** 3 - 2 * t ** 2 + t) * (1 - knee) +
    (-2 * t ** 3 + 3 * t ** 2) * ceiling
  return pqToNits(eased * top) / REFERENCE_WHITE
}

function fit(method, rgb, light, level, room) {
  const brightest = Math.max(...rgb)
  if (method === 'clip') return rgb.map((value) => Math.min(value * light, room))
  if (method === 'scale') {
    const gain = Math.min(1, room / (level * brightest))
    return rgb.map((value) => value * light * gain)
  }
  const max = brightest * light
  const gain = max > 0 ? rollOff(max, level * brightest, room) / max : 1
  return rgb.map((value) => value * light * gain)
}

const css = (rgb) =>
  `color(xyz ${REC2020_TO_XYZ.map((row) => row.reduce((sum, weight, i) => sum + weight * rgb[i], 0).toFixed(4)).join(' ')})`

function setUpRoom() {
  const input = document.getElementById('room-level')
  const swatch = document.getElementById('room-swatch')
  const show = () => {
    const level = Number(input.value)
    swatch.style.setProperty('--room-tile', `var(--room-${Math.round(level * 100)})`)
    swatch.textContent = `${number(level, 2)}x`
    document.getElementById('room-out').textContent =
      level === 1
        ? 'white, asks for 203 nits'
        : `${stops(Math.log2(level))} above white, asks for ${number(level * REFERENCE_WHITE, 0)} nits`
  }
  input.addEventListener('input', show)
  show()
}

function setUpCalculator() {
  const screen = document.getElementById('calc-screen')
  const full = document.getElementById('calc-full')
  const white = document.getElementById('calc-white')
  const show = () => {
    const option = screen.selectedOptions[0]
    const peak = Number(full.checked ? option.dataset.full : option.dataset.patch)
    const nits = Number(white.value)
    const room = Math.max(1, peak / nits)
    document.getElementById('calc-white-out').textContent = `${nits} nits`
    document.getElementById('calc-band').style.width =
      `${(Math.min(Math.log2(room), 3) / 3) * 100}%`
    const levels = (fit) =>
      [2, 3, 4, 5].filter((level) => level <= room === fit).map((level) => `${level}x`)
    const [fits, over] = [levels(true), levels(false)]
    document.getElementById('calc-out').textContent =
      room === 1
        ? `No room above white at ${nits} nits: 2x to 5x all come out as white.`
        : `Room for ${number(room, 2)}x, ${stops(Math.log2(room))} above white, to a ${number(peak, 0)}-nit peak: ${[
            fits.length && `${list(fits)} ${fits.length > 1 ? 'fit' : 'fits'}`,
            over.length &&
              `${list(over)} ${over.length > 1 ? 'are' : 'is'} brought down to the peak`,
          ]
            .filter(Boolean)
            .join('; ')}.`
  }
  for (const element of [screen, full, white]) element.addEventListener('input', show)
  show()
}

function setUpToneMapping(colours) {
  const top = 5
  const colour = document.getElementById('sim-colour')
  const room = document.getElementById('sim-room')
  const show = () => {
    const rgb = colours[colour.value]
    const space = Number(room.value)
    document.getElementById('sim-room-out').textContent = `${number(space, 1)}x`
    for (const ramp of document.querySelectorAll('.ramp')) {
      const stopsAlong = Array.from({ length: RAMP_STEPS + 1 }, (_, step) => {
        const light = (step / RAMP_STEPS) * top
        const shown = fit(ramp.dataset.method, rgb, light, top, space).map((value) => value / space)
        return `${css(shown)} ${((step / RAMP_STEPS) * 100).toFixed(1)}%`
      })
      ramp.style.backgroundImage = `linear-gradient(to right, ${stopsAlong.join(', ')})`
    }
    const brightest = Math.max(...rgb) * top
    document.getElementById('sim-out').textContent =
      brightest <= space
        ? `Black to ${top}x ${colour.value}, whose brightest channel needs ${number(brightest, 1)}x: it fits in ${number(space, 1)}x room, so the bars match.`
        : `Black to ${top}x ${colour.value}, whose brightest channel needs ${number(brightest, 1)}x room; the ${number(space, 1)}x room is drawn as this page's white.`
  }
  for (const element of [colour, room]) element.addEventListener('input', show)
  show()
}

document.addEventListener('DOMContentLoaded', () => {
  const data = document.getElementById('explainer-data')
  setUpRoom()
  setUpCalculator()
  setUpToneMapping(JSON.parse(data.textContent).colours)
})
