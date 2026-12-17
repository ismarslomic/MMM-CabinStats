import { formatDateRange, formatRelativeDay } from './date'
import { SkiRidesView } from './skiRides'
import { NextVisitView, StayView, ViewModel } from './viewModel'

/** The stay as the template renders it: the raw values plus a formatted date range. */
export type StayDisplay = StayView & { dateRange: string }

/** The next visit as the template renders it: the raw values plus a formatted date range. */
export type NextVisitDisplay = NextVisitView & { dateRange: string }

/** The ski rides section as the template renders it: the raw values plus the latest ski day relative to today. */
export type SkiRidesDisplay = SkiRidesView & { latestDayLabel: string | null }

/** {@link ViewModel} plus the formatted values the template cannot compute itself. */
export type TemplateData = Omit<ViewModel, 'stay' | 'nextVisit' | 'skiRides'> & {
  stay: StayDisplay | null
  nextVisit: NextVisitDisplay | null
  skiRides: SkiRidesDisplay | null
}

/** Adds the formatted date range to the stay. `null` stays `null`. */
function withStayDateRange(stay: StayView | null): StayDisplay | null {
  if (!stay) return null
  return { ...stay, dateRange: formatDateRange(stay.startDate, stay.endDate) }
}

/** Adds the formatted date range to the next visit. `null` stays `null`. */
function withNextVisitDateRange(nextVisit: NextVisitView | null): NextVisitDisplay | null {
  if (!nextVisit) return null
  return { ...nextVisit, dateRange: formatDateRange(nextVisit.startDate, nextVisit.endDate) }
}

/** Adds the latest ski day relative to today: `i dag`, `i går` or `søndag 6. des.`. `null` stays `null`. */
function withLatestDayLabel(skiRides: SkiRidesView | null, today: Date): SkiRidesDisplay | null {
  if (!skiRides) return null
  return { ...skiRides, latestDayLabel: skiRides.latestDay ? formatRelativeDay(skiRides.latestDay, today) : null }
}

/**
 * Adds the formatted dates to the view model. Everything else is passed through unchanged. `today` is the current
 * time, passed in so the dates relative to today can be tested.
 */
export function toTemplateData(viewModel: ViewModel, today: Date = new Date()): TemplateData {
  return {
    ...viewModel,
    stay: withStayDateRange(viewModel.stay),
    nextVisit: withNextVisitDateRange(viewModel.nextVisit),
    skiRides: withLatestDayLabel(viewModel.skiRides, today),
  }
}
