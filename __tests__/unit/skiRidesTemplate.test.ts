import nunjucks from 'nunjucks'
import { describe, expect, test } from 'vitest'
import { toTemplateData } from '../../src/frontend/display'
import { buildViewModel } from '../../src/frontend/viewModel'
import { defaultConfig } from '../../src/types/Config'
import { SkiRideStats } from '../../src/types/SkiRideStats'
import translations from '../../translations/nb.json'
import fixture from '../fixtures/ski-rides.json'

/** The latest ski day in the fixture is 6 December 2026. */
const winter = new Date('2026-12-15T18:34:00')

const root = new URL('../../', import.meta.url).pathname

/** The nunjucks environment of MagicMirror, with a `translate` filter that fills in the `{name}` placeholders. */
function render(
  skiRideStats: SkiRideStats | null = fixture as unknown as SkiRideStats,
  { today = winter, fetchedAt }: { today?: Date; fetchedAt?: number } = {}
): string {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(root), { trimBlocks: true, lstripBlocks: true })
  env.addFilter('translate', (key: string, values: Record<string, unknown> = {}) => {
    const text = (translations as Record<string, string>)[key] ?? key
    return new nunjucks.runtime.SafeString(text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name])))
  })
  const model = buildViewModel({
    config: { ...defaultConfig, apiBaseUrl: 'http://backend.example:8080', display: 'ski-rides' },
    liveStats: undefined,
    guestFactIndex: 0,
    cabinFactIndex: 0,
    skiRideStats: skiRideStats ?? undefined,
    skiRideAvatars: { 'guest-1': 'data:image/jpeg;base64,AQID' },
    fetchedAt,
    today,
  })
  return env.render('templates/MMM-CabinStats.njk', toTemplateData(model, today))
}

describe('templates/MMM-CabinStats.njk ski rides season buttons', () => {
  const buttons = (html: string) => html.match(/<button[^>]*data-cabin-season-step[^>]*>/g) ?? []

  test('shows a previous button, hidden at the current season where there is no next', () => {
    const [previous, next] = buttons(render())
    expect(previous).toContain('data-cabin-season-step="-1"')
    expect(previous).toContain('aria-label="Forrige sesong"')
    expect(previous).not.toContain('disabled')
    expect(next).toContain('data-cabin-season-step="1"')
    expect(next).toContain('disabled')
  })

  test('shows no buttons when there is no other season', () => {
    const base = fixture as unknown as SkiRideStats
    const entries = base.seasons[0].entries.map((entry) => ({ ...entry, skiDays: { current: 2 } }))
    expect(buttons(render({ ...base, seasons: [{ ...base.seasons[0], entries }] }))).toHaveLength(0)
  })
})

