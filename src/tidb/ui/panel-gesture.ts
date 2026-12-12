// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

interface PanelGestureCallbacks {
  start(): void
  change(dx: number, dy: number): void
  end(cancelled: boolean): void
}

interface Drag {
  readonly id: number
  readonly startX: number
  readonly startY: number
  dx: number
  dy: number
  appliedX: number
  appliedY: number
  frame: number | null
}

/** The handle needs touch-action: none. All distances are CSS pixels from start(). */
export function bindPanelGesture(
  handle: HTMLButtonElement,
  callbacks: PanelGestureCallbacks,
): () => void {
  let drag: Drag | null = null
  let suppressClick = false
  const capture = { capture: true }

  function start(event: PointerEvent): void {
    if (drag || handle.disabled || event.button !== 0 || event.isPrimary === false) return
    suppressClick = false
    try {
      handle.setPointerCapture(event.pointerId)
    } catch {
      // The pointer can already have been cancelled by the browser.
      return
    }
    event.stopPropagation()
    drag = {
      id: event.pointerId,
      startX: event.clientX, startY: event.clientY,
      dx: 0, dy: 0, appliedX: 0, appliedY: 0, frame: null,
    }
    window.addEventListener('keydown', keydown, capture)
    window.addEventListener('blur', cancel)
    callbacks.start()
  }

  function flush(active: Drag): void {
    active.frame = null
    if (active.dx === active.appliedX && active.dy === active.appliedY) return
    active.appliedX = active.dx
    active.appliedY = active.dy
    callbacks.change(active.dx, active.dy)
  }

  function track(event: PointerEvent): void {
    const active = drag
    if (!active || event.pointerId !== active.id) return
    event.stopPropagation()
    active.dx = event.clientX - active.startX
    active.dy = event.clientY - active.startY
    if (active.dx !== 0 || active.dy !== 0) suppressClick = true
    if (event.type === 'pointerup') {
      finish(false)
    } else if (active.frame === null) {
      active.frame = window.requestAnimationFrame(() => flush(active))
    }
  }

  function finish(cancelled: boolean): void {
    const active = drag
    if (!active) return
    drag = null
    window.removeEventListener('keydown', keydown, capture)
    window.removeEventListener('blur', cancel)
    if (active.frame !== null) window.cancelAnimationFrame(active.frame)
    if (handle.hasPointerCapture(active.id)) handle.releasePointerCapture(active.id)
    if (cancelled) suppressClick = true
    else flush(active)
    callbacks.end(cancelled)
  }

  function cancel(): void {
    finish(true)
  }

  function cancelPointer(event: PointerEvent): void {
    if (drag?.id === event.pointerId) cancel()
  }

  function keydown(event: KeyboardEvent): void {
    // During capture the focused element can still be the camera canvas.
    if (drag) {
      event.stopImmediatePropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        cancel()
      } else if (event.key.startsWith('Arrow') || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
      }
      return
    }
    if (handle.disabled || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
    const step = event.shiftKey ? 1 : 10
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    if (!dx && !dy) return
    event.preventDefault()
    event.stopPropagation()
    callbacks.start()
    callbacks.change(dx, dy)
    callbacks.end(false)
  }

  function guardClick(event: MouseEvent): void {
    // A pointer release can synthesize a click. Preserve keyboard activation.
    if (!suppressClick || event.detail === 0) return
    suppressClick = false
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  handle.addEventListener('pointerdown', start)
  handle.addEventListener('pointermove', track)
  handle.addEventListener('pointerup', track)
  handle.addEventListener('pointercancel', cancelPointer)
  handle.addEventListener('lostpointercapture', cancelPointer)
  handle.addEventListener('keydown', keydown)
  handle.addEventListener('click', guardClick, capture)
  return () => {
    handle.removeEventListener('pointerdown', start)
    handle.removeEventListener('pointermove', track)
    handle.removeEventListener('pointerup', track)
    handle.removeEventListener('pointercancel', cancelPointer)
    handle.removeEventListener('lostpointercapture', cancelPointer)
    handle.removeEventListener('keydown', keydown)
    handle.removeEventListener('click', guardClick, capture)
    cancel()
  }
}
