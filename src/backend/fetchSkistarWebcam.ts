import { ResolvedSkistarWebcamConfig } from '../types/Config'

/** Path of the SkiStar web page fragment with the latest and the historical images of a Hemsedal webcam. */
const webcamPath = '/no/vare-skisteder/hemsedal/vinter-i-hemsedal/var-og-bakker/webcams-hemsedal/WebCam/'

/** Class of the `<img>` that holds the latest image. */
const imageClass = 'fn-lpv-webcam__image'

/** An attribute value of a tag, `undefined` when the tag does not have the attribute. */
function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)
  return match?.[1] ?? match?.[2]
}

/**
 * The image id in the `src` of the first `img.fn-lpv-webcam__image`. A few tags and attributes are all that is needed,
 * so no HTML parser is a dependency. `undefined` when the page no longer looks like that.
 */
export function parseSkistarWebcamImageId(html: string): string | undefined {
  // Comments are matched as well, so an image that is commented out is skipped with its comment.
  const tags = html.match(/<!--[\s\S]*?-->|<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) ?? []
  const image = tags.find(
    (tag) => !tag.startsWith('<!--') && attribute(tag, 'class')?.split(/\s+/).includes(imageClass)
  )
  const src = image === undefined ? undefined : attribute(image, 'src')
  return src === undefined ? undefined : /\/LpvImageService\/WebcamImage\/(\d+)\/\d+(?:\?|$)/.exec(src)?.[1]
}

/**
 * Looks up the id of the latest image of a webcam.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status or unexpected HTML.
 */
export async function fetchSkistarWebcamImageId(
  webcamId: number,
  { skistarWebcamBaseUrl, requestTimeout }: ResolvedSkistarWebcamConfig,
  fetchFn: typeof fetch = fetch
): Promise<string> {
  const url = `${skistarWebcamBaseUrl}${webcamPath}?webcamId=${webcamId}&areaId=hemsedal`
  let html: string
  try {
    const response = await fetchFn(url, {
      headers: { Accept: 'text/html' },
      signal: AbortSignal.timeout(requestTimeout),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
    html = await response.text()
  } catch (error) {
    throw new Error(`Request to ${url} failed: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    })
  }

  const imageId = parseSkistarWebcamImageId(html)
  if (imageId === undefined) throw new Error(`No webcam image found in the response from ${url}`)
  return imageId
}
