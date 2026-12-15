// SPDX-License-Identifier: Apache-2.0

import type { CityShell } from '../engine/shell'
import type { Locale } from './catalog'
import { element } from './dom'
import { METROPOLIS_COPY } from './metropolis-copy'
import './metropolis.css'

/** The native dialog isolates gestures and keyboard focus. Its background is
 * transparent so both views can use the same WebGL canvas and render loop. */
export function mountMetropolis(
  layout: HTMLElement, launcher: HTMLElement, shell: CityShell, locale: Locale, releaseKeys: () => void,
) {
  const launch = element('button', { attrs: { type: 'button', 'data-action': 'metropolis', 'aria-haspopup': 'dialog' } })
  const dialog = element('dialog', { className: 'metro' })
  const stage = element('div', { className: 'metro-stage', attrs: { tabindex: '0', role: 'application' } })
  const status = element('p', { className: 'metro-loading', attrs: { role: 'status' } })
  let copy = METROPOLIS_COPY[locale]
  let version = 0
  let disposed = false
  let unmount: (() => void) | undefined
  function setLocale(next: Locale) {
    locale = next
    copy = METROPOLIS_COPY[next]
    launch.textContent = copy.launch
    dialog.setAttribute('aria-label', copy.launch)
    stage.setAttribute('aria-label', copy.help)
  }
  function link(active: boolean) {
    const url = new URL(window.location.href)
    if (active) url.searchParams.set('view', 'metropolis')
    else if (url.searchParams.get('view') === 'metropolis') url.searchParams.delete('view')
    try { history.replaceState(history.state, '', url) } catch { /* Embedded documents can restrict history. */ }
  }
  function leave() {
    if (!dialog.open) return
    version++
    unmount?.()
    unmount = undefined
    layout.removeAttribute('data-metropolis')
    dialog.close()
    // OrbitControls uses the stage's root to unregister keyboard listeners.
    // Keep the stage attached even if Control is released after closing.
    shell.setPanorama(null)
    dialog.replaceChildren(stage)
    if (!disposed) {
      shell.start()
      link(false)
      const target = launch.getClientRects().length ? launch : layout.querySelector<HTMLElement>('[data-action="panel-layout"]')
      target?.focus({ preventScroll: true })
    }
  }
  async function open() {
    if (dialog.open || disposed) return
    const request = ++version
    releaseKeys()
    if (document.pointerLockElement === shell.renderer.domElement) document.exitPointerLock()
    const exit = element('button', { text: copy.exit, attrs: { type: 'button', 'data-metro': 'exit' } })
    exit.addEventListener('click', leave)
    status.textContent = copy.loading
    dialog.replaceChildren(stage, status, exit)
    dialog.dataset.loading = ''
    dialog.showModal()
    link(true)
    try {
      const { mountMap } = await import('./metropolis-map')
      if (request !== version || disposed) return
      layout.setAttribute('data-metropolis', '')
      unmount = mountMap(shell, dialog, stage, locale, exit, () => {
        delete dialog.dataset.loading
        status.remove()
        stage.focus({ preventScroll: true })
      })
    } catch (error) {
      if (request !== version || disposed) return
      console.error(error)
      layout.removeAttribute('data-metropolis')
      link(false)
      status.textContent = copy.error
      exit.focus({ preventScroll: true })
      shell.start()
    }
  }
  setLocale(locale)
  launch.addEventListener('click', open)
  // Prevent walk or fly shortcuts from reaching the campus while the dialog is open.
  dialog.addEventListener('keydown', event => event.stopPropagation())
  dialog.addEventListener('cancel', event => { event.preventDefault(); leave() })
  launcher.append(launch)
  document.body.append(dialog)
  if (new URLSearchParams(location.search).get('view') === 'metropolis') void open()
  return {
    open, setLocale,
    dispose() {
      disposed = true
      leave()
      dialog.remove()
      launch.remove()
    },
  }
}
