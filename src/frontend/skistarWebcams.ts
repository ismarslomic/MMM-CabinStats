import {
  fullImageWidth,
  previewImageWidth,
  SkistarWebcam,
  skistarWebcamImageUrl,
  SkistarWebcamImage,
  SkistarWebcamImageWidth,
} from '../types/SkistarWebcams'
import { formatClockTime } from './date'
import { createGuestOverlay } from './guestOverlay'

/** A webcam as the templates need it. `src` is `null` until an image of the webcam has been loaded. */
export type SkistarWebcamView = { id: number; name: string; src: string | null }

/** How soon an image that is still missing is asked for again, in milliseconds. */
const retryDelay = 30_000
/** After this many retries only the normal refresh remains: five minutes, long enough for a slow boot. */
const maximumRetries = 10

/** The dashboard card: every webcam stacked, so switching between them can crossfade. */
export type SkistarWebcamCard = {
  cameras: SkistarWebcamView[]
  activeId: number
  activeName: string
  hasImage: boolean
}

export type SkistarWebcamControllerOptions = {
  skistarWebcams: readonly SkistarWebcam[]
  baseUrl: string
  /** How long the card shows one webcam, in milliseconds. */
  rotationInterval: number
  /** How often the latest image ids are asked for, in milliseconds. */
  refreshInterval: number
  /** The fullscreen view closes after this long without touch, in milliseconds. */
  viewTimeout: number
  /** Asks the node helper for the latest image ids. */
  request: () => void
  /** The DOM of the module instance, `null` while it is not on the page. */
  root: () => ParentNode | null
  /** Renders the fullscreen view template. */
  renderTemplate: (model: object, callback: (html: string) => void) => void
  /** Downloads an image, so it is in the browser cache before it is shown. */
  loadImage: (url: string) => Promise<void>
  onImageError: (message: string) => void
}

/** Downloads and decodes an image in the background. */
export async function preloadImage(url: string): Promise<void> {
  const image = new Image()
  image.src = url
  await image.decode()
}

/**
 * State and behaviour of a `skistar-webcams` instance. Images are changed directly in the DOM, never with `updateDom`, so
 * nothing flickers or moves. An image is only shown once it has been downloaded, so the previous one stays until then,
 * and also when the download fails. The browser caches SkiStar images, so an unchanged image id costs nothing.
 */
export class SkistarWebcamController {
  private readonly latest = new Map<number, { imageId: string; fetchedAt: number }>()
  /** Image id of each webcam that is downloaded, by width. */
  private readonly loaded = {
    [previewImageWidth]: new Map<number, string>(),
    [fullImageWidth]: new Map<number, string>(),
  }
  private readonly pending = new Set<string>()
  /** When the preview shown for each webcam was last confirmed to be the latest image. */
  private readonly confirmed = new Map<number, number>()
  private activeIndex = 0
  /** Until the first rotation the card shows the first webcam in the list, whichever image arrives first. */
  private hasRotated = false
  private retries = 0
  private retryTimer?: ReturnType<typeof setTimeout>
  private rotationTimer?: ReturnType<typeof setInterval>
  private refreshTimer?: ReturnType<typeof setInterval>
  private viewTimer?: ReturnType<typeof setTimeout>
  private overlay?: HTMLElement
  private isViewOpen = false
  private renderCount = 0
  private enlargedId?: number
  private keyHandler?: (event: KeyboardEvent) => void

  constructor(private readonly options: SkistarWebcamControllerOptions) {}

  /** Fetches at once and starts refreshing and rotating. Safe to call again. */
  start(): void {
    this.stop()
    this.options.request()
    this.refreshTimer = setInterval(() => this.options.request(), this.options.refreshInterval)
    this.startRotation()
    this.retries = 0
    this.scheduleRetry()
  }

  stop(): void {
    this.close()
    clearInterval(this.refreshTimer)
    clearInterval(this.rotationTimer)
    clearTimeout(this.retryTimer)
  }

  receive(images: readonly SkistarWebcamImage[]): void {
    for (const { id, imageId, fetchedAt } of images) {
      if (imageId === null || fetchedAt === null) continue
      this.latest.set(id, { imageId, fetchedAt })
      if (this.loaded[previewImageWidth].get(id) === imageId) this.confirmed.set(id, fetchedAt)
      this.preload(id, previewImageWidth)
      if (this.isViewOpen) this.preload(id, fullImageWidth)
    }
    this.sync()
  }

