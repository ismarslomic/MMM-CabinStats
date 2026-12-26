import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import nunjucks from 'nunjucks'
import { SkistarWebcamController } from '../../src/frontend/skistarWebcams'
import { formatClockTime } from '../../src/frontend/date'
import { resolveConfig } from '../../src/types/Config'
import { hemsedalSkistarWebcams } from '../../src/types/SkistarWebcams'
import translations from '../../translations/nb.json'

const skistarWebcams = [
  { id: 1, name: 'En' },
  { id: 2, name: 'To' },
  { id: 3, name: 'Tre' },
]
const image = (id: number, imageId: string) => ({ id, imageId, fetchedAt: 1_000 })
const url = (imageId: string, width = 330) => `https://skistar.test/LpvImageService/WebcamImage/${imageId}/${width}`

function controller(loadImage = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve())) {
  const options = {
    skistarWebcams,
    baseUrl: 'https://skistar.test',
    rotationInterval: 15_000,
    refreshInterval: 300_000,
    viewTimeout: 60_000,
    request: vi.fn(),
    root: () => null,
    renderTemplate: vi.fn(),
    loadImage,
    onImageError: vi.fn(),
  }
  return { subject: new SkistarWebcamController(options), options }
}

/** Lets the image downloads resolve. */
const flush = () => vi.advanceTimersByTimeAsync(0)

describe('SkistarWebcamController', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('asks for images at start and then every refresh interval', async () => {
    const { subject, options } = controller()
    subject.start()
    subject.start()
    // Every webcam has an image, so there is nothing to retry.
    subject.receive([image(1, '10'), image(2, '20'), image(3, '30')])
    await flush()
    options.request.mockClear()
    vi.advanceTimersByTime(600_000)
    expect(options.request).toHaveBeenCalledTimes(2)
    subject.stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('rotates between the webcams that have an image', async () => {
    const { subject } = controller()
    subject.start()
    expect(subject.card()).toMatchObject({ activeId: 1, hasImage: false })

    subject.receive([image(2, '20'), image(3, '30')])
    await flush()
    expect(subject.card()).toMatchObject({ activeId: 2, activeName: 'To', hasImage: true })
    vi.advanceTimersByTime(15_000)
    expect(subject.card().activeId).toBe(3)
    vi.advanceTimersByTime(15_000)
    expect(subject.card().activeId).toBe(2)
  })

  test('downloads an unchanged image once and keeps the old one when a download fails', async () => {
    const loadImage = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve())
    const { subject, options } = controller(loadImage)
    subject.receive([image(1, '10')])
    await flush()
    subject.receive([image(1, '10')])
    expect(loadImage).toHaveBeenCalledExactlyOnceWith(url('10'))

    loadImage.mockRejectedValueOnce(new Error('offline'))
    subject.receive([image(1, '11')])
    await flush()
    expect(subject.card().cameras[0].src).toBe(url('10'))
    expect(options.onImageError).toHaveBeenCalledOnce()

    subject.receive([image(1, '11'), { id: 2, imageId: null, fetchedAt: null }])
    await flush()
    expect(subject.card().cameras[0].src).toBe(url('11'))
  })

  test('features the shown webcam in the fullscreen view and pauses the rotation until it closes', async () => {
    const { subject, options } = controller()
    subject.start()
    subject.receive([image(1, '10'), image(2, '20')])
    await flush()
    vi.advanceTimersByTime(15_000)

    subject.open()
    const [model] = options.renderTemplate.mock.calls[0]
    expect(model.cameras.map((camera: { id: number }) => camera.id)).toEqual([2, 1, 3])
    expect(model.cameras[0].src).toBe(url('20'))
    expect(model.fetchedAt).toBe(formatClockTime(1_000, new Date()))
    expect(options.loadImage).toHaveBeenCalledWith(url('20', 1024))
    vi.advanceTimersByTime(45_000)
    expect(subject.card().activeId).toBe(2)

    // The view closes by itself after a minute without touch.
    vi.advanceTimersByTime(15_000 + 15_000)
    expect(subject.card().activeId).toBe(1)
  })
})

