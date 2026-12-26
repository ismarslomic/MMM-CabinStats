import { ResolvedSkistarWebcamConfig } from '../types/Config'
import { SkistarWebcamImage } from '../types/SkistarWebcams'
import { fetchSkistarWebcamImageId } from './fetchSkistarWebcam'

/** The latest successful image of each webcam, so a failed request keeps the previous one. */
const cache = new Map<string, SkistarWebcamImage>()

export function clearSkistarWebcamCache(): void {
  cache.clear()
}

/**
 * Looks up every configured webcam concurrently. A webcam that fails is reported to `onError` and answered with its
 * last successful image, or without an image when it never had one. Never rejects because of one webcam.
 */
export async function resolveSkistarWebcams(
  config: ResolvedSkistarWebcamConfig,
  onError: (message: string) => void
): Promise<SkistarWebcamImage[]> {
  return Promise.all(
    config.skistarWebcams.map(async ({ id }) => {
      const key = `${config.skistarWebcamBaseUrl} ${id}`
      try {
        const image = { id, imageId: await fetchSkistarWebcamImageId(id, config), fetchedAt: Date.now() }
        cache.set(key, image)
        return image
      } catch (error) {
        onError(error instanceof Error ? error.message : String(error))
        return cache.get(key) ?? { id, imageId: null, fetchedAt: null }
      }
    })
  )
}
