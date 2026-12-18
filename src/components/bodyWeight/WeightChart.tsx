import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AppSettings, BodyWeight, ChartPeriod } from '../../types'
import { chartData } from '../../services/bodyWeightService'
import { formatShortDate, timeToDate } from '../../utils/dates'
import { Button } from '../common/Controls'
import ui from '../common/ui.module.css'
import styles from './weight.module.css'

const labels: Record<ChartPeriod, string> = { week: '1週間', month: '1ヶ月', quarter: '3ヶ月', all: '全期間' }

export function WeightChart({ records, settings, now, update }: {
  records: BodyWeight[]; settings: AppSettings; now: string;
  update: (change: Partial<Pick<AppSettings, 'showGoalLine' | 'weightChartPeriod'>>) => void
}) {
  const goal = settings.showGoalLine ? settings.goalWeight : null
  const { points, timeDomain, weightDomain } = chartData(records, settings.weightChartPeriod, now, goal)
  // Recharts defaults an empty X axis to a categorical domain. Explicit ticks keep a
  // goal-only chart on the same date and weight scales used for the measured points.
  const day = 86_400_000
  const step = Math.max(1, Math.round((timeDomain[1] - timeDomain[0]) / (4 * day))) * day
  const ticks = Array.from({ length: 5 }, (_, index) => timeDomain[0] + index * step).filter(tick => tick <= timeDomain[1])
  return <section className={ui.panel + ' ' + styles.chart}>
    <div className={styles.chartHeader}><h2>体重の推移</h2>
      {settings.goalWeight !== null && <label className={ui.toggle}><input type="checkbox" checked={settings.showGoalLine}
        onChange={event => update({ showGoalLine: event.target.checked })} />目標ライン</label>}
    </div>
    <div className={styles.periods} role="group" aria-label="表示期間">
      {(Object.entries(labels) as [ChartPeriod, string][]).map(([period, label]) =>
        <Button key={period} aria-pressed={settings.weightChartPeriod === period} onClick={() => update({ weightChartPeriod: period })}>{label}</Button>,
      )}
    </div>
    {!points.length && <p className={ui.muted}>この期間に測定記録はありません。</p>}
    {(points.length > 0 || goal !== null) && <div className={styles.chartArea} aria-label="日付ごとの体重（kg）">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={points} margin={{ top: 8, right: 16, bottom: 4, left: 2 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis type="number" dataKey="time" domain={timeDomain} allowDataOverflow ticks={ticks}
            tickFormatter={time => formatShortDate(timeToDate(Number(time)))} tick={{ fill: 'var(--muted)', fontSize: 11 }}
            stroke="var(--line)" tickLine={false} />
          <YAxis type="number" domain={weightDomain} allowDataOverflow width={42}
            tickFormatter={value => Number(value).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}
            tick={{ fill: 'var(--muted)', fontSize: 11 }} stroke="var(--line)" tickLine={false} />
          <Tooltip labelFormatter={time => formatShortDate(timeToDate(Number(time)))}
            formatter={value => [Number(value).toFixed(1) + ' kg', '体重']}
            contentStyle={{ background: 'var(--surface)', color: 'var(--ink)', borderColor: 'var(--line)' }} />
          {goal !== null && <ReferenceLine y={goal} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" />}
          <Line dataKey="weight" stroke="var(--accent)" strokeWidth={2.5} isAnimationActive={false}
            dot={{ r: 3.5, stroke: 'var(--surface)', fill: 'var(--accent)', strokeWidth: 1.5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>}
  </section>
}