describe('templates/MMM-CabinStats.njk ski rides', () => {
  /** The `<li>` rows of the list that follows the heading with this text. */
  function rows(html: string, heading: string): string[] {
    const section = html.split('<section').find((part) => part.includes(`>${heading}</h3>`)) ?? ''
    return section.split('<li class="cabin-ski-guest">').slice(1)
  }

  test('renders the heading and two separate lists, the latest ski day and the season', () => {
    const html = render()
    expect(html).toContain('aria-label="Skikjøring"')
    expect(html).toContain('>Siste skidag søndag 6. des.</h3>')
    expect(html).toContain('>Sesongen 2026/2027</h3>')
    expect(html.indexOf('Siste skidag')).toBeLessThan(html.indexOf('Sesongen 2026/2027'))
  })

  test('lists only the skiers of the latest day in the first list, and all skiers of the season in the second', () => {
    const html = render()
    const day = rows(html, 'Siste skidag søndag 6. des.')
    const season = rows(html, 'Sesongen 2026/2027')
    expect(day).toHaveLength(2)
    expect(season).toHaveLength(4)
    expect(day.join()).not.toContain('Carl')
    expect(season.join()).toContain('Carl')
  })

  test('shows avatar, name, position and drop of the day, and no ski days', () => {
    const [anna, bjorn] = rows(render(), 'Siste skidag søndag 6. des.')
    expect(anna).toContain('<img class="cabin-avatar-image" src="data:image/jpeg;base64,AQID" alt="">')
    expect(anna).toContain('>Anna</div>')
    expect(anna).toContain('aria-label="Plass 1">#1</span>')
    expect(anna).toContain('>1\u00a0543<span class="cabin-ski-unit">&nbsp;m</span></span>')
    expect(anna).not.toContain('dag')
    // No photo for Bjørn: the initials show.
    expect(bjorn).not.toContain('<img')
    expect(bjorn).toContain('>BT</span>')
    expect(bjorn).toContain('aria-label="Plass 2">#2</span>')
    expect(bjorn).toContain('>1\u00a0523<span class="cabin-ski-unit">&nbsp;m</span></span>')
  })

  test('shows avatar, name, position, drop, ski days and the change of the season', () => {
    const [anna, , carl] = rows(render(), 'Sesongen 2026/2027')
    expect(anna).toContain('>Anna</div>')
    expect(anna).toContain('aria-label="Plass 1">#1</span>')
    expect(anna).toContain('>5\u00a0225<span class="cabin-ski-unit">&nbsp;m</span></span>')
    expect(anna).toContain('2 skidager')
    expect(anna).toContain('aria-label="25 færre skidager enn forrige sesong">▼&nbsp;25</span>')
    expect(carl).toContain('1 skidag')
    expect(carl).toContain('>3\u00a0682<span class="cabin-ski-unit">&nbsp;m</span></span>')
  })

  test('shows an increase and no change, and leaves it out without a previous season', () => {
    const base = fixture as unknown as SkiRideStats
    const [first, second, third] = base.seasons[0].entries
    const entries = [
      { ...first, skiDays: { current: 5, previous: 2, diff: 3 } },
      { ...second, skiDays: { current: 5, previous: 5, diff: 0 } },
      { ...third, skiDays: { current: 5, previous: null, diff: null } },
    ]
    const html = render({ ...base, seasons: [{ ...base.seasons[0], entries }] })
    expect(html).toContain('aria-label="3 flere skidager enn forrige sesong">▲&nbsp;3</span>')
    expect(html).toContain('aria-label="Like mange skidager som forrige sesong">=</span>')
    // Only the first two skiers have a change of ski days.
    expect(html.match(/aria-label="[^"]*skidager[^"]*">[▲=]/g)).toHaveLength(2)
  })

  test('shows the change of drop height and position like the ski days: green up is better, red down is worse', () => {
    const base = fixture as unknown as SkiRideStats
    const [first, second, third] = base.seasons[0].entries
    const entries = [
      {
        ...first,
        dropHeight: { current: 9000, previous: 7000, diff: 2000 },
        position: { current: 1, previous: 3, diff: -2 },
      },
      {
        ...second,
        dropHeight: { current: 7000, previous: 9000, diff: -2000 },
        position: { current: 3, previous: 1, diff: 2 },
      },
      {
        ...third,
        dropHeight: { current: 5000, previous: 5000, diff: 0 },
        position: { current: 2, previous: 2, diff: 0 },
      },
    ]
    const html = render({ ...base, seasons: [{ ...base.seasons[0], entries }] })
    // Better: more drop height, and two positions up (a negative difference).
    expect(html).toContain(
      'cabin-ski-change-up" aria-label="2\u00a0000 meter mer fall enn forrige sesong">▲&nbsp;2\u00a0000</span>'
    )
    expect(html).toContain('cabin-ski-change-up" aria-label="Opp fra plass 3 forrige sesong">▲&nbsp;2</span>')
    // Worse.
    expect(html).toContain(
      'cabin-ski-change-down" aria-label="2\u00a0000 meter mindre fall enn forrige sesong">▼&nbsp;2\u00a0000</span>'
    )
    expect(html).toContain('cabin-ski-change-down" aria-label="Ned fra plass 1 forrige sesong">▼&nbsp;2</span>')
    // The same.
    expect(html).toContain('aria-label="Like mye fall som forrige sesong">=</span>')
    expect(html).toContain('aria-label="Samme plass som forrige sesong">=</span>')
  })

  test('shows no change of drop height and position in the list of the latest ski day', () => {
    const html = render()
    const day = html.slice(html.indexOf('Siste skidag'), html.indexOf('Sesongen'))
    expect(day).not.toContain('cabin-ski-change')
    expect(day).not.toContain('cabin-ski-metric')
  })

  test('leaves out the list of the latest day when nobody skied in the window', () => {
    const base = fixture as unknown as SkiRideStats
    const html = render({ ...base, days: [] })
    expect(html).not.toContain('Siste skidag')
    expect(html).toContain('>Sesongen 2026/2027</h3>')
  })

  test.each([
    ['2026-12-06T12:00:00', 'Siste skidag i dag'],
    ['2026-12-07T12:00:00', 'Siste skidag i går'],
    ['2026-12-08T12:00:00', 'Siste skidag søndag 6. des.'],
    ['2027-03-20T12:00:00', 'Siste skidag søndag 6. des.'],
  ])('on %s the heading of the latest day is "%s"', (today, heading) => {
    const html = render(undefined, { today: new Date(today) })
    expect(html).toContain(`>${heading}</h3>`)
    expect(html).toContain(`aria-label="${heading}"`)
  })

  test.each([
    [20_000, 'akkurat nå'],
    [60_000, 'for 1 minutt siden'],
    [4 * 60_000, 'for 4 minutter siden'],
    [60 * 60_000, 'for 1 time siden'],
    [5 * 60 * 60_000, 'for 5 timer siden'],
    [24 * 60 * 60_000, 'for 1 dag siden'],
    [3 * 24 * 60 * 60_000, 'for 3 dager siden'],
  ])('shows when the stats were fetched %j milliseconds ago at the bottom: "%s"', (elapsed, text) => {
    const html = render(undefined, { fetchedAt: winter.getTime() - elapsed })
    expect(html).toMatch(new RegExp(`<p class="cabin-ski-updated small">\\s*${text}\\s*</p>`))
    // After both lists.
    expect(html.indexOf('cabin-ski-updated')).toBeGreaterThan(html.lastIndexOf('cabin-ski-guest"'))
  })

  test('shows no age line without a fetch time', () => {
    expect(render()).not.toContain('cabin-ski-updated')
  })

  test('renders nothing without stats', () => {
    expect(render(null).trim()).toBe('')
  })
})