  card(): SkistarWebcamCard {
    const active = this.options.skistarWebcams[this.activeIndex]
    return {
      cameras: this.options.skistarWebcams.map((webcam) => ({
        ...webcam,
        src: this.source(webcam.id, previewImageWidth),
      })),
      activeId: active.id,
      activeName: active.name,
      hasImage: this.loaded[previewImageWidth].has(active.id),
    }
  }

  /**
   * Shows the next webcam that has an image. Its picture is decoded first: a slow device would otherwise change the
   * name at once and draw the picture when the crossfade is already over.
   */
  rotate(): void {
    const { length } = this.options.skistarWebcams
    for (let step = 1; step < length; step++) {
      const index = (this.activeIndex + step) % length
      const { id } = this.options.skistarWebcams[index]
      if (!this.loaded[previewImageWidth].has(id)) continue

      const show = () => {
        // The view may have been opened while decoding: its featured webcam must stay the one of the card.
        if (this.isViewOpen) return
        this.activeIndex = index
        this.hasRotated = true
        this.sync()
      }
      const slide = this.options.root()?.querySelector<HTMLImageElement>(`[data-cabin-skistar-webcam-slide="${id}"]`)
      if (slide?.decode) void slide.decode().then(show, show)
      else show()
      return
    }
  }

