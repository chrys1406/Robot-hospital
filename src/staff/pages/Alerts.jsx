import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import { useNow } from '../useNow'
import PriorityBadge from '../components/PriorityBadge'
import { PRIORITY, STATUS_LABEL, EVENT_LABEL, ago, deadlineLabel, fmtDateTime, rank } from '../news2'

const ACT_ROLES = ['medico', 'enfermeria', 'jefatura_enfermeria']
const CLOSE_ROLES = ['medico', 'jefatura_enfermeria']
const REASONS = [
  'Parámetros estabilizados tras la intervención',
  'Lectura errónea corregida en un nuevo control',
  'Traslado a un nivel de mayor complejidad',
  'Valoración médica sin cambios en el manejo',
]
const friendly = (e) => (e.code === '42501' || e.code === 'P0001' ? e.message : 'No se pudo completar la acción. Inténtalo de nuevo.')

function Dialog({ dialog, busy, onClose, onSubmit }) {
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [action, setAction] = useState('')
  const kind = dialog.kind
  const valid = kind === 'attention' ? true : kind === 'action' ? note.trim() : reason.trim() && action.trim()
  const area = 'mt-1 w-full rounded-xl border-2 border-tinta/25 px-3 py-2 outline-none focus:border-altiplano'
  const titles = { attention: 'Pasar a atención', action: 'Registrar acción', close: 'Cerrar alerta' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/60 p-4" onMouseDown={onClose}>
      <form
        role="dialog" aria-modal="true" aria-labelledby="dlg-title"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); onSubmit({ note: note.trim(), reason: reason.trim(), action: action.trim() }) }}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 id="dlg-title" className="font-display text-xl font-extrabold">{titles[kind]}</h2>
        <p className="text-sm text-apagado">Alerta n.º {dialog.alert.alert_number}, {dialog.alert.patients?.full_name ?? dialog.alert.patient_code_snapshot}</p>

        <div className="mt-4 space-y-4">
          {kind !== 'close' && (
            <div>
              <label htmlFor="note" className="block text-sm font-bold">{kind === 'action' ? 'Qué se hizo' : 'Nota (opcional)'}</label>
              <textarea id="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={area} autoFocus />
            </div>
          )}
          {kind === 'close' && (
            <>
              <div>
                <label htmlFor="reason" className="block text-sm font-bold">Motivo del cierre</label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {REASONS.map((r) => (
                    <button key={r} type="button" onClick={() => setReason(r)}
                      className="rounded-full border border-tinta/20 px-2.5 py-1 text-xs hover:border-altiplano hover:text-altiplano">{r}</button>
                  ))}
                </div>
                <textarea id="reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={area} autoFocus />
              </div>
              <div>
                <label htmlFor="action" className="block text-sm font-bold">Acción realizada</label>
                <textarea id="action" rows={2} value={action} onChange={(e) => setAction(e.target.value)} className={area} />
              </div>
            </>
          )}
        </div>

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-tinta/25 px-4 py-2.5 font-bold hover:bg-hielo">Cancelar</button>
          <button type="submit" disabled={!valid || busy} className="flex-1 rounded-xl bg-altiplano px-4 py-2.5 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
            {busy ? 'Guardando…' : 'Confirmar'}
          </button>
        </div>
      </form>
    </div>
  )
}

