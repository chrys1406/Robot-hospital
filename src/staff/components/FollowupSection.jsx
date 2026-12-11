import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import { answerRows, FOLLOWUP_STATUS } from '../followupUtils'
import { fmtDateTime } from '../news2'

// Lista de respuestas con el texto de cada pregunta (las que indican gravedad salen en rojo)
export function AnswerList({ questions, answers }) {
  const rows = answerRows(questions, answers)
  if (rows.length === 0) return <p className="text-sm text-apagado">Sin respuestas registradas.</p>
  return (
    <dl className="space-y-2 text-sm">
      {rows.map((r) => (
        <div key={r.id}>
          <dt className="text-apagado">{r.label}</dt>
          <dd className={`font-bold ${r.urgent ? 'text-emergencia' : ''}`}>{r.text}</dd>
        </div>
      ))}
    </dl>
  )
}

// Historial de seguimiento posterior al alta de un paciente (lo ve quien tiene acceso al expediente)
export default function FollowupSection({ patientId, showEmpty = false }) {
  const [state, setState] = useState({ loading: true, error: false, items: [] })

  const load = useCallback(async () => {
    const { data: reqs, error } = await supabase.from('followup_requests')
      .select('id, status, sent_at, questionnaire_id')
      .eq('patient_id', patientId).order('sent_at', { ascending: false }).limit(5)
    if (error) { setState({ loading: false, error: true, items: [] }); return }
    if (!reqs.length) { setState({ loading: false, error: false, items: [] }); return }

    const [resp, qs] = await Promise.all([
      supabase.from('followup_responses').select('request_id, answers, answered_at').in('request_id', reqs.map((r) => r.id)),
      supabase.from('followup_questionnaires').select('id, name, questions').in('id', [...new Set(reqs.map((r) => r.questionnaire_id))]),
    ])
    const byReq = new Map((resp.data ?? []).map((r) => [r.request_id, r]))
    const byQ = new Map((qs.data ?? []).map((q) => [q.id, q]))
    setState({
      loading: false, error: false,
      items: reqs.map((r) => ({ ...r, response: byReq.get(r.id) ?? null, questionnaire: byQ.get(r.questionnaire_id) ?? null })),
    })
  }, [patientId])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['followup_requests', 'followup_responses'], load)

  if (state.loading) return null
  if (!state.error && state.items.length === 0 && !showEmpty) return null

  return (
    <section className="rounded-2xl bg-white p-5" aria-labelledby="seg">
      <h2 id="seg" className="font-display text-2xl font-extrabold">Seguimiento posterior al alta</h2>
      {state.error && <p role="alert" className="mt-3 font-bold text-emergencia">No se pudo cargar el seguimiento.</p>}
      {!state.error && state.items.length === 0 && <p className="mt-3 text-apagado">Aún no se envió el cuestionario de seguimiento.</p>}
      <ul className="mt-3 space-y-3">
        {state.items.map((it, i) => (
          <li key={it.id} className="rounded-xl border border-tinta/10 p-3">
            <p className="text-sm">
              <strong className={it.status === 'sin_respuesta' || it.status === 'reintento' ? 'text-prio-media' : 'text-tinta'}>
                {FOLLOWUP_STATUS[it.status]}
              </strong>
              <span className="text-apagado">. Enviado {fmtDateTime(it.sent_at)}{it.response ? `, respondido ${fmtDateTime(it.response.answered_at)}` : ''}</span>
            </p>
            {it.response && (
              <details className="mt-2" open={i === 0}>
                <summary className="cursor-pointer text-sm font-bold text-altiplano">Ver respuestas</summary>
                <div className="mt-2"><AnswerList questions={it.questionnaire?.questions} answers={it.response.answers} /></div>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}