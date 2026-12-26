import { expect, test, type Locator, type Page } from '@playwright/test'

const mockBackend = 'http://127.0.0.1:8081'

/**
 * The instances in `mm/config.js` all render a region named like this. They are told apart by their content, because
 * every instance reads a different mock backend scenario.
 */
function regions(page: Page): Locator {
  return page.getByRole('region', { name: 'Hyttestatistikk' })
}

function occupiedMixed(page: Page): Locator {
  return regions(page).filter({ has: page.getByRole('listitem').filter({ hasText: 'Carl' }) })
}

function notOccupiedNext(page: Page): Locator {
  return regions(page).filter({ has: page.getByRole('heading', { level: 2, name: /^Neste besøk/ }) })
}

function guestWithoutAvatar(page: Page): Locator {
  return regions(page).filter({ has: page.getByRole('listitem').filter({ hasText: 'Eva' }) })
}

function flaky(page: Page): Locator {
  return regions(page)
    .filter({ has: page.getByRole('listitem').filter({ hasText: 'Bjørn' }) })
    .filter({
      hasNot: page.getByRole('listitem').filter({ hasText: 'Carl' }),
    })
}

test.describe('MMM-CabinStats', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post(`${mockBackend}/flaky/control/up`)
    await page.goto('/')
  })

  test.afterEach(async ({ request }) => {
    await request.post(`${mockBackend}/flaky/control/up`)
  })

  test.describe('occupied view', () => {
    test('shows heading, remaining nights and the guests with visit numbers', async ({ page }) => {
      const view = occupiedMixed(page)
      await expect(view.getByRole('heading', { level: 2, name: 'Velkommen til hytta' })).toBeVisible()
      await expect(view.getByText('2 netter igjen')).toBeVisible()

      const guests = view.getByRole('list', { name: 'Gjester på hytta' }).getByRole('listitem')
      await expect(guests).toHaveCount(3)
      await expect(guests.nth(0)).toContainText('Anna')
      await expect(guests.nth(0)).toContainText('besøk nr. 14')
      await expect(guests.nth(1)).toContainText('Bjørn')
      await expect(guests.nth(1)).toContainText('besøk nr. 12')
      await expect(guests.nth(2)).toContainText('Carl')
      await expect(guests.nth(2)).toContainText('Første besøk!')
    })

    test('gives the badge only to the top visitor', async ({ page }) => {
      const guests = occupiedMixed(page).getByRole('list', { name: 'Gjester på hytta' }).getByRole('listitem')
      await expect(guests.filter({ hasText: 'Anna' }).getByRole('img', { name: 'Hyttas største fan' })).toBeVisible()
      await expect(guests.filter({ hasText: 'Bjørn' }).getByRole('img', { name: 'Hyttas største fan' })).toHaveCount(0)
      await expect(guests.filter({ hasText: 'Carl' }).getByRole('img', { name: 'Hyttas største fan' })).toHaveCount(0)
    })

    test('shows the next visit with its guests', async ({ page }) => {
      const next = occupiedMixed(page).getByRole('region', { name: 'Neste besøk' })
      await expect(next.getByRole('heading', { level: 3, name: 'Neste besøk 20.–23. nov.' })).toBeVisible()
      const guests = next.getByRole('list', { name: 'Gjester neste besøk' }).getByRole('listitem')
      await expect(guests).toHaveCount(2)
      await expect(guests.filter({ hasText: 'Anna' })).toBeVisible()
      await expect(guests.filter({ hasText: 'Dora' })).toBeVisible()
    })

    test('rotates the guest facts and the cabin facts', async ({ page }) => {
      const view = occupiedMixed(page)
      for (const fact of [
        'Anna har vært på hytta flest ganger.',
        'Dette er Carls første besøk!',
        'Gjengen har vært samlet 5 ganger.',
        'Hytta har vært besøkt 120 ganger.',
        'Det er 300 netter totalt.',
      ]) {
        await expect(view.getByText(fact)).toBeVisible()
      }
    })

    test('loads the avatar photos from the backend', async ({ page }) => {
      const photos = occupiedMixed(page).getByRole('list', { name: 'Gjester på hytta' }).getByRole('presentation')
      await expect(photos).toHaveCount(3)
      for (const photo of await photos.all()) {
        await expect(photo).toHaveJSProperty('complete', true)
        await expect(photo).not.toHaveJSProperty('naturalWidth', 0)
      }
    })

    test('falls back to initials for a guest without avatar', async ({ page }) => {
      const eva = guestWithoutAvatar(page).getByRole('listitem').filter({ hasText: 'Eva' })
      await expect(eva.getByText('EE')).toBeVisible()
      await expect(eva.getByRole('presentation')).toHaveCount(0)
    })
  })

  test.describe('compact view', () => {
    test('shows the next visit, its guests and the totals', async ({ page }) => {
      const view = notOccupiedNext(page)
      await expect(view.getByRole('heading', { level: 2, name: 'Neste besøk om 14 dager' })).toBeVisible()
      await expect(view.getByText('20.–23. nov.')).toBeVisible()
      const guests = view.getByRole('list', { name: 'Gjester neste besøk' }).getByRole('listitem')
      await expect(guests).toHaveCount(2)
      await expect(guests.filter({ hasText: 'Anna' })).toBeVisible()
      await expect(guests.filter({ hasText: 'Dora' })).toBeVisible()
      await expect(view.getByText('Dora kommer tilbake etter 8 måneder.')).toBeVisible()
      await expect(view.getByRole('list', { name: 'Totalt' }).getByRole('listitem')).toHaveText([
        '120 besøk',
        '300 netter',
        '25 gjester',
      ])
    })

    test('rotates the cabin facts', async ({ page }) => {
      const view = notOccupiedNext(page)
      await expect(view.getByText('Hytta har vært besøkt 120 ganger.')).toBeVisible()
      await expect(view.getByText('Det er 300 netter totalt.')).toBeVisible()
    })
  })

  test('shows the config error when apiBaseUrl is missing', async ({ page }) => {
    await expect(page.getByRole('alert')).toHaveText('MMM-CabinStats: sett apiBaseUrl i config.js')
  })

  test('keeps the instances independent', async ({ page }) => {
    await expect(occupiedMixed(page)).toHaveCount(1)
    await expect(notOccupiedNext(page)).toHaveCount(1)
    await expect(occupiedMixed(page).getByRole('heading', { name: /^Neste besøk om/ })).toHaveCount(0)
    await expect(notOccupiedNext(page).getByRole('heading', { name: 'Velkommen til hytta' })).toHaveCount(0)
    await expect(notOccupiedNext(page).getByText('Carl')).toHaveCount(0)
    await expect(occupiedMixed(page).getByText('Dora kommer tilbake etter 8 måneder.')).toHaveCount(0)
  })

  test('shows nothing while the backend is down, recovers, and keeps the data on a later outage', async ({
    page,
    request,
  }) => {
    await request.post(`${mockBackend}/flaky/control/down`)
    await page.reload()
    await expect(occupiedMixed(page)).toBeVisible()
    await expect(notOccupiedNext(page)).toBeVisible()
    await expect(guestWithoutAvatar(page)).toBeVisible()
    await expect(regions(page)).toHaveCount(3)

    await request.post(`${mockBackend}/flaky/control/up`)
    await expect(flaky(page)).toBeVisible({ timeout: 10_000 })
    await expect(regions(page)).toHaveCount(4)

    await request.post(`${mockBackend}/flaky/control/down`)
    await page.waitForTimeout(3000)
    await expect(flaky(page)).toBeVisible()
  })

  test.describe('guest view', () => {
    // The mirror is a portrait 1440x2560 screen, and the profile is drawn for it.
    test.use({ viewport: { width: 1440, height: 2560 } })

    test.beforeEach(async ({ page }) => {
      // The heatmap marks the months after today, so the fixtures need a fixed day.
      await page.clock.setFixedTime(new Date('2026-10-10T10:00:00'))
    })

    // A guest can be in both the current guests and the next visit, so pick the list.
    function guestButton(view: Locator, name: string, list = 'Gjester på hytta'): Locator {
      return view.getByRole('list', { name: list }).getByRole('button', { name: `Vis statistikk for ${name}` })
    }

    function guestDialog(page: Page, name: string): Locator {
      return page.getByRole('dialog', { name: `Statistikk for ${name}` })
    }

    function tile(dialog: Locator, label: string): Locator {
      return dialog.getByRole('listitem').filter({ hasText: label })
    }

    test('opens the guest view from an avatar and closes it with the close button', async ({ page }) => {
      await guestButton(occupiedMixed(page), 'Anna').click()

      const dialog = guestDialog(page, 'Anna Testesen')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('heading', { level: 2, name: /Anna Testesen$/ })).toBeVisible()
      await expect(dialog.getByText('Hyttehistorikk · 2019–2026')).toBeVisible()

      await dialog.getByRole('button', { name: 'Lukk' }).click()
      await expect(dialog).toHaveCount(0)
    })

    test('covers the whole screen, so no other module can be used', async ({ page }) => {
      await guestButton(occupiedMixed(page), 'Anna').click()

      const dialog = guestDialog(page, 'Anna Testesen')
      await expect(dialog).toHaveCSS('position', 'fixed')
      expect(await dialog.boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 2560 })
      // Nothing may overflow, so the whole profile is visible without scrolling.
      expect(await dialog.evaluate((node) => node.scrollHeight <= node.clientHeight)).toBe(true)
    })

    test('shows the headline and the visits per month as a heatmap', async ({ page }) => {
      await guestButton(occupiedMixed(page), 'Anna').click()

      const dialog = guestDialog(page, 'Anna Testesen')
      await expect(dialog.getByText('125', { exact: true })).toBeVisible()
      await expect(dialog.getByText('hyttebesøk de siste 8 årene')).toBeVisible()

      const heatmap = dialog.getByRole('table', { name: 'Besøk fordelt på måneder' })
      await expect(heatmap.getByRole('rowheader')).toHaveText([
        '2019',
        '2020',
        '2021',
        '2022',
        '2023',
        '2024',
        '2025',
        '2026',
      ])
      await expect(heatmap.getByRole('columnheader')).toHaveCount(12)
      await expect(heatmap.getByRole('cell', { name: 'Jan 2019: ingen data' })).toBeVisible()
      await expect(heatmap.getByRole('cell', { name: 'Okt 2026: 1 besøk' })).toBeVisible()
      await expect(heatmap.getByRole('cell', { name: 'Nov 2026: planlagt besøk' })).toBeVisible()
      await expect(heatmap.getByRole('cell', { name: 'Des 2026: ikke kommet ennå' })).toBeVisible()
    })

    test('shows the stat tiles, and the rank among all before the name for family', async ({ page }) => {
      await guestButton(occupiedMixed(page), 'Anna').click()

      const dialog = guestDialog(page, 'Anna Testesen')
      await expect(tile(dialog, 'Besøk per år')).toContainText('15,6')
      await expect(tile(dialog, 'Flest på én måned')).toBeVisible()
      await expect(tile(dialog, 'År med besøk')).toContainText('7 av 8')
      await expect(tile(dialog, 'Netter på hytta')).toBeVisible()
      await expect(tile(dialog, 'Dager på hytta')).toBeVisible()
      await expect(dialog.getByRole('heading', { level: 2, name: '#1 Anna Testesen' })).toBeVisible()
      await expect(dialog.getByText('Første registrerte besøk sep. 2020')).toBeVisible()
    })

    test('shows the rank among guests for a guest, from a guest of the next visit', async ({ page }) => {
      await guestButton(notOccupiedNext(page), 'Dora', 'Gjester neste besøk').click()

      const dialog = guestDialog(page, 'Dora Eksempel')
      await expect(dialog.getByRole('heading', { level: 2, name: '#9 Dora Eksempel' })).toBeVisible()
      await expect(tile(dialog, 'År med besøk')).toContainText('av 8')
    })

    test('rotates the fun facts', async ({ page }) => {
      await guestButton(occupiedMixed(page), 'Anna').click()

      const dialog = guestDialog(page, 'Anna Testesen')
      for (const fact of [
        'Dette er besøk nr. 125 for Anna!',
        'Neste besøk for Anna er om 41 dager',
        'Anna har vært på hytta ca. 12 % av livet sitt',
      ]) {
        await expect(dialog.getByText(fact)).toBeVisible()
      }
    })

    test('shows an empty profile without tiles or facts for a guest without visits', async ({ page }) => {
      await guestButton(guestWithoutAvatar(page), 'Eva').click()

      const dialog = guestDialog(page, 'Eva Eksempel')
      await expect(dialog.locator('.cabin-profile-total-number')).toHaveText('0')
      await expect(dialog.getByRole('list')).toHaveCount(0)
      await expect(dialog.getByRole('table', { name: 'Besøk fordelt på måneder' })).toBeVisible()
    })

    test('closes with Escape', async ({ page }) => {
      await guestButton(occupiedMixed(page), 'Bjørn').click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })

    test('closes by itself after the inactivity timeout', async ({ page }) => {
      await guestButton(guestWithoutAvatar(page), 'Eva').click()
      await expect(guestDialog(page, 'Eva Eksempel')).toBeVisible()
      await expect(guestDialog(page, 'Eva Eksempel')).toHaveCount(0, { timeout: 5000 })
    })

    test('stays open while the live stats are refreshed', async ({ page }) => {
      await guestButton(flaky(page), 'Anna').click()
      const dialog = guestDialog(page, 'Anna Testesen')
      await expect(dialog).toBeVisible()
      // The flaky instance polls every second; the view must not be rebuilt or closed by it.
      await page.waitForTimeout(2500)
      await expect(dialog).toBeVisible()
    })

    test('shows an error for an unknown guest and with a retry button when the backend is down', async ({
      page,
      request,
    }) => {
      await expect(flaky(page)).toBeVisible()
      await request.post(`${mockBackend}/flaky/control/down`)
      await guestButton(flaky(page), 'Bjørn').click()

      const dialog = guestDialog(page, 'Bjørn Testesen')
      await expect(dialog.getByRole('alert')).toHaveText('Kunne ikke hente statistikk')

      // The mock backend has no profile for Bjørn either, so this stays an error after the backend is back.
      await request.post(`${mockBackend}/flaky/control/up`)
      await dialog.getByRole('button', { name: 'Prøv igjen' }).click()
      await expect(dialog.getByRole('alert')).toHaveText('Kunne ikke hente statistikk')
    })

    test('loads the profile again after a failure', async ({ page, request }) => {
      await expect(flaky(page)).toBeVisible()
      await request.post(`${mockBackend}/flaky/control/down`)
      await guestButton(flaky(page), 'Anna').click()

      const dialog = guestDialog(page, 'Anna Testesen')
      await expect(dialog.getByRole('alert')).toBeVisible()

      await request.post(`${mockBackend}/flaky/control/up`)
      await dialog.getByRole('button', { name: 'Prøv igjen' }).click()
      await expect(dialog.getByText('hyttebesøk de siste 8 årene')).toBeVisible()
    })
  })
})

