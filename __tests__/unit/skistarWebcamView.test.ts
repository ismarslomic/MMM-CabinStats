import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { preloadImage, SkistarWebcamController } from '../../src/frontend/skistarWebcams'
import { createGuestOverlay, GuestOverlayHandlers } from '../../src/frontend/guestOverlay'
import { isSkistarWebcamsResponse } from '../../src/types/Messages'

vi.mock('../../src/frontend/guestOverlay', () => ({ createGuestOverlay: vi.fn() }))

/** Just enough of an element: every selector finds one child, which is made on the first lookup. */
class FakeElement {
  private readonly attributes = new Map<string, string>()
  private readonly found = new Map<string, FakeElement>()
  private readonly listeners = new Map<string, (event: unknown) => void>()
  readonly classes = new Set<string>()
  dataset: Record<string, string> = {}
  textContent = ''
  alt = ''
  hidden = false
  focus = vi.fn()
  remove = vi.fn()
  /** What `closest` answers: the selector this element matches. */
  matches = ''

  classList = {
    toggle: (name: string, on: boolean) => (on ? this.classes.add(name) : this.classes.delete(name)),
  }

  /** Makes two selectors find the same element, as they would in a real DOM. */
  link(selector: string, element: FakeElement) {
    this.found.set(selector, element)
  }

  querySelector(selector: string): FakeElement {
    const child = this.found.get(selector) ?? new FakeElement()
    this.found.set(selector, child)
    return child
  }

  closest(selector: string): FakeElement | null {
    return selector === this.matches ? this : null
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
  }

  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, listener)
  }

  click(target: unknown) {
    this.listeners.get('click')?.({ target })
  }
}

const skistarWebcams = [
  { id: 1, name: 'En' },
  { id: 2, name: 'To' },
]
const url = (imageId: string, width: number) => `https://skistar.test/LpvImageService/WebcamImage/${imageId}/${width}`

