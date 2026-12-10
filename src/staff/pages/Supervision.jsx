import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { useWard } from '../useWard'
import { useNow } from '../useNow'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import PriorityBadge from '../components/PriorityBadge'
import { deadlineLabel, ago } from '../news2'
import { ROLE_LABEL } from '../nav'

const STALE_HOURS = 12
// Turnos de trabajo: ajustar a los del hospital
const SHIFTS = [
  { key: 'm', label: 'Mañana (07:00 a 13:00)', test: (h) => h >= 7 && h < 13 },
  { key: 't', label: 'Tarde (13:00 a 19:00)', test: (h) => h >= 13 && h < 19 },
  { key: 'n', label: 'Noche (19:00 a 07:00)', test: (h) => h >= 19 || h < 7 },
]
const hourLaPaz = (iso) =>
  Number(new Date(iso).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/La_Paz' })) % 24

const card = 'rounded-2xl bg-white p-5'
const th = 'py-2 pr-4 text-left font-bold text-apagado'

function Kpi({ value, label, alert }) {
  return (
    <div className={`${card} ${alert && value > 0 ? 'border-2 border-prio-alta' : ''}`}>
      <p className={`font-display text-4xl font-extrabold ${alert && value > 0 ? 'text-emergencia' : ''}`}>{value}</p>
      <p className="mt-1 text-sm text-apagado">{label}</p>
    </div>
  )
}

export default function Supervision() {
  const { profile } = useAuth()
  const ward = useWard()
  const now = useNow()
  const [d, setD] = useState({ loading: true, error: '', alerts: [], events: [], vitals: [], people: {} })

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 24 * 3_600_000).toISOString()
    const [a, e, v, p] = await Promise.all([
      supabase.from('alerts')
        .select('id, alert_number, priority, status, patient_code_snapshot, rule_applied, generated_at, escalation_level, ack_deadline, patients(full_name)')
        .or(`status.neq.cerrada,generated_at.gte.${since}`).limit(300),
      supabase.from('alert_events').select('event_type, actor_id, created_at').gte('created_at', since).limit(1000),
      supabase.from('vital_signs').select('recorded_by').gte('recorded_at', since).limit(1000),
      supabase.from('profiles').select('id, full_name, role'),
    ])
    if (a.error || e.error || v.error || p.error) {
      setD((x) => ({ ...x, loading: false, error: 'No se pudo cargar la supervisión.' }))
      return
    }
    setD({ loading: false, error: '', alerts: a.data, events: e.data, vitals: v.data, people: Object.fromEntries(p.data.map((x) => [x.id, x])) })
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['alerts', 'alert_events', 'vital_signs'], load)

  const view = useMemo(() => {
    const open = d.alerts.filter((a) => a.status !== 'cerrada')
    const unacked = open.filter((a) => a.status === 'notificada' || a.status === 'generada')
      .sort((x, y) => new Date(x.ack_deadline ?? x.generated_at) - new Date(y.ack_deadline ?? y.generated_at))
    const recent = d.alerts.filter((a) => new Date(a.generated_at).getTime() >= now - 24 * 3_600_000)
    const stale = ward.rows.filter((r) => !r.last || (now - new Date(r.last.measured_at).getTime()) / 3_600_000 > STALE_HOURS)

    const shifts = SHIFTS.map((s) => {
      const list = recent.filter((a) => s.test(hourLaPaz(a.generated_at)))
      const n = (p) => list.filter((a) => a.priority === p).length
      return { ...s, total: list.length, alta: n('alta'), media: n('media'), bajaMedia: n('baja_media') }
    })

    const docs = new Map()
    for (const r of ward.rows) {
      const name = r.profiles?.full_name ?? 'Sin responsable'
      const e = docs.get(name) ?? { name, patients: 0, alerts: 0 }
      e.patients += 1; e.alerts += r.openAlerts.length
      docs.set(name, e)
    }

    const act = new Map()
    const bump = (id, k) => {
      if (!id) return
      const e = act.get(id) ?? { id, vitals: 0, acks: 0, actions: 0, closes: 0 }
      e[k] += 1; act.set(id, e)
    }
    for (const v of d.vitals) bump(v.recorded_by, 'vitals')
    for (const ev of d.events) {
      if (ev.event_type === 'acusada') bump(ev.actor_id, 'acks')
      if (ev.event_type === 'accion_registrada' || ev.event_type === 'en_atencion') bump(ev.actor_id, 'actions')
      if (ev.event_type === 'cerrada') bump(ev.actor_id, 'closes')
    }

    return {
      unacked, stale, shifts,
      inCare: open.filter((a) => a.status === 'en_atencion').length,
      escalated: open.filter((a) => a.escalation_level > 0).length,
      doctors: [...docs.values()].sort((x, y) => y.alerts - x.alerts),
      activity: [...act.values()].sort((x, y) => (y.vitals + y.acks + y.actions + y.closes) - (x.vitals + x.acks + x.actions + x.closes)),
    }
  }, [d, ward.rows, now])

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        Supervisión{profile.services?.name ? ` de ${profile.services.name}` : ''}
      </h1>
      <p className="mt-1 text-apagado">Resumen de las últimas 24 horas. Se actualiza solo.</p>
      {d.error && <p role="alert" className="mt-4 font-bold text-emergencia">{d.error}</p>}
      {(d.loading || ward.loading) && <p className="mt-6 text-apagado">Cargando…</p>}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi value={view.unacked.length} label="Alertas sin acuse" alert />
        <Kpi value={view.escalated} label="Alertas escaladas abiertas" alert />
        <Kpi value={view.inCare} label="Alertas en atención" />
        <Kpi value={view.stale.length} label={`Controles atrasados (más de ${STALE_HOURS} h)`} alert />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={card} aria-labelledby="sa">
          <h2 id="sa" className="font-display text-xl font-extrabold">Requieren acción ahora</h2>
          {view.unacked.length === 0 ? <p className="mt-3 text-apagado">No hay alertas pendientes de acuse.</p> : (
            <ul className="mt-3 divide-y divide-tinta/10">
              {view.unacked.map((a) => {
                const dl = deadlineLabel(a.ack_deadline, now)
                return (
                  <li key={a.id} className="py-3">
                    <Link to={`/app/alertas?alerta=${a.id}`} className="block hover:text-altiplano">
                      <span className="flex flex-wrap items-center gap-2">
                        <PriorityBadge priority={a.priority} />
                        <span className="font-bold">{a.patients?.full_name ?? a.patient_code_snapshot}</span>
                        {a.escalation_level > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-emergencia">Escalada al nivel {a.escalation_level}</span>}
                      </span>
                      <span className="mt-1 block text-sm text-apagado">
                        Alerta n.º {a.alert_number}, generada {ago(a.generated_at, now)}
                        {dl && <span className={dl.late ? 'font-bold text-emergencia' : ''}>, {dl.text}</span>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className={card} aria-labelledby="sc">
          <h2 id="sc" className="font-display text-xl font-extrabold">Registros incompletos o atrasados</h2>
          {view.stale.length === 0 ? <p className="mt-3 text-apagado">Todos los pacientes tienen controles al día.</p> : (
            <ul className="mt-3 divide-y divide-tinta/10">
              {view.stale.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span>
                    <span className="font-bold">{r.bed ?? 'Sin cama'}: {r.patients.full_name}</span>
                    <span className="block text-sm text-prio-media">{r.last ? `Último control ${ago(r.last.measured_at, now)}` : 'Sin controles registrados'}</span>
                  </span>
                  <Link to={`/app/signos?paciente=${r.patient_id}`} className="rounded-lg border border-altiplano px-3 py-1.5 text-sm font-bold text-altiplano hover:bg-altiplano hover:text-white">Registrar signos</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={card} aria-labelledby="st">
          <h2 id="st" className="font-display text-xl font-extrabold">Alertas por turno (24 h)</h2>
          <table className="mt-3 w-full text-sm">
            <thead><tr><th className={th}>Turno</th><th className={th}>Alta</th><th className={th}>Media</th><th className={th}>Baja-media</th><th className={th}>Total</th></tr></thead>
            <tbody className="divide-y divide-tinta/10">
              {view.shifts.map((s) => (
                <tr key={s.key}><td className="py-2 pr-4">{s.label}</td><td>{s.alta}</td><td>{s.media}</td><td>{s.bajaMedia}</td><td className="font-bold">{s.total}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className={card} aria-labelledby="sd">
          <h2 id="sd" className="font-display text-xl font-extrabold">Distribución de responsables</h2>
          <table className="mt-3 w-full text-sm">
            <thead><tr><th className={th}>Médico responsable</th><th className={th}>Pacientes</th><th className={th}>Alertas abiertas</th></tr></thead>
            <tbody className="divide-y divide-tinta/10">
              {view.doctors.map((x) => (
                <tr key={x.name}><td className="py-2 pr-4">{x.name}</td><td>{x.patients}</td><td className={x.alerts ? 'font-bold text-emergencia' : ''}>{x.alerts}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className={`${card} mt-6`} aria-labelledby="sp">
        <h2 id="sp" className="font-display text-xl font-extrabold">Actividad del personal (24 h)</h2>
        {view.activity.length === 0 ? <p className="mt-3 text-apagado">Sin actividad registrada.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead><tr><th className={th}>Persona</th><th className={th}>Controles registrados</th><th className={th}>Acuses</th><th className={th}>Atención y acciones</th><th className={th}>Cierres</th></tr></thead>
              <tbody className="divide-y divide-tinta/10">
                {view.activity.map((x) => (
                  <tr key={x.id}>
                    <td className="py-2 pr-4">{d.people[x.id]?.full_name ?? 'Usuario'} <span className="text-apagado">{ROLE_LABEL[d.people[x.id]?.role]}</span></td>
                    <td>{x.vitals}</td><td>{x.acks}</td><td>{x.actions}</td><td>{x.closes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}