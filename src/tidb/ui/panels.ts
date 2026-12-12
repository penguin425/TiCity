// SPDX-License-Identifier: Apache-2.0

import type { Locale } from './catalog'
import { element } from './dom'
import { METROPOLIS_COPY } from './metropolis-copy'
import { PANEL_COPY } from './panel-copy'
import { bindPanelGesture } from './panel-gesture'
import {
  PANEL_IDS, clampRect, resizeRect, loadPanelLayout, savePanelLayout, clearPanelLayout,
  type PanelId, type PanelRect,
} from './panel-layout'

interface PanelOptions {
  layout: HTMLElement
  launcher: HTMLElement
  roots: Record<PanelId, readonly HTMLElement[]>
  active(id: PanelId): boolean
  onChange(): void
  onReset(): void
  onMetropolis?(): void
}

export interface CityPanels {
  setLocale(locale: Locale): void
  refresh(): void
  restore(id: PanelId): void
  dispose(): void
}

function button(text: string, action: string, click: () => void): HTMLButtonElement {
  const control = element('button', { text, attrs: { type: 'button', 'data-action': action } })
  control.addEventListener('click', click)
  return control
}

function bounds(): PanelRect {
  return { x: 6, y: 6, width: document.documentElement.clientWidth - 12, height: innerHeight - 12 }
}

function place(root: HTMLElement, rect?: PanelRect): void {
  root.toggleAttribute('data-panel-floating', !!rect)
  root.toggleAttribute('data-panel-narrow', !!rect && rect.width < 540)
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    const name = '--panel-' + key
    if (rect) root.style.setProperty(name, rect[key] + 'px')
    else root.style.removeProperty(name)
  }
}

