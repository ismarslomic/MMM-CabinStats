import { FactView } from './factView'

/** What the overlay reports back to the module. */
export type GuestOverlayHandlers = {
  /** The close button was used. */
  onClose: () => void
  /** The retry button of the error state was used. */
  onRetry: () => void
  /** Any touch inside the overlay, so the module can restart the inactivity timeout. */
  onActivity: () => void
  /** A season button of the ski view was used. */
  onSeasonStep?: (step: -1 | 1) => void
}

/**
 * Turns the rendered `templates/guest-view.njk` into the full-screen guest view and connects the buttons. It is meant
 * to be appended to `document.body`, outside the module's own DOM, so that a re-render of the module (live stats
 * polling) never touches it.
 *
 * @throws Error when the html has no root element.
 */
export function createGuestOverlay(html: string, handlers: GuestOverlayHandlers): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  const overlay = host.firstElementChild
  if (!(overlay instanceof HTMLElement)) throw new Error('The guest view template rendered no element')

  overlay.addEventListener('pointerdown', handlers.onActivity)
  overlay.addEventListener('click', (event) => {
    const action = event.target instanceof Element ? event.target.closest('[data-cabin-action]') : null
    if (action?.getAttribute('data-cabin-action') === 'close') handlers.onClose()
    if (action?.getAttribute('data-cabin-action') === 'retry') handlers.onRetry()
    if (action?.getAttribute('data-cabin-action') === 'previous-season') handlers.onSeasonStep?.(-1)
    if (action?.getAttribute('data-cabin-action') === 'next-season') handlers.onSeasonStep?.(1)
  })
  overlay.querySelectorAll<HTMLElement>('[data-cabin-scroll]').forEach(dragToScroll)
  return overlay
}

/** Scrolls sideways when dragged with a mouse, which some touch screens report a finger as. Touch scrolls natively. */
function dragToScroll(element: HTMLElement): void {
  let from: number | undefined
  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') return
    from = event.clientX + element.scrollLeft
    element.setPointerCapture(event.pointerId)
  })
  element.addEventListener('pointermove', (event) => {
    if (from !== undefined) element.scrollLeft = from - event.clientX
  })
  for (const type of ['pointerup', 'pointercancel']) {
    element.addEventListener(type, () => {
      from = undefined
    })
  }
}

/** Scrolls every sideways scrolling part to its end, where the latest is. Only works once it is in the document. */
export function scrollToLatest(overlay: ParentNode): void {
  overlay.querySelectorAll<HTMLElement>('[data-cabin-scroll]').forEach((element) => {
    element.scrollLeft = element.scrollWidth
  })
}

/** Shows another fun fact in an open guest view with a fade, without rebuilding anything else. */
export function updateGuestOverlayFact(overlay: ParentNode, fact: FactView): void {
  const element = overlay.querySelector<HTMLElement>('.cabin-profile-fact')
  if (!element) return
  element.classList.remove('cabin-fade-in')
  // Reading a layout property restarts the CSS animation.
  void element.offsetWidth
  // Text nodes and `textContent` only: the texts come from the backend and must not be parsed as html.
  element.replaceChildren(
    ...fact.segments.map(({ text, kind }) => {
      if (kind === 'text') return document.createTextNode(text)
      const span = document.createElement('span')
      span.className = `cabin-highlight cabin-highlight-${kind}`
      span.textContent = text
      return span
    })
  )
  element.classList.add('cabin-fade-in')
}
