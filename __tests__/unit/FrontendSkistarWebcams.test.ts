import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FrontendModule } from '../../src/types/FrontendModule'
import { MM2ModuleHelper } from './mocks/module'

const controller = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  open: vi.fn(),
  close: vi.fn(),
  receive: vi.fn(),
  card: vi.fn(() => ({ cameras: [], activeId: 1, activeName: 'En', hasImage: false })),
  options: undefined as unknown,
}))
vi.mock('../../src/frontend/skistarWebcams', () => ({
  preloadImage: vi.fn(),
  SkistarWebcamController: class {
    constructor(options: unknown) {
      controller.options = options
      return controller
    }
  },
}))

type Options = {
  request: () => void
  root: () => unknown
  renderTemplate: (model: object, callback: (html: string) => void) => void
  onImageError: (message: string) => void
}

describe('Frontend with display skistar-webcams', () => {
  const register = vi.fn()
  const send = vi.fn()
  const render = vi.fn()
  let subject: FrontendModule
  let Log: typeof import('logger')

  const create = async (config: object = {}) => {
    await import('../../src/frontend/Frontend')
    Log = await import('logger')
    subject = register.mock.lastCall![1] as FrontendModule
    Object.assign(subject, {
      name: 'MMM-CabinStats',
      identifier: 'module_1',
      config: { ...subject.defaults, display: 'skistar-webcams', ...config },
      sendSocketNotification: send,
      updateDom: vi.fn(),
      file: (path: string) => path,
      nunjucksEnvironment: () => ({ render }),
    })
    subject.start()
  }

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    global.Module = { register } as MM2ModuleHelper
  })

  afterEach(() => vi.unstubAllGlobals())

  test('starts the webcams without an apiBaseUrl', async () => {
    await create()
    expect(controller.start).toHaveBeenCalledOnce()
    expect(Log.error).not.toHaveBeenCalled()
    expect(subject.getTemplateData()).toMatchObject({ view: 'skistar-webcams' })
    expect(send).not.toHaveBeenCalled()
  })

  test('does not print an invalid list of webcams', async () => {
    await create({ skistarWebcams: [] })
    expect(Log.error).toHaveBeenCalledWith('MMM-CabinStats has an invalid skistarWebcams; using the default')
  })

  test('connects the controller to the node helper, the template and the log', async () => {
    const root = {}
    vi.stubGlobal('document', { getElementById: vi.fn(() => root) })
    await create()
    const options = controller.options as Options

    options.request()
    expect(send).toHaveBeenCalledWith('SKISTAR_WEBCAMS_REQUEST', { identifier: 'module_1', config: subject.config })
    expect(options.root()).toBe(root)
    options.onImageError('broken')
    expect(Log.error).toHaveBeenCalledWith('MMM-CabinStats: broken')

    const callback = vi.fn()
    render.mockImplementation((_template, _model, done) => done(null, '<div></div>'))
    options.renderTemplate({}, callback)
    expect(callback).toHaveBeenCalledWith('<div></div>')
    render.mockImplementation((_template, _model, done) => done(new Error('nope'), null))
    options.renderTemplate({}, callback)
    render.mockImplementation((_template, _model, done) => done(null, null))
    options.renderTemplate({}, callback)
    expect(callback).toHaveBeenCalledOnce()
  })

  test('passes on the responses of its own instance only', async () => {
    await create()
    const skistarWebcams = [{ id: 1, imageId: '10', fetchedAt: 1 }]
    subject.socketNotificationReceived('SKISTAR_WEBCAMS_RESPONSE', { identifier: 'module_2', skistarWebcams })
    subject.socketNotificationReceived('SKISTAR_WEBCAMS_RESPONSE', { identifier: 'module_1' })
    expect(controller.receive).not.toHaveBeenCalled()
    subject.socketNotificationReceived('SKISTAR_WEBCAMS_RESPONSE', { identifier: 'module_1', skistarWebcams })
    expect(controller.receive).toHaveBeenCalledExactlyOnceWith(skistarWebcams)
  })

  test('opens the view from a tap inside its own module', async () => {
    let click: (event: unknown) => void = () => {}
    class FakeElement {
      constructor(private readonly moduleId: string) {}
      closest(selector: string) {
        return selector === '.module' ? { id: this.moduleId } : this
      }
    }
    vi.stubGlobal('Element', FakeElement)
    vi.stubGlobal('document', { addEventListener: vi.fn((_type, listener) => (click = listener)) })
    await create()
    subject.notificationReceived('DOM_OBJECTS_CREATED')

    click({ target: new FakeElement('module_2') })
    click({ target: null })
    expect(controller.open).not.toHaveBeenCalled()
    click({ target: new FakeElement('module_1') })
    expect(controller.open).toHaveBeenCalledOnce()
  })

  test('closes the view when hidden, and keeps refreshing', async () => {
    vi.stubGlobal('document', { removeEventListener: vi.fn() })
    await create()
    subject.suspend()
    expect(controller.close).toHaveBeenCalledOnce()
    expect(controller.stop).not.toHaveBeenCalled()
  })

  test('stops while hidden and starts again with pauseWhenHidden', async () => {
    vi.stubGlobal('document', { removeEventListener: vi.fn() })
    await create({ pauseWhenHidden: true })
    subject.suspend()
    expect(controller.stop).toHaveBeenCalledOnce()
    subject.resume()
    expect(controller.start).toHaveBeenCalledTimes(2)
    expect(send).not.toHaveBeenCalled()
  })
})
