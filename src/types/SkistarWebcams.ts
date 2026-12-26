import { isNumber, isRecord, isString } from './guards'

/** A webcam to show. Only the webcam id and its name are configured, image ids are always looked up. */
export type SkistarWebcam = { id: number; name: string }

/** SkiStar Hemsedal webcams shown by default, in the order they rotate. */
export const hemsedalSkistarWebcams: readonly SkistarWebcam[] = [
  { id: 129, name: 'Toppstasjon Totten 2' },
  { id: 22, name: 'Baseområdet' },
  { id: 140, name: 'Lodge Express (F)' },
  { id: 21, name: 'SkiStar Lodge' },
  { id: 16, name: 'Tindenheisen (I)' },
]

/** The latest known image of one webcam. */
export type SkistarWebcamImage = {
  /** The webcam id. */
  id: number
  /** SkiStar image id, which changes with every new image. `null` when no image has ever been fetched. */
  imageId: string | null
  /** When `imageId` was last confirmed, as a Unix timestamp in milliseconds. `null` without an image. */
  fetchedAt: number | null
}

/** SkiStar serves every image in two widths, in pixels: this one for the dashboard card. */
export const previewImageWidth = 330
/** The large image, for the fullscreen view. */
export const fullImageWidth = 1024

export type SkistarWebcamImageWidth = typeof previewImageWidth | typeof fullImageWidth

export function skistarWebcamImageUrl(baseUrl: string, imageId: string, width: SkistarWebcamImageWidth): string {
  return `${baseUrl}/LpvImageService/WebcamImage/${imageId}/${width}`
}

/** `true` for a non-empty list of webcams with unique, positive ids and a name. */
export function isSkistarWebcamList(value: unknown): value is SkistarWebcam[] {
  if (!Array.isArray(value) || value.length === 0) return false
  const valid = value.every(
    (webcam) =>
      isRecord(webcam) &&
      Number.isInteger(webcam.id) &&
      (webcam.id as number) > 0 &&
      isString(webcam.name) &&
      webcam.name.trim() !== ''
  )
  return valid && new Set(value.map((webcam) => (webcam as SkistarWebcam).id)).size === value.length
}

export function isSkistarWebcamImage(value: unknown): value is SkistarWebcamImage {
  return (
    isRecord(value) &&
    isNumber(value.id) &&
    (value.imageId === null || isString(value.imageId)) &&
    (value.fetchedAt === null || isNumber(value.fetchedAt))
  )
}
