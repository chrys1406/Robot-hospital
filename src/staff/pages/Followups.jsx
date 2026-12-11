import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { api, ApiError } from '../../lib/api'
import { useAuth } from '../../auth/AuthProvider'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import { useNow } from '../useNow'
import { ago, fmtDateTime } from '../news2'
import { AnswerList } from '../components/FollowupSection'
import { FOLLOWUP_STATUS as STATUS, followupMessage, waLink } from '../followupUtils'

// Primero lo que necesita acción: sin respuesta, reintento, pendiente, sin enviar y al final los respondidos
const ORDER = { sin_respuesta: 0, reintento: 1, pendiente: 2, none: 3, respondido: 4 }

export default function Followups() {
  const { profile } = useAuth()
  const canIssue = profile.role !== 'medico'          // el médico lee las respuestas; enfermería envía los enlaces
  const now = useNow()
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [linkInfo, setLinkInfo] = useState(null)
  const [copied, setCopied] = useState(false)
  const [emergencyPhone, setEmergencyPhone] = useState(null)

  useEffect(() => {
    supabase.from('centers').select('emergency_phone').eq('id', profile.center_id).maybeSingle()
      .then(({ data }) => setEmergencyPhone(data?.emergency_phone ?? null))
  }, [profile.center_id])

  const load = useCallback(async () => {
    const { data: adms, error } = await supabase.from('admissions')
      .select('id, discharged_at, patient_id, patients(id, code, full_name, phone)')
      .eq('tracking', 'alta_con_seguimiento').not('discharged_at', 'is', null)
      .order('discharged_at', { ascending: false })
    if (error) { setState({ loading: false, error: 'No se pudo cargar el seguimiento.', rows: [] }); return }

    const ids = adms.map((a) => a.patient_id)
    const { data: reqs } = ids.length
      ? await supabase.from('followup_requests').select('id, patient_id, status, sent_at, questionnaire_id').in('patient_id', ids).order('sent_at', { ascending: false })
      : { data: [] }
    const latest = new Map()
    for (const r of reqs ?? []) if (!latest.has(r.patient_id)) latest.set(r.patient_id, r)

    const reqIds = [...latest.values()].map((r) => r.id)
    const qIds = [...new Set([...latest.values()].map((r) => r.questionnaire_id))]
    const [resp, qs] = await Promise.all([
      reqIds.length ? supabase.from('followup_responses').select('request_id, answers, answered_at').in('request_id', reqIds) : { data: [] },
      qIds.length ? supabase.from('followup_questionnaires').select('id, questions').in('id', qIds) : { data: [] },
    ])
    const respByReq = new Map((resp.data ?? []).map((r) => [r.request_id, r]))
    const qById = new Map((qs.data ?? []).map((q) => [q.id, q]))

    const rows = adms.map((a) => {
      const req = latest.get(a.patient_id) ?? null
      return { ...a, req, resp: req ? respByReq.get(req.id) ?? null : null, questions: req ? qById.get(req.questionnaire_id)?.questions : null }
    }).sort((x, y) => (ORDER[x.req?.status ?? 'none'] - ORDER[y.req?.status ?? 'none']))
    setState({ loading: false, error: '', rows })
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['followup_requests', 'followup_responses'], load)

  async function issue(row, forceNew = false) {
    setBusy(row.id); setMsg('')
    try {
      const r = row.req && !forceNew
        ? await api.post(`/followups/${row.req.id}/renew`)
        : await api.post('/followups', { patientId: row.patient_id })
      setLinkInfo({ name: row.patients.full_name, phone: row.patients.phone, link: r.link })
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

  const todo = state.rows.filter((r) => ['sin_respuesta', 'reintento'].includes(r.req?.status)).length

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Seguimiento posterior al alta</h1>
      <p className="mt-1 max-w-prose text-apagado">
        {canIssue
          ? 'Pacientes dados de alta que aceptaron el seguimiento. Envía el enlace por WhatsApp: el sistema te avisa si el paciente no responde en 24 horas.'
          : 'Pacientes tuyos dados de alta con seguimiento. Aquí ves cómo se sienten; si una respuesta indica gravedad, también genera una alerta.'}
      </p>
      {todo > 0 && canIssue && (
        <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 font-bold text-prio-media">
          {todo} paciente{todo > 1 ? 's' : ''} sin respuesta: toca contactar{todo > 1 ? 'los' : 'lo'} de nuevo.
        </p>
      )}

      {linkInfo && (
        <div className="mt-6 rounded-2xl border-2 border-altiplano bg-white p-5" role="status">
          <p className="font-bold">Enlace para {linkInfo.name}</p>
          <p className="mt-2 break-all rounded-lg bg-hielo p-3 text-sm">{linkInfo.link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a target="_blank" rel="noopener noreferrer"
              href={waLink(linkInfo.phone, followupMessage({ name: linkInfo.name, link: linkInfo.link, emergencyPhone }))}
              className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro">
              {linkInfo.phone ? 'Enviar por WhatsApp al paciente' : 'Abrir WhatsApp'}
            </a>
            <button onClick={copy} className="rounded-lg border border-tinta/25 px-4 py-2 text-sm font-bold hover:bg-hielo">{copied ? 'Copiado' : 'Copiar enlace'}</button>
            <button onClick={() => setLinkInfo(null)} className="px-3 py-2 text-sm font-bold text-apagado hover:underline">Ocultar</button>
          </div>
          {!linkInfo.phone && <p className="mt-2 text-sm font-bold text-prio-media">Este paciente no tiene teléfono registrado: WhatsApp te pedirá elegir el contacto. Agrega su número en su expediente.</p>}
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
            <li key={row.id} className="rounded-2xl bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Link to={`/app/paciente/${row.patients.id}`} className="text-lg font-bold hover:underline">{row.patients.full_name}</Link>
                  <p className="text-sm text-apagado">
                    {row.patients.code}, alta {ago(row.discharged_at, now)}.{' '}
                    <strong className={status === 'sin_respuesta' || status === 'reintento' ? 'text-prio-media' : 'text-tinta'}>
                      {status ? STATUS[status] : 'Aún no se envió el cuestionario'}
                    </strong>
                  </p>
                </div>
                {canIssue && status !== 'respondido' && (
                  <button disabled={busy === row.id} onClick={() => issue(row)}
                    className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
                    {busy === row.id ? 'Generando…' : status ? 'Nuevo enlace' : 'Crear enlace'}
                  </button>
                )}
                {canIssue && status === 'respondido' && (
                  <button disabled={busy === row.id} onClick={() => issue(row, true)}
                    className="rounded-lg border border-tinta/25 px-4 py-2 text-sm font-bold hover:bg-hielo disabled:opacity-50">
                    Enviar otro cuestionario
                  </button>
                )}
              </div>
              {row.resp && (
                <details className="mt-3 border-t border-tinta/10 pt-3" open={status === 'respondido'}>
                  <summary className="cursor-pointer text-sm font-bold text-altiplano">Respuestas del paciente ({fmtDateTime(row.resp.answered_at)})</summary>
                  <div className="mt-2"><AnswerList questions={row.questions} answers={row.resp.answers} /></div>
                </details>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}