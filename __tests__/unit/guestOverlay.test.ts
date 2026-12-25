import { afterEach, describe, expect, test, vi } from 'vitest'
import { createGuestOverlay, scrollToLatest, updateGuestOverlayFact } from '../../src/frontend/guestOverlay'
import { FactView } from '../../src/frontend/factView'

/** The little of the DOM that `updateGuestOverlayFact` touches, as there is no DOM in the unit tests. */
type FakeNode = { text?: string; tag?: string; className?: string; textContent?: string }

function fakeDocument() {
  const element = {
    classes: new Set(['cabin-fade-in']),
    offsetWidth: 0,
    children: [] as FakeNode[],
    classList: {
      add: (name: string) => element.classes.add(name),
      remove: (name: string) => element.classes.delete(name),
    },
    replaceChildren: (...nodes: FakeNode[]) => {
      element.children = nodes
    },
  }
  vi.stubGlobal('document', {
    createTextNode: (text: string): FakeNode => ({ text }),
    createElement: (tag: string): FakeNode => ({ tag }),
  })
  return element
}

const overlayWith = (element: unknown) => ({ querySelector: () => element }) as unknown as ParentNode

describe('updateGuestOverlayFact', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('shows plain parts as text nodes and highlighted parts as spans, all set as text', () => {
    const element = fakeDocument()
    const fact: FactView = {
      text: 'Hei <b>Dina</b>, 12 måneder',
      segments: [
        { text: 'Hei ', kind: 'text' },
        { text: '<b>Dina</b>', kind: 'guest' },
        { text: ', ', kind: 'text' },
        { text: '12 måneder', kind: 'stat' },
      ],
    }

    updateGuestOverlayFact(overlayWith(element), fact)

    expect(element.children).toEqual([
      { text: 'Hei ' },
      { tag: 'span', className: 'cabin-highlight cabin-highlight-guest', textContent: '<b>Dina</b>' },
      { text: ', ' },
      { tag: 'span', className: 'cabin-highlight cabin-highlight-stat', textContent: '12 måneder' },
    ])
    expect(element.classes.has('cabin-fade-in')).toBe(true)
  })

  test('does nothing without a fact element in the overlay', () => {
    fakeDocument()
    expect(() => updateGuestOverlayFact(overlayWith(null), { text: 'a', segments: [] })).not.toThrow()
  })
})

/** An element that records its listeners, so they can be called without a DOM. */
class FakeElement {
  listeners: Record<string, (event: unknown) => void> = {}
  scrollLeft = 0
  scrollWidth = 900
  setPointerCapture = vi.fn()
  scrollers: FakeElement[] = []
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners[type] = listener
  }
  querySelectorAll() {
    return this.scrollers
  }
}

describe('createGuestOverlay', () => {
  afterEach(() => vi.unstubAllGlobals())

  function create() {
    const overlay = new FakeElement()
    const scroller = new FakeElement()
    overlay.scrollers = [scroller]
    vi.stubGlobal('HTMLElement', FakeElement)
    vi.stubGlobal('Element', FakeElement)
    vi.stubGlobal('document', { createElement: () => ({ firstElementChild: overlay }) })
    const handlers = { onClose: vi.fn(), onRetry: vi.fn(), onActivity: vi.fn(), onSeasonStep: vi.fn() }
    createGuestOverlay('<div></div>', handlers)
    return { overlay, scroller, handlers }
  }

  /** A click on a button with this action. */
  function click(overlay: FakeElement, action: string) {
    const target = Object.assign(new FakeElement(), { closest: () => ({ getAttribute: () => action }) })
    overlay.listeners.click({ target })
  }

  test('reports the buttons that are used', () => {
    const { overlay, handlers } = create()
    for (const action of ['close', 'retry', 'previous-season', 'next-season']) click(overlay, action)
    expect(handlers.onClose).toHaveBeenCalledOnce()
    expect(handlers.onRetry).toHaveBeenCalledOnce()
    expect(handlers.onSeasonStep.mock.calls).toEqual([[-1], [1]])
  })

  test('scrolls a scrolling part when it is dragged with a mouse, and leaves touch to the browser', () => {
    const { scroller } = create()
    const { pointerdown, pointermove, pointerup } = scroller.listeners

    scroller.scrollLeft = 500
    pointerdown({ pointerType: 'touch', clientX: 100 })
    pointermove({ clientX: 200 })
    expect(scroller.scrollLeft).toBe(500)

    pointerdown({ pointerType: 'mouse', clientX: 100, pointerId: 1 })
    pointermove({ clientX: 300 })
    expect(scroller.scrollLeft).toBe(300)

    pointerup({})
    pointermove({ clientX: 0 })
    expect(scroller.scrollLeft).toBe(300)
  })

  test('scrolls to the latest', () => {
    const { overlay, scroller } = create()
    scrollToLatest(overlay as unknown as ParentNode)
    expect(scroller.scrollLeft).toBe(900)
  })
})
