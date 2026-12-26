import { afterEach, beforeEach, describe, expect, test, vi, type MockedFunction } from 'vitest'
import Helper from '../../src/backend/Backend'
import { parseSkistarWebcamImageId } from '../../src/backend/fetchSkistarWebcam'
import { clearSkistarWebcamCache } from '../../src/backend/resolveSkistarWebcams'
import { SocketNotification } from '../../src/constants/SocketNotifications'
import { NodeHelperModule } from 'node_helper'

/** The relevant parts of the SkiStar fragment: the latest image first, then the controls and the history. */
const page = (id: string) => `
<div class="c-lpv-webcam__image-wrapper">
  <img class="c-lpv-webcam__image c-lpv-webcam__image--loading fn-lpv-webcam__image" src="https://www.skistar.com/LpvImageService/WebcamImage/${id}/1024" data-image-label="Webkamera" alt="" />
</div>
<div class="fn-lpv-webcam__image-controls">
  <input type="hidden" data-image-url="https://www.skistar.com/LpvImageService/WebcamImage/1/1024" />
</div>`

describe('parseSkistarWebcamImageId', () => {
  test('takes the image id of the first webcam image', () => {
    expect(parseSkistarWebcamImageId(`<img src="/logo.png">${page('76141521')}${page('2')}`)).toBe('76141521')
  })

  test('accepts a relative url and attributes in any order', () => {
    const html = `<img alt="a > b" src='/LpvImageService/WebcamImage/5/1024' class='fn-lpv-webcam__image'>`
    expect(parseSkistarWebcamImageId(html)).toBe('5')
  })

  test.each([
    '',
    '<img class="fn-lpv-webcam__image-controls" src="/LpvImageService/WebcamImage/5/1024">',
    '<img class="fn-lpv-webcam__image" src="/images/offline.png">',
    '<img class="fn-lpv-webcam__image">',
    '<!-- <img class="fn-lpv-webcam__image" src="/LpvImageService/WebcamImage/5/1024"> -->',
  ])('finds nothing in %j', (html) => {
    expect(parseSkistarWebcamImageId(html)).toBeUndefined()
  })
})

describe('Backend skistarWebcams', () => {
  let helper: NodeHelperModule
  let send: MockedFunction<typeof helper.sendSocketNotification>
  let fetchMock: ReturnType<typeof vi.fn>

  const config = {
    skistarWebcams: [
      { id: 129, name: 'Totten' },
      { id: 22, name: 'Basen' },
    ],
  }
  const respond = (images: Record<string, string>) =>
    fetchMock.mockImplementation((url: string) => {
      const id = images[new URL(url).searchParams.get('webcamId') ?? '']
      return Promise.resolve(id ? new Response(page(id)) : new Response('', { status: 500 }))
    })
  const request = async () => {
    helper.socketNotificationReceived(SocketNotification.SKISTAR_WEBCAMS_REQUEST, { identifier: 'module_1', config })
    await new Promise((resolve) => setImmediate(resolve))
  }

  beforeEach(() => {
    clearSkistarWebcamCache()
    vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(1_000)
    helper = new Helper()
    send = helper.sendSocketNotification as typeof send
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  test('looks up every webcam on its own page', async () => {
    respond({ 129: '11', 22: '12' })
    await request()

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(
      [129, 22].map(
        (id) =>
          `https://www.skistar.com/no/vare-skisteder/hemsedal/vinter-i-hemsedal/var-og-bakker/webcams-hemsedal/WebCam/?webcamId=${id}&areaId=hemsedal`
      )
    )
    expect(send).toHaveBeenCalledExactlyOnceWith(SocketNotification.SKISTAR_WEBCAMS_RESPONSE, {
      identifier: 'module_1',
      skistarWebcams: [
        { id: 129, imageId: '11', fetchedAt: 1_000 },
        { id: 22, imageId: '12', fetchedAt: 1_000 },
      ],
    })
  })

  test('keeps the last image of a webcam that fails, without affecting the others', async () => {
    respond({ 129: '11' })
    await request()
    expect(send).toHaveBeenLastCalledWith(SocketNotification.SKISTAR_WEBCAMS_RESPONSE, {
      identifier: 'module_1',
      skistarWebcams: [
        { id: 129, imageId: '11', fetchedAt: 1_000 },
        { id: 22, imageId: null, fetchedAt: null },
      ],
    })

    vi.setSystemTime(2_000)
    respond({ 22: '22' })
    await request()
    expect(send).toHaveBeenLastCalledWith(SocketNotification.SKISTAR_WEBCAMS_RESPONSE, {
      identifier: 'module_1',
      skistarWebcams: [
        { id: 129, imageId: '11', fetchedAt: 1_000 },
        { id: 22, imageId: '22', fetchedAt: 2_000 },
      ],
    })
  })

  test('ignores a malformed request', async () => {
    helper.socketNotificationReceived(SocketNotification.SKISTAR_WEBCAMS_REQUEST, { identifier: 'module_1' })
    await new Promise((resolve) => setImmediate(resolve))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})
