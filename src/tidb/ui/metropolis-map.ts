// SPDX-License-Identifier: Apache-2.0

import { Vector3, type PerspectiveCamera } from 'three'
import type { CityShell } from '../engine/shell'
import type { TraceFlowPlayback } from '../engine/trace-flows'
import {
  createMetropolis, crowns, districts, groups, landmarks, type District, type Metropolis,
} from '../world/metropolis'
import type { XYZ } from '../world/metropolis/kit'
import type { Locale } from './catalog'
import { METROPOLIS_COPY } from './metropolis-copy'
import { INTERIOR_COPY } from './metropolis-interior-copy'
import { interiorGuide } from './metropolis-interior'
import { element, svgElement } from './dom'

const offsets: Record<District, readonly [number, number]> = {
  pd: [.134, -.009], tidb: [0, -.101], tikv: [.104, -.174],
  tiflash: [-.045, -.145], tiproxy: [0, -.105],
}
const compact: Record<District, readonly [number, number]> = {
  pd: [.695, .257], tidb: [.42, .34], tikv: [.834, .465],
  tiflash: [.155, .397], tiproxy: [.224, .71],
}
const detailX = [-.03, -.026, .036, -.013, -.01, .017]
const detailY = [-.012, .024, -.009, -.04, .04, -.031]
const paths = {
  section: 'M12 2L2 7l10 5 10-5-10-5Z M2 12l10 5 10-5 M2 17l10 5 10-5',
  home: 'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5 M8 12h8 M12 8v8',
  labels: 'M3 4h18v13H10l-5 4v-4H3Z M7 9h10 M7 12h6',
  pause: 'M8 5v14 M16 5v14',
  play: 'M7 4l12 8-12 8Z',
  exit: 'M10 5l-7 7 7 7 M3 12h18',
}
function icon(k: keyof typeof paths) {
  const svg = svgElement('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' })
  svg.append(svgElement('path', { d: paths[k] }))
  return svg
}

function activity(playback: TraceFlowPlayback): District | undefined {
  if (!playback.event || playback.phase === 'complete' || playback.phase === 'idle') return
  const id = playback.event.target
  if (!id) return
  if (id.startsWith('pd-')) return 'pd'
  if (id.startsWith('tiflash-')) return 'tiflash'
  if (id.startsWith('tikv-') || id.startsWith('region-')) return 'tikv'
  if (id.startsWith('tidb-')) return 'tidb'
  if (id.startsWith('tiproxy-')) return 'tiproxy'
}

function bindBuildings(stage: HTMLElement, view: Metropolis, inspect: (id: District) => void,
  hint: (id: District) => string, freeOrbit: () => void,
) {
  const input = new AbortController()
  const signal = input.signal
  let pointer = -1, downX = 0, downY = 0
  let timer: number | undefined
  function pick(x: number, y: number) {
    const rect = stage.getBoundingClientRect()
    return view.pick(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height)
  }
  function clearHint() {
    window.clearTimeout(timer)
    stage.removeAttribute('title')
  }
  function cancel() { pointer = -1 }
  // OrbitControls captures the pointer. Reject a drag even when it ends
  // right where it began, and never treat the end of a pinch as a tap.
  stage.addEventListener('pointerdown', e => {
    clearHint()
    pointer = e.button === 0 && e.isPrimary && !view.interior ? e.pointerId : -1
    downX = e.clientX
    downY = e.clientY
    if (!e.isPrimary) freeOrbit()
  }, { signal })
  function dragged(e: PointerEvent) {
    return Math.hypot(e.clientX - downX, e.clientY - downY) > 5
  }
  stage.addEventListener('pointermove', e => {
    if (pointer === e.pointerId && dragged(e)) {
      freeOrbit()
      cancel()
    }
    if (e.pointerType !== 'mouse' || e.buttons || view.interior) return
    // Only cast once the cursor settles, never on each frame of a drag.
    clearHint()
    timer = window.setTimeout(() => {
      const id = pick(e.clientX, e.clientY)
      if (id) stage.title = hint(id)
    }, 110)
  }, { signal })
  stage.addEventListener('pointerleave', clearHint, { signal })
  stage.addEventListener('wheel', freeOrbit, { signal, passive: true })
  stage.addEventListener('pointercancel', cancel, { signal })
  stage.addEventListener('pointerup', e => {
    if (e.pointerId !== pointer) return
    cancel()
    if (dragged(e)) return
    const id = pick(e.clientX, e.clientY)
    if (id) inspect(id)
  }, { signal })
  view.orbit.addEventListener('change', clearHint)
  return () => {
    clearHint()
    input.abort()
    view.orbit.removeEventListener('change', clearHint)
  }
}