function AlertCard({ a, selected, onSelect, now, canAct, canClose, busy, onAck, onDialog }) {
  const dl = a.status === 'notificada' ? deadlineLabel(a.ack_deadline, now) : null
  const name = a.patients?.full_name ?? a.patient_code_snapshot
  const btn = 'rounded-lg px-3 py-1.5 text-sm font-bold'
  return (
    <article className={`rounded-2xl border-2 bg-white p-4 ${selected ? 'ring-4 ring-altiplano/30' : ''} ${PRIORITY[a.priority].bar}`}>
      <button onClick={onSelect} className="block w-full text-left">
        <div className="flex flex-wrap items-center gap-2">
          <PriorityBadge priority={a.priority} />
          <span className="font-bold">Alerta n.º {a.alert_number}</span>
          <span className="rounded-full bg-hielo px-2.5 py-1 text-sm font-bold">{STATUS_LABEL[a.status]}</span>
          {a.escalation_level > 0 && <span className="rounded-full bg-red-50 px-2.5 py-1 text-sm font-bold text-emergencia">Escalada al nivel {a.escalation_level}</span>}
        </div>
        <p className="mt-2 text-lg font-bold">{name} <span className="text-sm font-normal text-apagado">{a.patient_code_snapshot}</span></p>
        <p className="text-sm text-apagado">{a.rule_applied}</p>
        <p className="mt-1 text-sm text-apagado">
          Generada {ago(a.generated_at, now)}
          {dl && <span className={dl.late ? 'font-bold text-emergencia' : ''}>, {dl.text}</span>}
        </p>
      </button>

      {canAct && a.status !== 'cerrada' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {a.status === 'notificada' && <button disabled={busy} onClick={() => onAck(a)} className={`${btn} bg-altiplano text-white hover:bg-altiplano-oscuro disabled:opacity-50`}>Acusar recibo</button>}
          {a.status === 'acusada' && <button onClick={() => onDialog('attention', a)} className={`${btn} bg-altiplano text-white hover:bg-altiplano-oscuro`}>Pasar a atención</button>}
          {(a.status === 'acusada' || a.status === 'en_atencion') && <button onClick={() => onDialog('action', a)} className={`${btn} border border-tinta/25 hover:bg-hielo`}>Registrar acción</button>}
          {a.status === 'en_atencion' && canClose && <button onClick={() => onDialog('close', a)} className={`${btn} bg-tinta text-white hover:bg-tinta/85`}>Cerrar alerta</button>}
        </div>
      )}
    </article>
  )
}

function Detail({ alert, events, onClose }) {
  const s = alert.trigger_values?.signos
  const reglas = alert.trigger_values?.reglas_cumplidas
  return (
    <aside className="h-fit rounded-2xl bg-white p-5 lg:sticky lg:top-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-extrabold">Alerta n.º {alert.alert_number}</h2>
        <button onClick={onClose} className="text-sm font-bold text-altiplano hover:underline">Cerrar detalle</button>
      </div>
      <p className="mt-1 text-apagado">{alert.patients?.full_name ?? alert.patient_code_snapshot}, {alert.rule_applied}</p>

      {s && (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {[['Frecuencia respiratoria', s.fr], ['Saturación', `${s.spo2} %`], ['Presión sistólica', s.pas], ['Pulso', s.pulso], ['Temperatura', `${s.temp} °C`],
            ['Conciencia', s.conciencia], ['Oxígeno suplementario', s.o2_suplementario ? 'Sí' : 'No']].map(([k, v]) => (
            <div key={k} className="contents"><dt className="text-apagado">{k}</dt><dd className="font-bold">{v}</dd></div>
          ))}
        </dl>
      )}
      {reglas?.length > 0 && (
        <ul className="mt-4 list-disc pl-5 text-sm">{reglas.map((r, i) => <li key={i}>{r.label}</li>)}</ul>
      )}

      <h3 className="mt-5 font-display font-bold">Historial de actuaciones</h3>
      <ol className="mt-2 space-y-3 border-l-2 border-tinta/15 pl-4">
        {events.map((e) => (
          <li key={e.id}>
            <p className="text-sm font-bold">{EVENT_LABEL[e.event_type]} <span className="font-normal text-apagado">{fmtDateTime(e.created_at)}</span></p>
            <p className="text-sm text-apagado">{e.profiles?.full_name ?? 'Sistema'}</p>
            {e.note && <p className="text-sm">{e.note}</p>}
            {e.metadata?.accion && <p className="text-sm">Acción: {e.metadata.accion}</p>}
          </li>
        ))}
      </ol>
    </aside>
  )
}