export function mountCityPanels(locale: Locale, options: PanelOptions): CityPanels {
  const { layout, launcher, roots, active } = options
  let copy = PANEL_COPY[locale]
  let saved = loadPanelLayout()
  const menu = element('dialog', { className: 'tidb-panel-menu' })
  const editor = element('dialog', { className: 'tidb-panel-editor' })
  const shelf = element('div', { className: 'tidb-panel-shelf' })
  const launch = button('', 'panel-layout', openMenu)
  launch.setAttribute('aria-haspopup', 'dialog')
  const show = button('', 'panel-show-all', () => cityOnly(false))
  show.hidden = true
  launcher.append(launch)
  layout.append(shelf, menu, editor, show)

  const restoreButtons = new Map<PanelId, HTMLButtonElement>()
  for (const id of PANEL_IDS) {
    for (const root of roots[id]) root.dataset.panelId = id
    const restore = button('', 'panel-restore', () => minimize(id, false))
    restore.dataset.panelRestore = id
    restoreButtons.set(id, restore)
    shelf.append(restore)
  }

  function minimum(id: PanelId, width: number) {
    if (id === 'movement') {
      // The pad takes pointer capture and can't scroll. Fit every 44px key.
      const columns = Math.max(1, Math.floor((Math.max(180, width) - 2) / 44))
      return { width: 180, height: Math.max(50, Math.ceil(7 / columns) * 44 + 2) }
    }
    if (id === 'dashboard') {
      // Opening metrics or help must leave room below a previously collapsed header.
      const { dashboardExpanded, dashboardHelpOpen } = layout.dataset
      const open = dashboardExpanded === 'true' || dashboardHelpOpen === 'true'
      return { width: 260, height: open ? (width < 540 ? 160 : 104) : 54 }
    }
    return { width: 238, height: 104 }
  }

  function cityOnly(enabled: boolean): void {
    layout.toggleAttribute('data-city-only', enabled)
    show.hidden = !enabled
    options.onChange()
    const target = enabled ? show : launch
    target.focus({ preventScroll: true })
  }

  function escape(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !show.hidden) cityOnly(false)
  }

  function minimize(id: PanelId, minimized: boolean): void {
    if (!!saved[id]?.minimized === minimized) return
    saved[id] = { ...saved[id], minimized }
    savePanelLayout(saved)
    refresh()
    launch.focus({ preventScroll: true })
  }

  function refresh(): void {
    const area = bounds()
    let showShelf = false
    for (const id of PANEL_IDS) {
      const { minimized, rect } = saved[id] ?? {}
      const box = rect && clampRect(rect, area, minimum(id, Math.min(rect.width, area.width)))
      for (const root of roots[id]) {
        root.toggleAttribute('data-panel-minimized', !!minimized)
        place(root, box)
      }
      const restore = restoreButtons.get(id)!
      restore.hidden = !minimized || !active(id)
      if (!restore.hidden) showShelf = true
    }
    shelf.hidden = !showShelf
    options.onChange()
  }

  function openMenu(): void {
    const close = button(copy.close, 'panel-close', () => menu.close())
    menu.setAttribute('aria-label', copy.title)
    menu.replaceChildren(element('header', {}, element('strong', { text: copy.title }), close))
    for (const id of PANEL_IDS) {
      if (!active(id) || saved[id]?.minimized) continue
      const root = roots[id].find(node => node.getClientRects().length)
      if (!root) continue
      const edit = button(copy.edit, 'panel-edit', () => {
        menu.close()
        openEditor(id, root)
      })
      edit.dataset.panelEdit = id
      const hide = button(copy.minimize, 'panel-minimize', () => {
        menu.close()
        minimize(id, true)
      })
      hide.dataset.panelMinimize = id
      const name = copy.names[id]
      edit.setAttribute('aria-label', copy.edit + ' · ' + name)
      hide.setAttribute('aria-label', copy.minimize + ' · ' + name)
      menu.append(element('div', {}, element('span', { text: name }), edit, hide))
    }
    menu.append(element('footer', {},
      button(copy.hideAll, 'panel-hide-all', () => {
        menu.close()
        cityOnly(true)
      }),
      button(copy.reset, 'panel-reset', () => {
        menu.close()
        saved = {}
        clearPanelLayout()
        options.onReset()
        refresh()
      }),
    ))
    if (options.onMetropolis) {
      menu.append(button(METROPOLIS_COPY[locale].launch, 'panel-metropolis', () => {
        menu.close()
        options.onMetropolis?.()
      }))
    }
    menu.showModal()
  }

  // The handles live outside the panels. Lab content can be rebuilt during
  // playback without replacing an active pointer-capture target.
  let finishEditing: (() => void) | undefined
  function openEditor(id: PanelId, root: HTMLElement): void {
    const name = copy.names[id]
    const move = element('button', { text: '✥ ' + name, attrs: { type: 'button', 'data-panel-move': id } })
    const resize = element('button', { text: '⤡', attrs: { type: 'button', 'data-panel-resize': id } })
    move.setAttribute('aria-label', copy.move + ' · ' + name)
    resize.setAttribute('aria-label', copy.resize + ' · ' + name)
    const done = button(copy.done, 'panel-done', close)
    const hint = element('p', { text: copy.hint, attrs: { id: 'panel-edit-hint' } })
    editor.setAttribute('aria-label', copy.edit + ' · ' + name)
    editor.setAttribute('aria-describedby', hint.id)
    editor.replaceChildren(element('header', {}, move, done), resize, hint)
    const area = bounds()
    const original = root.getBoundingClientRect()
    // A docked mobile control sheet can extend several screens below the City.
    // Start it at a movable size. Include the second navigation row on phones.
    let initial: PanelRect = original
    if (!saved[id]?.rect && id === 'controls' && original.height > area.height) {
      initial = { x: original.x, y: original.y, width: original.width, height: area.height / 2 }
    }
    if (!saved[id]?.rect && id === 'navigation') {
      const actions = root.querySelector('.tidb-view-actions')?.getBoundingClientRect() ?? original
      const x = Math.min(original.x, actions.x)
      initial = { x, y: original.y, width: original.right - x, height: Math.max(original.height, actions.bottom - original.y) }
    }
    let current = clampRect(initial, area, minimum(id, Math.min(area.width, initial.width)))
    let start = current

    function preview(rect: PanelRect): void {
      current = rect
      for (const node of roots[id]) place(node, rect)
      place(editor, rect)
      editor.toggleAttribute('data-compact', rect.height < 90)
      const above = rect.y - area.y
      const below = area.height - above - rect.height
      editor.toggleAttribute('data-hint-above', above > below)
      hint.classList.toggle('visually-hidden', Math.max(above, below) < 80)
    }

    function bind(handle: HTMLButtonElement) {
      return bindPanelGesture(handle, {
        start() { start = current },
        change(dx, dy) {
          if (handle === move) {
            preview(clampRect({ ...start, x: start.x + dx, y: start.y + dy }, area, minimum(id, start.width)))
          } else {
            const nextWidth = Math.min(start.width + dx, area.x + area.width - start.x)
            preview(resizeRect(start, dx, dy, area, minimum(id, nextWidth)))
          }
        },
        end(cancelled) {
          if (cancelled) preview(start)
          else if (current !== start) {
            saved[id] = { rect: current }
            savePanelLayout(saved)
          }
        },
      })
    }

    const unbindMove = bind(move)
    const unbindResize = bind(resize)
    function close(): void {
      unbindMove()
      unbindResize()
      finishEditing = undefined
      editor.close()
      place(editor)
      editor.replaceChildren()
      for (const node of roots[id]) node.removeAttribute('data-panel-editing')
      refresh()
    }

    finishEditing = close
    for (const node of roots[id]) node.setAttribute('data-panel-editing', '')
    preview(current)
    editor.showModal()
    move.focus({ preventScroll: true })
  }

  function resizeViewport(): void {
    if (finishEditing) finishEditing()
    else refresh()
  }

  function setLocale(next: Locale): void {
    locale = next
    copy = PANEL_COPY[next]
    launch.textContent = copy.layout
    launch.title = copy.title
    show.textContent = copy.showAll
    for (const [id, restore] of restoreButtons) {
      restore.textContent = copy.names[id]
      restore.setAttribute('aria-label', copy.restore + ' · ' + copy.names[id])
    }
    refresh()
  }

  editor.addEventListener('cancel', event => {
    event.preventDefault()
    finishEditing?.()
  })
  menu.addEventListener('click', event => {
    if (event.target === menu) menu.close()
  })
  window.addEventListener('resize', resizeViewport)
  window.addEventListener('keydown', escape)
  setLocale(locale)
  return {
    setLocale, refresh,
    restore(id) { minimize(id, false) },
    dispose() {
      finishEditing?.()
      window.removeEventListener('resize', resizeViewport)
      window.removeEventListener('keydown', escape)
      menu.remove()
      editor.remove()
      shelf.remove()
      launch.remove()
      show.remove()
    },
  }
}