test.describe('MMM-CabinStats ski rides', () => {
  /** The ski rides instance in `mm/config.js`, `display: 'ski-rides'`. */
  function skiRides(page: Page): Locator {
    return page.getByRole('region', { name: 'Skikjøring' })
  }

  test.describe('in the winter season', () => {
    test.beforeEach(async ({ page }) => {
      // The module decides from the clock of the browser. Only the date is fixed, the timers keep running.
      await page.clock.setFixedTime(new Date('2026-12-15T18:34:00'))
      await page.goto('/')
    })

    test('shows the latest ski day and the season as two separate lists', async ({ page }) => {
      const view = skiRides(page)
      await expect(view.getByRole('heading', { level: 2, name: 'Skikjøring' })).toBeVisible()
      await expect(view.getByRole('heading', { level: 3 })).toHaveText([
        'Siste skidag søndag 6. des.',
        'Sesongen 2026/2027',
      ])
    })

    test('shows avatar, name, position and drop of the skiers of the latest day, and nothing else', async ({
      page,
    }) => {
      const day = skiRides(page).getByRole('region', { name: 'Siste skidag søndag 6. des.' }).getByRole('listitem')
      await expect(day).toHaveCount(2)

      await expect(day.nth(0)).toContainText('Anna')
      await expect(day.nth(0).getByLabel('Plass 1')).toHaveText('#1')
      await expect(day.nth(0)).toContainText('1\u00a0543')
      await expect(day.nth(0)).not.toContainText('dag')
      await expect(day.nth(1)).toContainText('Bjørn')
      await expect(day.nth(1)).toContainText('1\u00a0523')
    })

    test('shows the drop, position, ski days and change of the season for every skier', async ({ page }) => {
      const season = skiRides(page).getByRole('region', { name: 'Sesongen 2026/2027' }).getByRole('listitem')
      await expect(season).toHaveCount(4)

      await expect(season.nth(0)).toContainText('Anna')
      await expect(season.nth(0).getByLabel('Plass 1')).toHaveText('#1')
      await expect(season.nth(0)).toContainText('5\u00a0225')
      await expect(season.nth(0)).toContainText('2 skidager')
      await expect(season.nth(0).getByLabel('25 færre skidager enn forrige sesong')).toBeVisible()
      // Position and drop height have their change too: one position up, 9\u00a0000 m less than the season before.
      await expect(season.nth(0).getByLabel('Opp fra plass 2 forrige sesong')).toHaveText(/▲\s*1/)
      await expect(season.nth(0).getByLabel('9\u00a0000 meter mindre fall enn forrige sesong')).toBeVisible()

      // Carl did not ski on the latest day, so he is only in this list.
      await expect(season.nth(2)).toContainText('Carl')
      await expect(season.nth(2)).toContainText('1 skidag')
    })

    test('says how long ago the stats were fetched, below the lists', async ({ page }) => {
      // The browser clock is fixed and the helper uses the real one, so only the form of the text is certain.
      await expect(skiRides(page).locator('.cabin-ski-updated')).toHaveText(
        /^\s*(akkurat nå|for \d+ (minutt|minutter|time|timer|dag|dager) siden)\s*$/
      )
    })

    test('browses to the previous season and back with the buttons in the corner of the season card', async ({
      page,
    }) => {
      await expect(skiRides(page)).toBeVisible()
      // The instances of the test page overlap at this size: hide the others so the tap reaches the button, as on a
      // real mirror where the modules do not cover each other.
      await page.locator('.module').evaluateAll((modules) => {
        for (const module of modules) {
          if (!module.querySelector('.cabin-ski')) (module as HTMLElement).style.display = 'none'
        }
      })
      const view = skiRides(page)
      const previous = view.getByRole('button', { name: 'Forrige sesong' })
      const next = view.getByRole('button', { name: 'Neste sesong' })

      // The current season has a previous one (the backend compares with it), and no next.
      await expect(previous).toBeEnabled()
      await expect(next).toBeHidden()

      await previous.click()
      const season = view.getByRole('region', { name: 'Sesongen 2025/2026' }).getByRole('listitem')
      await expect(season).toHaveCount(4)
      await expect(season.nth(0)).toContainText('Anna')
      await expect(season.nth(0)).toContainText('22 skidager')
      // The season before has no previous season of its own, so only the way back is left.
      await expect(previous).toBeHidden()
      await expect(next).toBeEnabled()
      // The latest ski day does not follow the browsing.
      await expect(view.getByRole('region', { name: 'Siste skidag søndag 6. des.' })).toBeVisible()

      await next.click()
      await expect(view.getByRole('region', { name: 'Sesongen 2026/2027' })).toBeVisible()
      await expect(previous).toBeEnabled()
      await expect(next).toBeHidden()
    })

    test('loads the avatar photos from the backend', async ({ page }) => {
      const images = skiRides(page).locator('img.cabin-avatar-image')
      await expect(images).toHaveCount(6)
      await expect(images.first()).toHaveAttribute('src', /^data:image\/png;base64,/)
    })

    test.describe('ski view of a guest', () => {
      // The mirror is a portrait 1440x2560 screen, and the view is drawn for it.
      test.use({ viewport: { width: 1440, height: 2560 } })

      test('opens from an avatar, browses the seasons and closes', async ({ page }) => {
        await skiRides(page)
          .getByRole('region', { name: 'Sesongen 2026/2027' })
          .getByRole('button', { name: 'Vis statistikk for Anna' })
          .click()

        const dialog = page.getByRole('dialog', { name: 'Skistatistikk for Anna Testesen' })
        await expect(dialog.getByRole('heading', { level: 2, name: '#1 Anna Testesen' })).toBeVisible()
        await expect(dialog.locator('.cabin-skiview-total-number')).toHaveText('5\u00a0225')
        await expect(dialog.getByRole('list', { name: 'Høydemeter per skidag' }).getByRole('listitem')).toHaveCount(2)
        // Nothing may overflow, so the whole view is visible without scrolling.
        expect(await dialog.evaluate((node) => node.scrollHeight <= node.clientHeight)).toBe(true)

        await dialog.getByRole('button', { name: 'Forrige sesong' }).click()
        await expect(dialog.getByText('2025/2026')).toBeVisible()
        await expect(dialog.locator('.cabin-skiview-total-number')).toHaveText('45\u00a0225')
        await expect(dialog.getByRole('button', { name: 'Neste sesong' })).toBeEnabled()

        await dialog.getByRole('button', { name: 'Lukk' }).click()
        await expect(dialog).toHaveCount(0)
      })
    })

    test.describe('ski view chart', () => {
      test.use({ viewport: { width: 1440, height: 2560 }, hasTouch: true })

      test('starts at the latest ski day and can be dragged back to earlier ones', async ({ page }) => {
        await skiRides(page)
          .getByRole('region', { name: 'Sesongen 2026/2027' })
          .getByRole('button', { name: 'Vis statistikk for Anna' })
          .click()
        const chart = page.getByRole('dialog').locator('.cabin-skiview-scroll')
        await expect(chart).toBeVisible()
        // The fixture has too few days to scroll, so widen the chart as a long season does.
        await chart.locator('svg').evaluate((svg) => (svg.style.width = '200%'))
        await chart.evaluate((node) => (node.scrollLeft = node.scrollWidth))
        const end = await chart.evaluate((node) => node.scrollLeft)

        const box = (await chart.boundingBox())!
        await page.mouse.move(box.x + 200, box.y + box.height / 2)
        await page.mouse.down()
        await page.mouse.move(box.x + 600, box.y + box.height / 2, { steps: 5 })
        await page.mouse.up()
        expect(await chart.evaluate((node) => node.scrollLeft)).toBeLessThan(end - 300)
      })
    })

    test('does not change the other instances', async ({ page }) => {
      // The four stats instances with a backend render a region; the config error instance renders none.
      await expect(regions(page)).toHaveCount(4)
    })
  })

  test('shows nothing in the summer season', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-08-15T12:00:00'))
    await page.goto('/')
    // The other instances have rendered when the first of them is visible.
    await expect(regions(page).first()).toBeVisible()
    await expect(skiRides(page)).toHaveCount(0)
  })
})

