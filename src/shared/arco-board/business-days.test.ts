import { describe, expect, it } from 'vitest'
import {
  addBusinessDays,
  brazilNationalHolidays,
  followUpDueDate,
  isFollowUpDue,
  parseDateKey
} from './business-days'

const noon = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day, 12).getTime()
}

describe('business days for the chase', () => {
  it('knows the national holidays, Easter-based ones included', () => {
    const holidays = [...brazilNationalHolidays(2026)].sort()
    expect(holidays).toEqual([
      '2026-01-01',
      '2026-02-16',
      '2026-02-17',
      '2026-04-03',
      '2026-04-21',
      '2026-05-01',
      '2026-06-04',
      '2026-09-07',
      '2026-10-12',
      '2026-11-02',
      '2026-11-15',
      '2026-11-20',
      '2026-12-25'
    ])
    expect(brazilNationalHolidays(2027).has('2027-03-26')).toBe(true)
  })

  it('counts three business days past weekends and holidays', () => {
    // Wed 23/12: Thu 24 counts, Fri 25 is Christmas, the weekend is skipped.
    expect(addBusinessDays('2026-12-23', 3)).toBe('2026-12-29')
    // Fri 13/02: Carnival Monday and Tuesday are skipped.
    expect(addBusinessDays('2026-02-13', 3)).toBe('2026-02-20')
    // A wait that starts on a Saturday counts from Monday.
    expect(addBusinessDays('2026-12-05', 3)).toBe('2026-12-09')
  })

  it('chases on the third business day, or on the date someone gave', () => {
    const friday = noon('2026-12-04')
    expect(followUpDueDate(friday, undefined)).toBe('2026-12-09')
    expect(isFollowUpDue(friday, undefined, '2026-12-08')).toBe(false)
    expect(isFollowUpDue(friday, undefined, '2026-12-09')).toBe(true)
    expect(isFollowUpDue(friday, '2026-12-15', '2026-12-14')).toBe(false)
    expect(isFollowUpDue(friday, '2026-12-15', '2026-12-15')).toBe(true)
    expect(parseDateKey('2026-02-30')).toBeNull()
  })
})
