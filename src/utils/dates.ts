const tokyo = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
})
const fullDate = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
})
const shortDate = new Intl.DateTimeFormat('ja-JP', { timeZone: 'UTC', month: 'numeric', day: 'numeric' })

export function today(now = new Date()) {
  const parts = tokyo.formatToParts(now)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const time = dateToTime(value)
  return Number.isFinite(time) && timeToDate(time) === value
}

// UTC is used only to do arithmetic on calendar dates, never to determine the Tokyo day.
export const dateToTime = (date: string) => Date.parse(date + 'T00:00:00Z')
export const timeToDate = (time: number) => new Date(time).toISOString().slice(0, 10)
export const formatDate = (date: string) => fullDate.format(dateToTime(date))
export const formatShortDate = (date: string) => shortDate.format(dateToTime(date))
export function shiftMonths(date: string, amount: number) {
  const time = new Date(dateToTime(date))
  const day = time.getUTCDate()
  time.setUTCDate(1)
  time.setUTCMonth(time.getUTCMonth() + amount + 1, 0)
  time.setUTCDate(Math.min(day, time.getUTCDate()))
  return timeToDate(time.getTime())
}

export function monthDays(month: string) {
  const first = new Date(dateToTime(month + '-01'))
  const offset = first.getUTCDay()
  first.setUTCMonth(first.getUTCMonth() + 1, 0)
  return { offset, count: first.getUTCDate() }
}
