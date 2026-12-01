import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { api, ApiError } from '../../lib/api'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import { useNow } from '../useNow'
import { ago } from '../news2'

const STATUS = {
  pendiente: 'Pendiente de respuesta',
  reintento: 'Toca reenviar el enlace',
  sin_respuesta: 'Sin respuesta',
  respondido: 'Respondido',
}

export default function Followups() {
  const now = useNow()
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [linkInfo, setLinkInfo] = useState(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const { data: adms, error } = await supabase.from('admissions')
      .select('id, discharged_at, patient_id, patients(id, code, full_name)')
      .eq('tracking', 'alta_con_seguimiento').not('discharged_at', 'is', null)
      .order('discharged_at', { ascending: false })
    if (error) { setState({ loading: false, error: 'No se pudo cargar el seguimiento.', rows: [] }); return }
    const ids = adms.map((a) => a.patient_id)
    const { data: reqs } = ids.length
      ? await supabase.from('followup_requests').select('id, patient_id, status, sent_at').in('patient_id', ids).order('sent_at', { ascending: false })
      : { data: [] }
    const latest = new Map()
    for (const r of reqs ?? []) if (!latest.has(r.patient_id)) latest.set(r.patient_id, r)
    setState({ loading: false, error: '', rows: adms.map((a) => ({ ...a, req: latest.get(a.patient_id) ?? null })) })
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['followup_requests', 'followup_responses'], load)

  async function issue(row) {
    setBusy(row.id); setMsg('')
    try {
      const r = row.req
        ? await api.post(`/followups/${row.req.id}/renew`)
        : await api.post('/followups', { patientId: row.patient_id })
      setLinkInfo({ name: row.patients.full_name, link: r.link })
      setCopied(false)
      await load()
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'No se pudo generar el enlace.')
    } finally {
      setBusy('')
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(linkInfo.link); setCopied(true) } catch { setMsg('No se pudo copiar. Selecciona el enlace y cópialo a mano.') }
  }

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Seguimiento posterior al alta</h1>
      <p className="mt-1 max-w-prose text-apagado">
        Pacientes dados de alta que aceptaron el seguimiento. Genera el enlace y compártelo con el paciente:
        el sistema te avisa si no responde en 24 horas.
      </p>

      {linkInfo && (
        <div className="mt-6 rounded-2xl border-2 border-altiplano bg-white p-5" role="status">
          <p className="font-bold">Enlace para {linkInfo.name}</p>
          <p className="mt-2 break-all rounded-lg bg-hielo p-3 text-sm">{linkInfo.link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={copy} className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro">{copied ? 'Copiado' : 'Copiar enlace'}</button>
            <a target="_blank" rel="noopener noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`Hospital del Norte: responde este breve cuestionario de seguimiento: ${linkInfo.link}`)}`}
              className="rounded-lg border border-tinta/25 px-4 py-2 text-sm font-bold hover:bg-hielo">Compartir por WhatsApp</a>
            <button onClick={() => setLinkInfo(null)} className="px-3 py-2 text-sm font-bold text-apagado hover:underline">Ocultar</button>
          </div>
          <p className="mt-2 text-xs text-apagado">Por seguridad, el enlace solo se muestra ahora y vale 72 horas. Si lo pierdes, genera uno nuevo.</p>
        </div>
      )}
      {msg && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 font-bold text-emergencia">{msg}</p>}

      {state.loading && <p className="mt-8 text-apagado">Cargando…</p>}
      {state.error && <p role="alert" className="mt-8 font-bold text-emergencia">{state.error}</p>}
      {!state.loading && !state.error && state.rows.length === 0 && (
        <p className="mt-8 rounded-2xl bg-white p-6 text-apagado">No hay pacientes en seguimiento posterior al alta.</p>
      )}

      <ul className="mt-6 space-y-3">
        {state.rows.map((row) => {
          const status = row.req?.status
          return (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
              <div>
                <p className="text-lg font-bold">{row.patients.full_name}</p>
                <p className="text-sm text-apagado">
                  {row.patients.code}, alta {ago(row.discharged_at, now)}.{' '}
                  <strong className={status === 'sin_respuesta' || status === 'reintento' ? 'text-prio-media' : 'text-tinta'}>
                    {status ? STATUS[status] : 'Aún no se envió el cuestionario'}
                  </strong>
                </p>
              </div>
              {status !== 'respondido' && (
                <button disabled={busy === row.id} onClick={() => issue(row)}
                  className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
                  {busy === row.id ? 'Generando…' : status ? 'Nuevo enlace' : 'Crear enlace'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}