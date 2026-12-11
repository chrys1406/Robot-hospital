import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import { useNow } from '../useNow'
import PriorityBadge from '../components/PriorityBadge'
import VitalsChart from '../components/VitalsChart'
import ShareDialog from '../components/ShareDialog'
import PatientAdmin from '../components/PatientAdmin'
import FollowupSection from '../components/FollowupSection'
import { PRIORITY, STATUS_LABEL, ago, age, fmtDateTime } from '../news2'

const DOC_LABEL = { historia_clinica: 'Historia clínica', epicrisis: 'Epicrisis', laboratorio: 'Laboratorio', imagen: 'Imagen', indicaciones: 'Indicaciones', otro: 'Otro' }
const COMPARE = [
  ['resp_rate', 'Frecuencia respiratoria', 'resp/min'], ['spo2', 'Saturación', '%'], ['systolic_bp', 'Presión sistólica', 'mmHg'],
  ['pulse', 'Pulso', 'lat/min'], ['temperature', 'Temperatura', '°C'],
]
const CONS = { alerta: 'Alerta', confusion: 'Confusión', voz: 'Voz', dolor: 'Dolor', inconsciente: 'No responde' }

export default function Patient() {
  const { id } = useParams()
  const { profile, session } = useAuth()
  const now = useNow()
  const isDoctor = profile.role === 'medico'

  const [patient, setPatient] = useState(undefined)          // undefined = cargando, null = sin acceso
  const [data, setData] = useState({ vitals: [], baselines: {}, alerts: [], adm: null, shares: [] })
  const [docs, setDocs] = useState({ status: 'idle', items: [] })
  const [docQuery, setDocQuery] = useState('')
  const [shareOpen, setShareOpen] = useState(false)
  const [toast, setToast] = useState('')

  // Abrir el expediente queda en la bitácora (una vez por visita)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('open_patient', { p_patient: id }).then(({ data: p, error }) => {
      if (!cancelled) setPatient(error || !p ? null : p)
    })
    return () => { cancelled = true }
  }, [id])

  const loadData = useCallback(async () => {
    const [v, b, a, adm, sh] = await Promise.all([
      supabase.from('vital_signs')
        .select('id, measured_at, resp_rate, spo2, systolic_bp, pulse, temperature, consciousness, supplemental_o2, news2_total, news2_priority, profiles(full_name)')
        .eq('patient_id', id).order('measured_at', { ascending: true }).limit(300),
      supabase.from('patient_baselines').select('parameter, value, created_at').eq('patient_id', id).order('created_at', { ascending: false }),
      supabase.from('alerts').select('id, alert_number, priority, status, rule_applied, generated_at').eq('patient_id', id).order('generated_at', { ascending: false }).limit(20),
      supabase.from('admissions').select('bed, admitted_at, discharged_at, tracking, services(name), profiles:responsible_doctor_id(full_name)')
        .eq('patient_id', id).order('admitted_at', { ascending: false }).limit(1),
      isDoctor
        ? supabase.from('record_shares').select('id, created_at, expires_at, profiles:shared_with(full_name)')
            .eq('patient_id', id).eq('shared_by', session.user.id).is('revoked_at', null)
        : Promise.resolve({ data: [] }),
    ])
    const baselines = {}
    for (const r of b.data ?? []) if (!(r.parameter in baselines)) baselines[r.parameter] = Number(r.value)
    setData({ vitals: v.data ?? [], baselines, alerts: a.data ?? [], adm: adm.data?.[0] ?? null, shares: sh.data ?? [] })
  }, [id, isDoctor, session.user.id])

  useEffect(() => { if (patient) loadData() }, [patient, loadData])
  useRealtimeRefresh(['vital_signs', 'alerts'], () => { if (patient) loadData() })

  const loadDocs = useCallback(async (q) => {
    setDocs((d) => ({ ...d, status: 'loading' }))
    const { data: rows, error } = await supabase.rpc('read_clinical_documents', { p_patient: id, p_query: q || null, p_via_assistant: false })
    setDocs(error ? { status: 'error', items: [] } : { status: 'ok', items: rows })
  }, [id])
  useEffect(() => { if (isDoctor && patient) loadDocs('') }, [isDoctor, patient, loadDocs])

  async function revoke(shareId) {
    const { error } = await supabase.rpc('revoke_share', { p_share: shareId })
    setToast(error ? 'No se pudo quitar el acceso.' : 'Acceso quitado.')
    loadData()
  }

  if (patient === undefined) return <p className="text-apagado">Abriendo expediente…</p>
  if (patient === null) {
    return (
      <div className="rounded-2xl bg-white p-8">
        <h1 className="font-display text-2xl font-extrabold">No puedes ver a este paciente</h1>
        <p className="mt-2 text-apagado">No existe, o no está entre los pacientes que tienes asignados o de tu servicio.</p>
        <Link to="/app/tablero" className="mt-4 inline-block font-bold text-altiplano hover:underline">Volver al tablero</Link>
      </div>
    )
  }

  const { vitals, baselines, alerts, adm, shares } = data
  const last = vitals.at(-1)
  const sex = patient.sex === 'F' ? 'femenino' : patient.sex === 'M' ? 'masculino' : 'otro'
  const openAlerts = alerts.filter((a) => a.status !== 'cerrada')
  const card = 'rounded-2xl bg-white p-5'

  return (
    <div>
      <Link to="/app/tablero" className="text-sm font-bold text-altiplano hover:underline">Volver</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{patient.full_name}</h1>
          <p className="mt-1 text-apagado">
            {patient.code}, {age(patient.birth_date)} años, {sex}
            {adm?.services?.name ? `. ${adm.services.name}` : ''}{adm?.bed ? `, cama ${adm.bed}` : ''}
            {adm ? `. Ingresó ${fmtDateTime(adm.admitted_at)}` : ''}{adm?.discharged_at ? `, alta ${fmtDateTime(adm.discharged_at)}` : ''}
            {adm?.profiles?.full_name ? `. Responsable: ${adm.profiles.full_name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!adm?.discharged_at && (
            <Link to={`/app/signos?paciente=${patient.id}`} className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro">Registrar signos</Link>
          )}
          {isDoctor && (
            <button onClick={() => setShareOpen(true)} className="rounded-lg border border-tinta/25 px-4 py-2 text-sm font-bold hover:bg-white">Compartir historial</button>
          )}
        </div>
      </div>
      <p className="mt-3 text-xs text-apagado">Abrir este expediente queda registrado en la bitácora de auditoría.</p>
      {toast && <p role="status" className="mt-3 rounded-lg bg-tinta px-4 py-2 font-bold text-white">{toast}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={card} aria-labelledby="evo">
            <h2 id="evo" className="font-display text-2xl font-extrabold">Evolución</h2>
            <div className="mt-4"><VitalsChart vitals={vitals} baselines={baselines} /></div>
          </section>

          <section className={card} aria-labelledby="ctrl">
            <h2 id="ctrl" className="font-display text-2xl font-extrabold">Controles registrados</h2>
            {vitals.length === 0 ? <p className="mt-3 text-apagado">Aún no hay controles.</p> : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead className="text-apagado">
                    <tr>{['Fecha', 'FR', 'SpO2', 'PAS', 'Pulso', 'Temp', 'Conciencia', 'NEWS2', 'Registró'].map((h) => <th key={h} className="py-2 pr-3 font-bold">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-tinta/10">
                    {[...vitals].reverse().slice(0, 15).map((v) => (
                      <tr key={v.id}>
                        <td className="py-2 pr-3">{fmtDateTime(v.measured_at)}</td>
                        <td className="pr-3">{v.resp_rate}</td><td className="pr-3">{v.spo2}{v.supplemental_o2 ? ' (O2)' : ''}</td>
                        <td className="pr-3">{v.systolic_bp}</td><td className="pr-3">{v.pulse}</td><td className="pr-3">{v.temperature}</td>
                        <td className="pr-3">{CONS[v.consciousness]}</td>
                        <td className="pr-3"><PriorityBadge priority={v.news2_priority} score={v.news2_total} /></td>
                        <td className="text-apagado">{v.profiles?.full_name ?? 'Sistema'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className={card} aria-labelledby="est">
            <h2 id="est" className="font-display text-2xl font-extrabold">Estado actual</h2>
            {last ? (
              <>
                <div className="mt-3 flex items-center gap-3">
                  <span className="font-display text-5xl font-extrabold">{last.news2_total}</span>
                  <div><PriorityBadge priority={last.news2_priority} large /><p className="mt-1 text-sm text-apagado">Control {ago(last.measured_at, now)}</p></div>
                </div>
                <table className="mt-4 w-full text-sm">
                  <thead className="text-left text-apagado"><tr><th className="py-1 font-bold">Parámetro</th><th className="font-bold">Último</th><th className="font-bold">Línea base</th></tr></thead>
                  <tbody className="divide-y divide-tinta/10">
                    {COMPARE.map(([k, label, unit]) => {
                      const val = last[k], base = baselines[k]
                      const diff = base != null ? Number(val) - base : null
                      return (
                        <tr key={k}>
                          <td className="py-1.5">{label}</td>
                          <td className="font-bold">{val} <span className="font-normal text-apagado">{unit}</span></td>
                          <td className="text-apagado">{base != null ? `${base} (${diff > 0 ? '+' : ''}${k === 'temperature' ? diff.toFixed(1) : diff})` : 'Sin registro'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-apagado">El sistema presenta los cambios; la interpretación clínica y las decisiones son del profesional.</p>
              </>
            ) : <p className="mt-3 text-apagado">Sin controles registrados.</p>}
          </section>

          <section className={card} aria-labelledby="alr">
            <h2 id="alr" className="font-display text-2xl font-extrabold">Alertas</h2>
            {alerts.length === 0 ? <p className="mt-3 text-apagado">Sin alertas.</p> : (
              <ul className="mt-3 space-y-2">
                {alerts.slice(0, 6).map((a) => (
                  <li key={a.id}>
                    <Link to={`/app/alertas?alerta=${a.id}`} className={`block rounded-xl border-2 p-3 hover:bg-hielo ${a.status === 'cerrada' ? 'border-tinta/10' : PRIORITY[a.priority].bar}`}>
                      <span className="font-bold">Alerta n.º {a.alert_number}</span> <PriorityBadge priority={a.priority} />
                      <span className="mt-1 block text-sm text-apagado">{STATUS_LABEL[a.status]}, {ago(a.generated_at, now)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {openAlerts.length > 0 && <p className="mt-3 text-sm font-bold text-emergencia">{openAlerts.length} abierta{openAlerts.length > 1 ? 's' : ''}</p>}
          </section>

          <FollowupSection patientId={patient.id} showEmpty={adm?.tracking === 'alta_con_seguimiento'} />

          <PatientAdmin patient={patient} adm={adm} onChanged={loadData} />

          {isDoctor && shares.length > 0 && (
            <section className={card} aria-labelledby="shr">
              <h2 id="shr" className="font-display text-2xl font-extrabold">Compartido con</h2>
              <ul className="mt-3 divide-y divide-tinta/10">
                {shares.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                    <span><strong>{s.profiles?.full_name}</strong><span className="block text-sm text-apagado">desde {fmtDateTime(s.created_at)}</span></span>
                    <button onClick={() => revoke(s.id)} className="text-sm font-bold text-emergencia hover:underline">Quitar acceso</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {isDoctor && (
        <section className={`${card} mt-6`} aria-labelledby="docs">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="docs" className="font-display text-2xl font-extrabold">Historial clínico</h2>
              <p className="text-sm text-apagado">Cada consulta de documentos queda en la bitácora.</p>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); loadDocs(docQuery.trim()) }} className="flex gap-2">
              <label htmlFor="doc-q" className="sr-only">Buscar en el historial</label>
              <input id="doc-q" type="search" value={docQuery} onChange={(e) => setDocQuery(e.target.value)} placeholder="Buscar en el historial"
                className="w-56 rounded-xl border-2 border-tinta/25 px-3 py-2 outline-none focus:border-altiplano" />
              <button className="rounded-xl bg-altiplano px-4 py-2 font-bold text-white hover:bg-altiplano-oscuro">Buscar</button>
            </form>
          </div>
          {docs.status === 'loading' && <p className="mt-4 text-apagado">Cargando documentos…</p>}
          {docs.status === 'error' && <p role="alert" className="mt-4 font-bold text-emergencia">No se pudo cargar el historial.</p>}
          {docs.status === 'ok' && docs.items.length === 0 && <p className="mt-4 text-apagado">No hay documentos{docQuery ? ' que coincidan' : ''}.</p>}
          <div className="mt-4 divide-y divide-tinta/10">
            {docs.items.map((d) => (
              <details key={d.id} className="py-3">
                <summary className="cursor-pointer font-bold">
                  {d.title} <span className="font-normal text-apagado">({DOC_LABEL[d.doc_type]}, {new Date(d.doc_date + 'T12:00').toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' })})</span>
                </summary>
                <p className="mt-2 max-w-prose whitespace-pre-line leading-relaxed">{d.content_text}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {shareOpen && (
        <ShareDialog patient={patient} onClose={() => setShareOpen(false)}
          onDone={(m) => { setShareOpen(false); setToast(m); loadData() }} />
      )}
    </div>
  )
}