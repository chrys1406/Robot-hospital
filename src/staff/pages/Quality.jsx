import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../../lib/supabase'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import PriorityBadge from '../components/PriorityBadge'

const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const minsBetween = (a, b) => (new Date(b) - new Date(a)) / 60_000
const fmt = (m) => (m == null ? 'Sin datos' : m < 1 ? 'menos de 1 min' : m < 60 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`)
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' })
const card = 'rounded-2xl bg-white p-5'

export default function Quality() {
  const [state, setState] = useState({ loading: true, error: '', alerts: [] })

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const { data, error } = await supabase.from('alerts')
      .select('id, priority, status, source, generated_at, acknowledged_at, closed_at, escalation_level')
      .gte('generated_at', since).limit(1000)
    setState(error ? { loading: false, error: 'No se pudieron cargar los datos.', alerts: [] } : { loading: false, error: '', alerts: data })
  }, [])
  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['alerts'], load)

  const m = useMemo(() => {
    const a = state.alerts
    const judged = a.filter((x) => x.acknowledged_at || x.escalation_level > 0)
    const onTime = judged.filter((x) => x.acknowledged_at && x.escalation_level === 0)
    const rows = ['alta', 'media', 'baja_media'].map((p) => {
      const list = a.filter((x) => x.priority === p)
      const j = list.filter((x) => x.acknowledged_at || x.escalation_level > 0)
      return {
        p, n: list.length,
        onTime: j.length ? Math.round((j.filter((x) => x.acknowledged_at && x.escalation_level === 0).length / j.length) * 100) : null,
        ack: median(list.filter((x) => x.acknowledged_at).map((x) => minsBetween(x.generated_at, x.acknowledged_at))),
        close: median(list.filter((x) => x.closed_at).map((x) => minsBetween(x.generated_at, x.closed_at))),
      }
    })
    const days = Array.from({ length: 14 }, (_, i) => {
      const key = dayKey(Date.now() - (13 - i) * 86_400_000)
      return { key, label: key.slice(8) + '/' + key.slice(5, 7), total: a.filter((x) => dayKey(x.generated_at) === key).length }
    })
    return {
      total: a.length,
      open: a.filter((x) => x.status !== 'cerrada').length,
      escalated: a.filter((x) => x.escalation_level > 0).length,
      pct: judged.length ? Math.round((onTime.length / judged.length) * 100) : null,
      judged: judged.length, rows, days,
      bySource: { news2: a.filter((x) => x.source === 'news2').length, seg: a.filter((x) => x.source === 'seguimiento_alta').length },
    }
  }, [state.alerts])

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Cumplimiento</h1>
      <p className="mt-1 max-w-prose text-apagado">Alertas de los últimos 30 días y qué tan rápido se atendieron. La revisión es de solo lectura; el detalle de cada alerta está en <Link to="/app/alertas" className="font-bold text-altiplano underline">Alertas</Link>.</p>
      {state.error && <p role="alert" className="mt-4 font-bold text-emergencia">{state.error}</p>}
      {state.loading && <p className="mt-6 text-apagado">Cargando…</p>}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={card}><p className="font-display text-4xl font-extrabold">{m.total}</p><p className="mt-1 text-sm text-apagado">Alertas generadas</p></div>
        <div className={card}><p className="font-display text-4xl font-extrabold">{m.pct == null ? '—' : `${m.pct} %`}</p><p className="mt-1 text-sm text-apagado">Acusadas dentro del plazo ({m.judged} evaluadas)</p></div>
        <div className={card}><p className={`font-display text-4xl font-extrabold ${m.escalated ? 'text-emergencia' : ''}`}>{m.escalated}</p><p className="mt-1 text-sm text-apagado">Escaladas por falta de acuse</p></div>
        <div className={card}><p className="font-display text-4xl font-extrabold">{m.open}</p><p className="mt-1 text-sm text-apagado">Abiertas ahora</p></div>
      </div>

      <section className={`${card} mt-6`} aria-labelledby="tp">
        <h2 id="tp" className="font-display text-xl font-extrabold">Tiempos por prioridad (mediana)</h2>
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-apagado"><tr><th className="py-2 font-bold">Prioridad</th><th className="font-bold">Alertas</th><th className="font-bold">Acusadas a tiempo</th><th className="font-bold">Hasta el acuse</th><th className="font-bold">Hasta el cierre</th></tr></thead>
          <tbody className="divide-y divide-tinta/10">
            {m.rows.map((r) => (
              <tr key={r.p}><td className="py-2"><PriorityBadge priority={r.p} /></td><td>{r.n}</td><td>{r.onTime == null ? 'Sin datos' : `${r.onTime} %`}</td><td>{fmt(r.ack)}</td><td>{fmt(r.close)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-apagado">«A tiempo» significa acusada sin haber llegado a escalarse. Origen: {m.bySource.news2} por signos vitales (NEWS2) y {m.bySource.seg} por seguimiento posterior al alta.</p>
      </section>

      <section className={`${card} mt-6`} aria-labelledby="ad">
        <h2 id="ad" className="font-display text-xl font-extrabold">Alertas por día (14 días)</h2>
        <div role="img" aria-label={`Alertas por día durante los últimos 14 días. Total en el período: ${m.days.reduce((s, d) => s + d.total, 0)}.`}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={m.days} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="#0f2f3a" strokeOpacity={0.08} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4a6572' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4a6572' }} width={28} />
              <Tooltip formatter={(v) => [v, 'Alertas']} />
              <Bar dataKey="total" fill="#0e6ba8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  )
}