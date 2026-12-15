// SPDX-License-Identifier: Apache-2.0

import { Vector3, type PerspectiveCamera } from 'three'
import type { District } from '../world/metropolis'
import type { Interior } from '../world/metropolis/interiors'
import type { Locale } from './catalog'
import { element, svgElement } from './dom'
import { METROPOLIS_COPY } from './metropolis-copy'
import { INTERIOR_COPY } from './metropolis-interior-copy'
import './metropolis-interior.css'

const order: District[] = ['tiproxy', 'tidb', 'pd', 'tikv', 'tiflash']
const steps = [0, 1, 2, 3]

export function interiorGuide(dialog: HTMLDialogElement, locale: Locale,
  inspect: (id: District) => void, seek: (index: number) => void,
) {
  const copy = INTERIOR_COPY[locale]
  const city = METROPOLIS_COPY[locale]
  const name = (id: District) => id === 'pd' ? 'PD' : city.districts[id][0]
  const nav = element('nav', { attrs: { 'aria-label': copy.choose } })
  const tabs = order.map(id => {
    const tab = element('button', { text: name(id), attrs: { type: 'button', 'data-inspect': id } })
    tab.addEventListener('click', () => {
      if (tab.getAttribute('aria-pressed') !== 'true') inspect(id)
    })
    nav.append(tab)
    return tab
  })
  const title = element('h2', { attrs: { tabindex: '-1' } })
  const legend = element('small', { text: city.disclosure + '  ·  ' + copy.example })
  const heading = element('div', { className: 'metro-heading' }, nav, title, legend)
  const pins = steps.map(i => {
    const pin = element('button', { className: 'metro-pin', attrs: { type: 'button', 'data-pin': String(i) } },
      element('b', { text: String(i + 1) }), element('span'))
    pin.addEventListener('click', () => seek(i))
    return { pin, x: 0, y: 0, visible: false }
  })
  let active = -1
  let phaseWidth = -1
  const count = element('b')
  const caption = element('strong')
  const text = element('p')
  const progress = element('div', { className: 'metro-progress' })
  const bars = steps.map(i => {
    const fill = element('i')
    const step = element('button', { attrs: { type: 'button', 'data-step': String(i) } }, fill)
    step.addEventListener('click', () => seek(i))
    progress.append(step)
    return { step, fill }
  })
  function arrow(dir: -1 | 1, label: string) {
    const icon = svgElement('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' })
    icon.append(svgElement('path', { d: dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7' }))
    const button = element('button', { attrs: { type: 'button', 'data-step': dir < 0 ? 'prev' : 'next', 'aria-label': label, title: label } }, icon)
    button.addEventListener('click', () => seek((active + dir + steps.length) % steps.length))
    return button
  }
  const body = element('div', { className: 'metro-caption' }, element('div', {}, count, caption), text)
  const card = element('section', { className: 'metro-step' },
    arrow(-1, copy.previous), element('div', {}, body, progress), arrow(1, copy.next))
  const root = element('div', { className: 'metro-interior' }, heading, ...pins.map(p => p.pin), card)
  dialog.append(root)

  function show(room: Interior | null) {
    dialog.toggleAttribute('data-interior', !!room)
    if (!room) return
    const id = room.district
    const diagram = copy.diagrams[id]
    root.style.setProperty('--accent', '#' + room.accent.toString(16).padStart(6, '0'))
    title.textContent = name(id) + '  /  ' + diagram.title
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(order[i] === id)))
    diagram.steps.forEach(([short, long], i) => {
      const pin = pins[i].pin
      pin.lastElementChild!.textContent = short
      pin.setAttribute('aria-label', (i + 1) + ' ' + short + ' · ' + long)
      const button = bars[i].step
      button.title = long
      button.setAttribute('aria-label', (i + 1) + ' · ' + long)
    })
    active = -1
    update(room)
    if (!nav.contains(document.activeElement)) title.focus({ preventScroll: true })
  }

  function update(room: Interior) {
    const index = Math.floor(room.phase)
    const changed = active !== index
    if (changed) {
      active = index
      phaseWidth = -1
      const [, label, description] = copy.diagrams[room.district].steps[index]
      count.textContent = '0' + (index + 1) + ' / 04'
      caption.textContent = label
      text.textContent = description
      for (let i = 0; i < steps.length; i++) {
        bars[i].step.setAttribute('aria-current', i === index ? 'step' : 'false')
        pins[i].pin.setAttribute('aria-current', i === index ? 'step' : 'false')
        bars[i].fill.style.transform = i < index ? 'scaleX(1)' : 'scaleX(0)'
      }
    }
    const value = Math.round(100 * (room.phase - index))
    if (value !== phaseWidth) {
      phaseWidth = value
      bars[index].fill.style.transform = 'scaleX(' + (value / 100) + ')'
    }
    return changed
  }

  const point = new Vector3()
  function project(room: Interior, camera: PerspectiveCamera) {
    const w = dialog.clientWidth, h = dialog.clientHeight
    const compact = w < 780 || h < 620
    const half = compact ? 18 : 55
    const top = heading.offsetTop + heading.offsetHeight + 15
    const bottom = card.offsetTop - 24
    // Give the current step first choice of space, including at oblique angles.
    for (const marker of pins) marker.visible = false
    for (let j = 0; j < steps.length; j++) {
      const i = (active + j) % steps.length
      const item = pins[i]
      point.copy(room.points[i]).project(camera)
      const x = (point.x + 1) * w * .5
      const y = (1 - point.y) * h * .5 - (compact ? 17 : 25)
      let visible = Math.abs(point.z) <= 1 && x > half && x < w - half && y > top && y < bottom
      for (const other of pins) {
        if (other.visible && Math.abs(x - other.x) < half * 2 && Math.abs(y - other.y) < 46) visible = false
      }
      item.pin.hidden = !visible
      if (!visible) continue
      item.visible = true
      item.x = x
      item.y = y
      item.pin.style.left = x + 'px'
      item.pin.style.top = y + 'px'
    }
  }
  return {
    show, update, project,
    motion(paused: boolean) { body.setAttribute('aria-live', paused ? 'polite' : 'off') },
    receive(id: District | undefined) {
      tabs.forEach((tab, i) => tab.toggleAttribute('data-receiving', order[i] === id))
    },
  }
}