export function mountMap(
  shell: CityShell, dialog: HTMLDialogElement, stage: HTMLElement, locale: Locale,
  exit: HTMLButtonElement, ready: () => void,
) {
  const copy = METROPOLIS_COPY[locale]
  const labelsCopy = INTERIOR_COPY[locale]
  const heading = element('h2', { text: copy.title })
  const frame = svgElement('svg', { viewBox: '0 0 1600 80', preserveAspectRatio: 'none', 'aria-hidden': 'true' })
  for (const d of [
    'M10 16H355L406 66H1194L1245 16H1590',
    'M50 25H350L372 47 M1550 25H1250L1228 47',
  ]) frame.append(svgElement('path', { d }))
  const header = element('header', {}, frame, heading)
  const map = element('div', { className: 'metro-map' })
  const wires = svgElement('svg', { 'aria-hidden': 'true', class: 'metro-lines' })
  map.append(wires)
  const toolbar = element('footer')
  const info = element('aside', { attrs: { 'aria-live': 'polite' } })
  info.hidden = true
  let selected: District | null = null
  let showLabels = true
  let cityLabels = true
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frozen = motion.matches
  let roomPaused = motion.matches
  let first = true
  let dirty = true
  const projection = new Vector3()
  const occupied: Array<{ x: number, y: number, w: number, h: number }> = []
  let measured = false
  const lastPosition = new Vector3()
  const lastDirection = new Vector3()
  const dir = new Vector3()
  let oldAspect = 0
  let current: District | undefined
  let guide = true

  function focus(id: District | null, inside = true) {
    if (!view.interior) cityLabels = showLabels
    if (!id || !inside) setLabels(cityLabels)
    else if (!view.interior) setLabels(true)
    selected = id
    guide = !id
    dirty = true
    map.hidden = !!id || !showLabels
    info.hidden = !id || inside
    section.hidden = !id
    if (id && inside) {
      view.inspect(id)
      if (roomPaused) view.interior?.seek(0)
    } else {
      view.focus(id)
      if (id) {
        const [title, , , about] = copy.districts[id]
        info.replaceChildren(element('small', { text: copy.disclosure }), element('strong', { text: title }), element('p', { text: about }))
        section.focus({ preventScroll: true })
      } else {
        stage.focus({ preventScroll: true })
      }
    }
    cutaway.show(view.interior)
    const name = view.interior ? labelsCopy.outside : labelsCopy.inside
    section.lastElementChild!.textContent = name
    section.title = name
    section.setAttribute('aria-label', name)
    syncMotion()
  }

  function seek(step: number) {
    const room = view.interior
    if (!room) return
    roomPaused = true
    syncMotion()
    room.seek(step)
    cutaway.update(room)
    dirty = true
  }
  function action(id: keyof typeof paths, name: string, fn: () => void) {
    const button = element('button', { attrs: { type: 'button', 'data-metro': id, title: name, 'aria-label': name } },
      icon(id), element('span', { text: name }))
    button.addEventListener('click', fn)
    return button
  }
  const home = action('home', copy.home, () => focus(null))
  const section = action('section', labelsCopy.inside, () => focus(selected, !view.interior))
  section.hidden = true
  const toggle = action('labels', copy.labels, () => setLabels(!showLabels))
  function setLabels(visible: boolean) {
    showLabels = visible
    toggle.setAttribute('aria-pressed', String(showLabels))
    dialog.toggleAttribute('data-clean', !showLabels)
    dirty = true
  }
  toggle.setAttribute('aria-pressed', 'true')
  const pause = action('pause', copy.pause, () => {
    if (view.interior) roomPaused = !roomPaused
    else frozen = !frozen
    syncMotion()
  })
  function syncMotion() {
    const paused = view.interior ? roomPaused : frozen
    view.freeze(paused)
    cutaway.motion(paused)
    const name = view.interior ? (paused ? labelsCopy.resume : labelsCopy.pause) : (paused ? copy.play : copy.pause)
    pause.replaceChildren(icon(paused ? 'play' : 'pause'))
    pause.title = name
    pause.setAttribute('aria-label', name)
  }
  exit.replaceChildren(icon('exit'), element('span', { text: copy.exit }))
  const cutaway = interiorGuide(dialog, locale, focus, seek)
  toolbar.append(home, section, toggle, pause)
  dialog.append(header, map, info, toolbar)

  function hint(id: District) {
    return copy.districts[id][0] + ' · ' + labelsCopy.inside
  }
  function tag(point: XYZ, district: District, detail?: string) {
    const id = detail ? undefined : district
    const button = element('button', { attrs: { type: 'button' }, className: id ? 'metro-landmark' : 'metro-tag' })
    const target = new Vector3(...point)
    const wire = svgElement('line')
    const pin = svgElement('circle', { r: id ? '2.8' : '1.7' })
    wires.append(wire, pin)
    if (id) {
      const [name, one, two] = copy.districts[id]
      button.dataset.district = id
      button.title = hint(id)
      button.setAttribute('aria-label', [name, one, two, labelsCopy.inside].join(' · '))
      button.append(element('strong', { text: name }), element('span', { text: one }), element('span', { text: two }))
    } else {
      button.textContent = detail ?? ''
      button.tabIndex = -1
      button.setAttribute('aria-hidden', 'true')
    }
    button.addEventListener('click', () => focus(district))
    map.append(button)
    const bounds = { x: 0, y: 0, w: 0, h: 0 }
    return { button, target, wire, pin, id, bounds }
  }
  const labels = districts.map(id => tag(landmarks[id], id))
  crowns.forEach((point, i) => labels.push(tag(point, 'tidb', copy.node + ' ' + (i + 1))))
  for (const i of [0, 2, 4]) labels.push(tag(groups[i], 'tikv', copy.voters))

  function position(camera: PerspectiveCamera, playback: TraceFlowPlayback) {
    if (first) {
      // The footer is hidden during loading. Keep the direct exit accessible
      // until the scene is ready, including when initialization fails.
      toolbar.prepend(exit)
      ready()
      first = false
    }
    const room = view.interior
    const next = (room ? roomPaused : frozen) ? undefined : activity(playback)
    if (current !== next) {
      current = next
      cutaway.receive(next)
      for (const { button, id } of labels) {
        if (!id) continue
        button.toggleAttribute('data-receiving', id === next)
        if (id === next) button.setAttribute('aria-current', 'step')
        else button.removeAttribute('aria-current')
      }
    }
    if (room && cutaway.update(room)) dirty = true
    camera.getWorldDirection(dir)
    if (!dirty && oldAspect === camera.aspect && lastPosition.equals(camera.position) && lastDirection.equals(dir)) return
    dirty = false
    oldAspect = camera.aspect
    lastPosition.copy(camera.position)
    lastDirection.copy(dir)
    if (room) {
      if (showLabels) cutaway.project(room, camera)
      return
    }
    const width = dialog.clientWidth, height = dialog.clientHeight
    const portrait = width < height * 1.08
    const scale = Math.min(width, height * 16 / 9)
    const visible = showLabels && !selected
    map.hidden = !visible
    if (!visible) return
    if (!measured) {
      // Read sizes together. Projecting a moving camera should never force a
      // layout calculation between the writes for two neighbouring signs.
      for (const { bounds, button } of labels) {
        bounds.w = button.offsetWidth / 2
        bounds.h = button.offsetHeight / 2
      }
      measured = true
    }
    occupied.length = 0
    for (let i = 0; i < labels.length; i++) {
      const { button, target, pin, wire, id, bounds } = labels[i]
      projection.copy(target).project(camera)
      const x = (.5 + .5 * projection.x) * width, y = (.5 - .5 * projection.y) * height
      const secondary = i - districts.length
      const off = id ? offsets[id] : null
      let cx = x + (off ? off[0] : detailX[secondary]) * scale
      let cy = y + (off ? off[1] : detailY[secondary]) * scale * (id ? 9 / 16 : 1)
      if (portrait && guide && id) {
        cx = compact[id][0] * width
        cy = compact[id][1] * height
      }
      const { w, h } = bounds
      cx = Math.max(w + 6, Math.min(width - w - 6, cx))
      cy = Math.max(h + height * .091, Math.min(height - h - 56, cy))
      const skip = (projection.z < -1 || projection.z > 1 || x < 0 || x > width || y < 0 || y > height ||
        (!id && (!guide || portrait || width < 1070)) ||
        occupied.some(b => Math.abs(cx - b.x) < w + b.w + 4 && Math.abs(cy - b.y) < h + b.h + 4))
      button.style.visibility = skip ? 'hidden' : 'visible'
      wire.style.visibility = pin.style.visibility = button.style.visibility
      if (skip) continue
      bounds.x = cx
      bounds.y = cy
      occupied.push(bounds)
      button.style.left = cx + 'px'
      button.style.top = cy + 'px'
      const endX = Math.max(cx - w + 9, Math.min(cx + w - 9, x))
      const endY = Math.max(cy - h + 4, Math.min(cy + h - 4, y))
      wire.setAttribute('x1', String(x))
      wire.setAttribute('y1', String(y))
      wire.setAttribute('x2', String(endX))
      wire.setAttribute('y2', String(endY))
      pin.setAttribute('cx', String(x))
      pin.setAttribute('cy', String(y))
    }
  }
  const view = createMetropolis(shell, stage, position)
  function freeOrbit() { guide = false; dirty = true }
  const unbind = bindBuildings(stage, view, focus, hint, freeOrbit)
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (view.interior && /^[1-4]$/.test(e.key)) {
      e.preventDefault()
      return seek(Number(e.key) - 1)
    }
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', '-', '=', '+', 'Home']
    if (!keys.includes(e.key)) return
    e.preventDefault()
    if (e.key === 'Home') return focus(null)
    freeOrbit()
    view.cancelFocus()
    const vec = projection.copy(view.camera.position).sub(view.orbit.target)
    const angle = e.shiftKey ? .025 : .1
    if (e.key.startsWith('Arrow')) {
      const shift = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -angle : angle
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') vec.applyAxisAngle(new Vector3(0, 1, 0), shift)
      else vec.applyAxisAngle(new Vector3(1, 0, 0).applyQuaternion(view.camera.quaternion), -shift)
    } else vec.multiplyScalar(e.key === '-' ? 1.13 : 1 / 1.13)
    view.camera.position.copy(view.orbit.target).add(vec)
    view.orbit.update()
  }
  const onResize = () => { dirty = true; measured = false }
  const onMotion = () => {
    frozen = roomPaused = motion.matches
    syncMotion()
  }
  motion.addEventListener('change', onMotion)
  dialog.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
  syncMotion()
  shell.setPanorama(view)
  shell.start()
  return () => {
    motion.removeEventListener('change', onMotion)
    dialog.removeEventListener('keydown', onKey)
    window.removeEventListener('resize', onResize)
    unbind()
    dialog.removeAttribute('data-interior')
    dialog.removeAttribute('data-clean')
  }
}