  /** Opens the fullscreen view with the webcam of the card featured, and pauses the rotation. */
  open(): void {
    if (this.isViewOpen) return
    this.isViewOpen = true
    // The featured webcam must not change under the user.
    this.hasRotated = true
    clearInterval(this.rotationTimer)

    const skistarWebcams = [...this.options.skistarWebcams]
    const [featured] = skistarWebcams.splice(this.activeIndex, 1)
    const cameras = [featured, ...skistarWebcams].map((webcam) => {
      // The preview stands in until the large image is there.
      this.preload(webcam.id, fullImageWidth)
      return { ...webcam, src: this.viewSource(webcam.id) }
    })

    this.keyHandler = (event) => {
      if (event.key !== 'Escape') return
      if (this.enlargedId === undefined) this.close()
      else this.shrink()
    }
    document.addEventListener('keydown', this.keyHandler)
    this.restartViewTimeout()

    const renderId = ++this.renderCount
    this.options.renderTemplate({ cameras, fetchedAt: this.fetchedAt() }, (html) => {
      // The view may have been closed while the template was loading.
      if (renderId !== this.renderCount) return
      const overlay = createGuestOverlay(html, {
        onClose: () => this.close(),
        onActivity: () => this.restartViewTimeout(),
        onRetry: () => {},
      })
      overlay.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null
        const camera = target?.closest<HTMLElement>('[data-cabin-skistar-webcam-enlarge]')
        if (camera) this.enlarge(Number(camera.dataset.cabinSkistarWebcamEnlarge))
        else if (target?.closest('[data-cabin-skistar-webcam-single]')) this.shrink()
      })
      document.body.append(overlay)
      this.overlay = overlay
      this.sync()
      overlay.querySelector<HTMLElement>('.cabin-overlay-close')?.focus()
    })
  }

  /** Closes the fullscreen view and resumes the rotation. */
  close(): void {
    if (!this.isViewOpen) return
    this.isViewOpen = false
    this.renderCount++
    this.enlargedId = undefined
    clearTimeout(this.viewTimer)
    if (this.keyHandler) document.removeEventListener('keydown', this.keyHandler)
    this.overlay?.remove()
    this.overlay = undefined
    this.startRotation()
  }

  private enlarge(id: number): void {
    const single = this.overlay?.querySelector<HTMLElement>('[data-cabin-skistar-webcam-single]')
    const webcam = this.options.skistarWebcams.find((candidate) => candidate.id === id)
    const image = single?.querySelector('img')
    if (!single || !webcam || !image) return
    this.enlargedId = id
    image.removeAttribute('src')
    image.alt = webcam.name
    single.querySelector('[data-cabin-skistar-webcam-single-name]')!.textContent = webcam.name
    single.hidden = false
    this.sync()
  }

  private shrink(): void {
    this.enlargedId = undefined
    const single = this.overlay?.querySelector<HTMLElement>('[data-cabin-skistar-webcam-single]')
    if (single) single.hidden = true
  }

  private startRotation(): void {
    clearInterval(this.rotationTimer)
    this.rotationTimer = setInterval(() => this.rotate(), this.options.rotationInterval)
  }

  private restartViewTimeout(): void {
    clearTimeout(this.viewTimer)
    this.viewTimer = setTimeout(() => this.close(), this.options.viewTimeout)
  }

  private source(id: number, width: SkistarWebcamImageWidth): string | null {
    const imageId = this.loaded[width].get(id)
    return imageId === undefined ? null : skistarWebcamImageUrl(this.options.baseUrl, imageId, width)
  }

  /**
   * The image of the fullscreen view. Large images are only downloaded while the view is open, so one from earlier is
   * only used when it is still the latest, or the same as the preview. Otherwise the preview is newer.
   */
  private viewSource(id: number): string | null {
    const large = this.loaded[fullImageWidth].get(id)
    const isCurrent =
      large !== undefined &&
      (large === this.latest.get(id)?.imageId || large === this.loaded[previewImageWidth].get(id))
    return isCurrent ? this.source(id, fullImageWidth) : this.source(id, previewImageWidth)
  }

  /**
   * The clock time of the oldest image on screen, so a webcam that has stopped updating is not passed off as fresh.
   * `null` before the first image.
   */
  private fetchedAt(): string | null {
    const times = [...this.confirmed.values()]
    return times.length ? formatClockTime(Math.min(...times), new Date()) : null
  }

  /** Asks again soon while a webcam has no image, e.g. when the network is not up yet after a boot. */
  private scheduleRetry(): void {
    this.retryTimer = setTimeout(() => {
      const isMissing = this.options.skistarWebcams.some((webcam) => !this.loaded[previewImageWidth].has(webcam.id))
      if (!isMissing || this.retries >= maximumRetries) return
      this.retries++
      this.options.request()
      this.scheduleRetry()
    }, retryDelay)
  }

  private preload(id: number, width: SkistarWebcamImageWidth): void {
    const imageId = this.latest.get(id)?.imageId
    const key = `${id} ${width}`
    if (imageId === undefined || this.loaded[width].get(id) === imageId || this.pending.has(key)) return
    this.pending.add(key)
    const url = skistarWebcamImageUrl(this.options.baseUrl, imageId, width)
    void this.options
      .loadImage(url)
      .then(() => {
        this.loaded[width].set(id, imageId)
        const latest = this.latest.get(id)
        if (width === previewImageWidth && latest?.imageId === imageId) this.confirmed.set(id, latest.fetchedAt)
        this.sync()
      })
      // The previous image stays; the next refresh tries again.
      .catch(() => this.options.onImageError(`Could not load webcam image ${url}`))
      .finally(() => this.pending.delete(key))
  }

  /** Brings the card and the open view up to date, touching only what changed. */
  private sync(): void {
    const { skistarWebcams } = this.options
    if (!this.hasRotated || !this.loaded[previewImageWidth].has(skistarWebcams[this.activeIndex].id)) {
      const first = skistarWebcams.findIndex((webcam) => this.loaded[previewImageWidth].has(webcam.id))
      if (first >= 0) this.activeIndex = first
    }

    const card = this.card()
    const root = this.options.root()
    for (const camera of card.cameras) {
      const slide = root?.querySelector<HTMLElement>(`[data-cabin-skistar-webcam-slide="${camera.id}"]`)
      if (!slide) continue
      setSource(slide, camera.src)
      slide.classList.toggle('cabin-skistar-webcam-slide-active', camera.id === card.activeId)
    }
    const name = root?.querySelector('[data-cabin-skistar-webcam-name]')
    if (name) name.textContent = card.activeName
    const status = root?.querySelector<HTMLElement>('[data-cabin-skistar-webcam-status]')
    if (status) status.hidden = card.hasImage

    if (!this.overlay) return
    for (const { id } of skistarWebcams) {
      const tile = this.overlay.querySelector(`[data-cabin-skistar-webcam-enlarge="${id}"]`)
      const image = tile?.querySelector('img')
      const src = this.viewSource(id)
      if (image) setSource(image, src)
      const missing = tile?.querySelector<HTMLElement>('[data-cabin-skistar-webcam-status]')
      if (missing) missing.hidden = src !== null
      if (id === this.enlargedId) {
        const single = this.overlay.querySelector<HTMLImageElement>('[data-cabin-skistar-webcam-single] img')
        if (single) setSource(single, src)
      }
    }
    const time = this.fetchedAt()
    const fetched = this.overlay.querySelector<HTMLElement>('[data-cabin-skistar-webcam-fetched]')
    if (fetched && time) fetched.querySelector('time')!.textContent = time
    if (fetched) fetched.hidden = time === null
  }
}

function setSource(image: Element, src: string | null): void {
  if (src !== null && image.getAttribute('src') !== src) image.setAttribute('src', src)
}