test.describe('MMM-CabinStats SkiStar webcams', () => {
  const names = ['Toppstasjon Totten 2', 'Baseområdet', 'Lodge Express (F)', 'SkiStar Lodge', 'Tindenheisen (I)']

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('region', { name: 'SkiStar-webkameraer' })).toBeVisible()
    // The instances of the test page overlap at this size: hide the others so the taps reach the card.
    await page.locator('.module').evaluateAll((modules) => {
      for (const module of modules) {
        if (!module.querySelector('.cabin-skistar-webcams')) (module as HTMLElement).style.display = 'none'
      }
    })
  })

  test('rotates the card and opens the view with the shown webcam featured', async ({ page }) => {
    const card = page.getByRole('region', { name: 'SkiStar-webkameraer' })
    const name = card.locator('[data-cabin-skistar-webcam-name]')
    await expect(name).toHaveText(names[0])
    await expect(card.locator('.cabin-skistar-webcam-slide-active')).toHaveAttribute('src', /WebcamImage\/129\/330$/)
    await expect(name).toHaveText(names[1])

    await card.getByRole('button', { name: 'Vis alle 5' }).click()
    const view = page.getByRole('dialog', { name: 'SkiStar-webkameraer' })
    await expect(view.getByText(/Hemsedal · Hentet kl\. \d\d:\d\d/)).toBeVisible()
    await expect(view.getByRole('listitem')).toHaveCount(5)
    for (const image of await view.getByRole('listitem').locator('img').all()) {
      await expect(image).toHaveAttribute('src', /\/1024$/)
    }

    // Paused: the card still shows the featured webcam after more than one interval.
    const featured = await view.getByRole('listitem').first().innerText()
    await page.waitForTimeout(2500)
    await expect(name).toHaveText(featured.trim())

    await view.getByRole('button', { name: 'Forstørr SkiStar Lodge' }).click()
    const enlarged = view.getByRole('img', { name: 'SkiStar Lodge' })
    await expect(enlarged).toBeVisible()
    await view.getByRole('button', { name: 'Lukk' }).last().click()
    await expect(enlarged).toBeHidden()

    await view.getByRole('button', { name: 'Lukk' }).first().click()
    await expect(view).toHaveCount(0)
    await expect(name).not.toHaveText(featured.trim())
  })
})