describe('SkistarWebcamController fixes', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-26T12:00:00'))
    vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const viewModel = (options: ReturnType<typeof controller>['options']) => options.renderTemplate.mock.lastCall![0]

  test('does not show an older large image than the preview when the view is opened again', async () => {
    const loadImage = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve())
    const { subject, options } = controller(loadImage)
    subject.receive([image(1, '10')])
    await flush()
    subject.open()
    await flush()
    expect(loadImage).toHaveBeenCalledWith(url('10', 1024))
    subject.close()

    subject.receive([image(1, '11')])
    await flush()
    // The new large image fails to load.
    loadImage.mockRejectedValue(new Error('offline'))
    subject.open()
    expect(viewModel(options).cameras[0]).toMatchObject({ src: url('11') })
  })

  test('starts on the first webcam of the list, whichever image arrives first', async () => {
    const { subject } = controller()
    subject.receive([image(3, '30')])
    await flush()
    expect(subject.card().activeId).toBe(3)
    subject.receive([image(1, '10'), image(2, '20')])
    await flush()
    expect(subject.card().activeId).toBe(1)
  })

  test('tells the time of the oldest image shown, with the day when it is not today', async () => {
    const at = (value: string) => new Date(value).getTime()
    const { subject, options } = controller()
    subject.receive([
      { id: 1, imageId: '10', fetchedAt: at('2026-12-25T09:10:00') },
      { id: 2, imageId: '20', fetchedAt: at('2026-12-26T11:55:00') },
    ])
    await flush()
    subject.open()
    expect(viewModel(options).fetchedAt).toBe('i går kl. 09:10')
  })

  test('asks again soon while an image is missing, a limited number of times', async () => {
    const { subject, options } = controller()
    subject.start()
    options.request.mockClear()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(options.request).toHaveBeenCalledTimes(1)
    // Ten retries in five minutes and no more: after that only the two normal refreshes are left.
    await vi.advanceTimersByTimeAsync(570_000)
    expect(options.request).toHaveBeenCalledTimes(12)

    subject.start()
    subject.receive([image(1, '10'), image(2, '20'), image(3, '30')])
    options.request.mockClear()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(options.request).not.toHaveBeenCalled()
    subject.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('webcam config', () => {
  test('uses the five Hemsedal webcams and rejects an invalid list', () => {
    expect(resolveConfig({}).skistarWebcams).toBe(hemsedalSkistarWebcams)
    expect(resolveConfig({ skistarWebcams }).skistarWebcams).toBe(skistarWebcams)
    for (const invalid of [[], [{ id: 0, name: 'x' }], [{ id: 1 }], [skistarWebcams[0], skistarWebcams[0]], 'all']) {
      expect(resolveConfig({ skistarWebcams: invalid }).skistarWebcams).toBe(hemsedalSkistarWebcams)
    }
  })
})

describe('templates/skistar-webcams.njk', () => {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(new URL('../../', import.meta.url).pathname))
  env.addFilter('translate', (key: string) => (translations as Record<string, string>)[key] ?? `MISSING ${key}`)

  test('renders every webcam, the time and a placeholder for one without an image', () => {
    const html = env.render('templates/skistar-webcams.njk', {
      cameras: [
        { id: 1, name: 'En', src: url('10', 1024) },
        { id: 2, name: 'To', src: null },
      ],
      fetchedAt: 'kl. 12:28',
    })
    expect(html).toContain('Hemsedal · Hentet <time>kl. 12:28</time>')
    expect(html).toContain(`src="${url('10', 1024)}"`)
    expect(html.match(/data-cabin-skistar-webcam-enlarge=/g)).toHaveLength(2)
    expect(html).toContain('Ikke tilgjengelig')
    expect(html).not.toContain('MISSING')
  })
})