export default function Alerts() {
  const { profile } = useAuth()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('alerta')
  const [filter, setFilter] = useState('abiertas')
  const [state, setState] = useState({ loading: true, error: '', alerts: [] })
  const [events, setEvents] = useState({ id: null, items: [] })
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState(null)

  const canAct = ACT_ROLES.includes(profile.role)
  const canClose = CLOSE_ROLES.includes(profile.role)

  const load = useCallback(async () => {
    let q = supabase.from('alerts')
      .select('id, alert_number, priority, status, patient_id, patient_code_snapshot, rule_applied, trigger_values, generated_at, escalation_level, ack_deadline, patients(full_name)')
      .order('generated_at', { ascending: false }).limit(100)
    if (filter === 'abiertas') q = q.neq('status', 'cerrada')
    const { data, error } = await q
    if (error) { setState({ loading: false, error: 'No se pudieron cargar las alertas.', alerts: [] }); return }
    setState({ loading: false, error: '', alerts: data })
  }, [filter])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['alerts', 'alert_events'], load)

  const loadEvents = useCallback(async () => {
    if (!selectedId) return
    const { data } = await supabase.from('alert_events')
      .select('id, event_type, note, metadata, created_at, profiles(full_name)')
      .eq('alert_id', selectedId).order('created_at')
    setEvents({ id: selectedId, items: data ?? [] })
  }, [selectedId])
  useEffect(() => { loadEvents() }, [loadEvents, state.alerts])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(t)
  }, [toast])

  const sorted = useMemo(() => [...state.alerts].sort((x, y) =>
    (x.status === 'cerrada') - (y.status === 'cerrada')
    || rank(y.priority) - rank(x.priority)
    || new Date(y.generated_at) - new Date(x.generated_at)), [state.alerts])

  const selected = state.alerts.find((a) => a.id === selectedId) ?? null
  const select = (id) => setParams(id ? { alerta: id } : {})

  async function run(fn, args, okText) {
    setBusy(true)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setToast({ kind: 'error', text: friendly(error) }); return false }
    setToast({ kind: 'ok', text: okText })
    await load()
    return true
  }

  const ack = (a) => run('alert_acknowledge', { p_alert: a.id }, 'Acuse registrado.')

  async function submitDialog(v) {
    const a = dialog.alert
    let ok = false
    if (dialog.kind === 'attention') ok = await run('alert_start_attention', { p_alert: a.id, p_note: v.note || null }, 'La alerta pasó a atención.')
    if (dialog.kind === 'action') ok = await run('alert_log_action', { p_alert: a.id, p_note: v.note }, 'Acción registrada.')
    if (dialog.kind === 'close') ok = await run('alert_close', { p_alert: a.id, p_reason: v.reason, p_action: v.action }, 'Alerta cerrada con constancia.')
    if (ok) setDialog(null)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Alertas</h1>
          <p className="mt-1 text-apagado">
            {profile.role === 'calidad' ? 'Vista de revisión: puedes consultar, no actuar.' : 'Acusa, atiende y cierra con motivo y acción. Se actualiza solo.'}
          </p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Filtro">
          {[['abiertas', 'Abiertas'], ['todas', 'Todas']].map(([v, label]) => (
            <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)}
              className={`rounded-lg border-2 px-4 py-2 text-sm font-bold ${filter === v ? 'border-tinta bg-tinta text-white' : 'border-tinta/25 hover:border-altiplano'}`}>{label}</button>
          ))}
        </div>
      </div>

      {state.loading && <p className="mt-8 text-apagado">Cargando alertas…</p>}
      {state.error && <p role="alert" className="mt-8 font-bold text-emergencia">{state.error}</p>}
      {!state.loading && !state.error && sorted.length === 0 && (
        <p className="mt-8 rounded-2xl bg-white p-6 text-apagado">{filter === 'abiertas' ? 'No hay alertas abiertas.' : 'No hay alertas registradas.'}</p>
      )}

      <div className={`mt-6 grid gap-6 ${selectedId ? 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]' : ''}`}>
        <div className="space-y-3">
          {sorted.map((a) => (
            <AlertCard key={a.id} a={a} now={now} selected={a.id === selectedId} busy={busy}
              canAct={canAct} canClose={canClose} onSelect={() => select(a.id)} onAck={ack}
              onDialog={(kind, alert) => setDialog({ kind, alert })} />
          ))}
        </div>
        {selectedId && (selected
          ? <Detail alert={selected} events={events.id === selectedId ? events.items : []} onClose={() => select(null)} />
          : <aside className="h-fit rounded-2xl bg-white p-5 text-apagado">
              Esta alerta no está en la lista (puede estar cerrada). Cambia el filtro a «Todas».
              <button onClick={() => select(null)} className="mt-2 block font-bold text-altiplano hover:underline">Cerrar</button>
            </aside>)}
      </div>

      {dialog && <Dialog dialog={dialog} busy={busy} onClose={() => setDialog(null)} onSubmit={submitDialog} />}
      {toast && (
        <p role="status" className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-5 py-3 font-bold shadow-lg ${toast.kind === 'ok' ? 'bg-tinta text-white' : 'bg-emergencia text-white'}`}>
          {toast.text}
        </p>
      )}
    </div>
  )
}