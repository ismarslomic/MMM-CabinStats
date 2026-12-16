import { describe, expect, test } from 'vitest'
import { toTemplateData } from '../../src/frontend/display'
import { formatDateRange } from '../../src/frontend/date'
import { buildViewModel } from '../../src/frontend/viewModel'
import { defaultConfig } from '../../src/types/Config'
import occupiedMixed from '../fixtures/occupied-mixed.json'
import notOccupiedNoNext from '../fixtures/not-occupied-no-next.json'
import { LiveStats } from '../../src/types/LiveStats'

const config = { ...defaultConfig, apiBaseUrl: 'http://backend.example:8080' }

describe('toTemplateData', () => {
  test('adds date ranges to the stay and the next visit and keeps everything else', () => {
    const viewModel = buildViewModel({
      config,
      liveStats: occupiedMixed as LiveStats,
      guestFactIndex: 0,
      cabinFactIndex: 0,
    })
    const data = toTemplateData(viewModel)
    expect(data.stay).toEqual({
      ...viewModel.stay,
      dateRange: formatDateRange(viewModel.stay!.startDate, viewModel.stay!.endDate),
    })
    expect(data.nextVisit?.dateRange).toBe(
      formatDateRange(viewModel.nextVisit!.startDate, viewModel.nextVisit!.endDate)
    )
    expect(data.guests).toBe(viewModel.guests)
    expect(data.view).toBe('occupied')
  })

  test('keeps stay and next visit null when there are none', () => {
    const viewModel = buildViewModel({
      config,
      liveStats: notOccupiedNoNext as LiveStats,
      guestFactIndex: 0,
      cabinFactIndex: 0,
    })
    const data = toTemplateData(viewModel)
    expect(data.stay).toBeNull()
    expect(data.nextVisit).toBeNull()
  })
})