describe('SkistarWebcamController in the DOM', () => {
  let root: FakeElement
  let overlay: FakeElement
  let handlers: GuestOverlayHandlers
  let keydown: ((event: { key: string }) => void) | undefined
  let subject: SkistarWebcamController

  const slide = (id: number) => root.querySelector(`[data-cabin-skistar-webcam-slide="${id}"]`)
  const tile = (id: number) => overlay.querySelector(`[data-cabin-skistar-webcam-enlarge="${id}"]`)
  const single = () => overlay.querySelector('[data-cabin-skistar-webcam-single]')
  const large = () => overlay.querySelector('[data-cabin-skistar-webcam-single] img')
  const flush = () => vi.advanceTimersByTimeAsync(0)

  /** A tap on a camera of the view. */
  const tapCamera = (id: number) => {
    const target = new FakeElement()
    target.matches = '[data-cabin-skistar-webcam-enlarge]'
    target.dataset.cabinSkistarWebcamEnlarge = String(id)
    overlay.click(target)
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-26T12:00:00'))
    root = new FakeElement()
    overlay = new FakeElement()
    keydown = undefined
    overlay.link('[data-cabin-skistar-webcam-single] img', single().querySelector('img'))
    vi.stubGlobal('Element', FakeElement)
    vi.stubGlobal('document', {
      body: { append: vi.fn() },
      addEventListener: vi.fn((_type: string, listener: typeof keydown) => (keydown = listener)),
      removeEventListener: vi.fn(),
    })
    vi.mocked(createGuestOverlay).mockImplementation((_html, given) => {
      handlers = given
      return overlay as unknown as HTMLElement
    })
    subject = new SkistarWebcamController({
      skistarWebcams,
      baseUrl: 'https://skistar.test',
      rotationInterval: 15_000,
      refreshInterval: 300_000,
      viewTimeout: 60_000,
      request: vi.fn(),
      root: () => root as unknown as ParentNode,
      renderTemplate: (_model, callback) => callback('<div></div>'),
      loadImage: () => Promise.resolve(),
      onImageError: vi.fn(),
    })
    subject.receive([{ id: 1, imageId: '10', fetchedAt: Date.now() }])
    await flush()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('shows the image and name on the card', () => {
    expect(slide(1).getAttribute('src')).toBe(url('10', 330))
    expect([...slide(1).classes]).toEqual(['cabin-skistar-webcam-slide-active'])
    expect(slide(2).getAttribute('src')).toBeNull()
    expect(root.querySelector('[data-cabin-skistar-webcam-name]').textContent).toBe('En')
    expect(root.querySelector('[data-cabin-skistar-webcam-status]').hidden).toBe(true)
  })

  test('changes the card only when the next picture is decoded, and not under an open view', async () => {
    subject.receive([{ id: 2, imageId: '20', fetchedAt: Date.now() }])
    await flush()
    const name = root.querySelector('[data-cabin-skistar-webcam-name]')
    let decoded = () => {}
    Object.assign(slide(2), { decode: () => new Promise<void>((resolve) => (decoded = resolve)) })

    subject.rotate()
    expect(name.textContent).toBe('En')
    decoded()
    await flush()
    expect(name.textContent).toBe('To')

    Object.assign(slide(1), { decode: () => new Promise<void>((resolve) => (decoded = resolve)) })
    subject.rotate()
    subject.open()
    decoded()
    await flush()
    expect(name.textContent).toBe('To')
  })

  test('fills the view, with a placeholder for a camera without an image, and keeps it up to date', async () => {
    subject.open()
    await flush()
    expect(tile(1).querySelector('img').getAttribute('src')).toBe(url('10', 1024))
    expect(tile(2).querySelector('[data-cabin-skistar-webcam-status]').hidden).toBe(false)
    const fetched = overlay.querySelector('[data-cabin-skistar-webcam-fetched]')
    expect(fetched.querySelector('time').textContent).toBe('kl. 12:00')

    subject.receive([{ id: 2, imageId: '20', fetchedAt: Date.now() }])
    await flush()
    expect(tile(2).querySelector('img').getAttribute('src')).toBe(url('20', 1024))
    expect(tile(2).querySelector('[data-cabin-skistar-webcam-status]').hidden).toBe(true)
  })

  test('enlarges a camera, and Escape or a tap closes that before the view', async () => {
    subject.open()
    await flush()

    tapCamera(1)
    expect(single().hidden).toBe(false)
    expect(large().getAttribute('src')).toBe(url('10', 1024))
    expect(large().alt).toBe('En')
    keydown?.({ key: 'a' })
    keydown?.({ key: 'Escape' })
    expect(single().hidden).toBe(true)
    expect(overlay.remove).not.toHaveBeenCalled()

    tapCamera(1)
    const background = new FakeElement()
    background.matches = '[data-cabin-skistar-webcam-single]'
    overlay.click(background)
    expect(single().hidden).toBe(true)

    // An unknown camera and a tap on nothing do nothing.
    tapCamera(99)
    overlay.click(null)
    expect(single().hidden).toBe(true)

    keydown?.({ key: 'Escape' })
    expect(overlay.remove).toHaveBeenCalledOnce()
  })

  test('closes with the button, and a touch restarts the timeout', async () => {
    subject.open()
    subject.open()
    expect(createGuestOverlay).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(50_000)
    handlers.onActivity()
    handlers.onRetry()
    await vi.advanceTimersByTimeAsync(50_000)
    expect(overlay.remove).not.toHaveBeenCalled()
    handlers.onClose()
    expect(overlay.remove).toHaveBeenCalledOnce()
    vi.mocked(createGuestOverlay).mockClear()
  })
})

describe('preloadImage', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('downloads and decodes the image', async () => {
    const images: { src?: string }[] = []
    vi.stubGlobal(
      'Image',
      class {
        src?: string
        decode = () => Promise.resolve()
        constructor() {
          images.push(this)
        }
      }
    )
    await preloadImage('https://skistar.test/1')
    expect(images.map((image) => image.src)).toEqual(['https://skistar.test/1'])
  })
})

describe('isSkistarWebcamsResponse', () => {
  test('accepts images with and without an id, and rejects anything else', () => {
    const skistarWebcams = [
      { id: 1, imageId: '10', fetchedAt: 1 },
      { id: 2, imageId: null, fetchedAt: null },
    ]
    expect(isSkistarWebcamsResponse({ identifier: 'a', skistarWebcams })).toBe(true)
    for (const invalid of [
      null,
      { skistarWebcams },
      { identifier: 'a' },
      { identifier: 'a', skistarWebcams: [{ id: '1' }] },
    ]) {
      expect(isSkistarWebcamsResponse(invalid)).toBe(false)
    }
  })
})
