/** Intl-based date, number, duration and plural helpers. */
import { formatMessage, formatPlural } from './translate'
import type { LocaleCode } from './registry'
import type { FormattingHelpers } from './types'

export function createFormatters(code: LocaleCode): FormattingHelpers {
  const number = (value: number, options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(code, options).format(value)

  const date = (value: string | null) => {
    if (!value) return formatMessage(code, 'common.notProvided')
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return value
    return new Intl.DateTimeFormat(code, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(parsed)
  }

  const monthYear = (value: string) => {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return ''
    return new Intl.DateTimeFormat(code, { month: 'long', year: 'numeric' }).format(parsed)
  }

  const duration = (minutes: number) => {
    const safe = Math.max(0, Math.round(minutes))
    if (safe < 60) return `${number(safe)}m`
    const hours = Math.floor(safe / 60)
    const remaining = safe % 60
    return remaining ? `${number(hours)}h ${number(remaining)}m` : `${number(hours)}h`
  }

  const elapsed = (seconds: number) => {
    const safe = Math.max(0, Math.floor(seconds))
    const minutes = Math.floor(safe / 60)
    const remaining = safe % 60
    const padded = new Intl.NumberFormat(code, {
      minimumIntegerDigits: 2,
      useGrouping: false,
    }).format(remaining)
    return `${number(minutes)}:${padded}`
  }

  const percent = (value: number) => `${number(value)}%`

  const plural = (base: Parameters<FormattingHelpers['plural']>[0], count: number) =>
    formatPlural(code, base, count, { count: number(count) })

  return { number, date, monthYear, duration, elapsed, percent, plural }
}
