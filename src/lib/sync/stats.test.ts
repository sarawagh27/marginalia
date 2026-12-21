import { describe, expect, it } from 'vitest'
import {
  bookProgressPct,
  dailyActivitySeries,
  dateKey,
  freezableYesterdayKey,
  markChapterFinished,
  minutesThisWeek,
  streak,
  totalMinutesRead,
} from './stats'

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return dateKey(d)
}

describe('stats & streaks', () => {
  it('counts consecutive days ending today or yesterday', () => {
    const log = {
      [daysAgo(0)]: 600,
      [daysAgo(1)]: 600,
      [daysAgo(2)]: 600,
      [daysAgo(3)]: 120,
    }
    expect(streak(log, 10)).toBe(3)
    expect(streak({ [daysAgo(1)]: 600, [daysAgo(2)]: 600 }, 10)).toBe(2)
  })

  it('supports one weekly streak freeze for yesterday', () => {
    const log = { [daysAgo(2)]: 600, [daysAgo(3)]: 600 }
    expect(streak(log, 10)).toBe(0)

    const yKey = freezableYesterdayKey(log, 10, [])
    expect(yKey).toBe(daysAgo(1))
    expect(streak(log, 10, [yKey!])).toBe(3)

    // Cannot freeze a second time in the same week
    expect(freezableYesterdayKey(log, 10, [yKey!])).toBeNull()
  })

  it('sums active minutes over the last 7 days and all-time', () => {
    const log = {
      [daysAgo(0)]: 300,
      [daysAgo(6)]: 300,
      [daysAgo(8)]: 900,
    }
    expect(minutesThisWeek(log)).toBe(10)
    expect(totalMinutesRead(log)).toBe(25)
  })

  it('builds a 14-day activity series with goal flags', () => {
    const now = new Date(2026, 5, 15)
    const series = dailyActivitySeries(
      {
        [dateKey(new Date(2026, 5, 15))]: 900,
        [dateKey(new Date(2026, 5, 14))]: 300,
      },
      10,
      14,
      now,
    )
    expect(series).toHaveLength(14)
    expect(series[13].minutes).toBe(15)
    expect(series[13].metGoal).toBe(true)
    expect(series[12].minutes).toBe(5)
    expect(series[12].metGoal).toBe(false)
  })

  it('tracks completed chapters without duplicates and computes progress %', () => {
    let completed = markChapterFinished([], 'pride-and-prejudice', 0)
    completed = markChapterFinished(completed, 'pride-and-prejudice', 0)
    completed = markChapterFinished(completed, 'pride-and-prejudice', 1)
    expect(completed).toHaveLength(2)
    expect(bookProgressPct('pride-and-prejudice', 10, completed)).toBe(20)
  })
})
