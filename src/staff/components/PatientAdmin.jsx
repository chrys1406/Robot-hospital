import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { fmtDateTime } from '../news2'

const friendly = (e) => (e?.code === 'P0001' || e?.code === '42501' ? e.message : 'No se pudo completar la acción. Inténtalo de nuevo.')
const EVIDENCE = ['Verbal', 'Firmado en papel']

function ConsentRow({ title, current }) {
  const text = !current ? 'Sin registro' : current.granted ? 'Otorgado' : 'Retirado o rechazado'
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <span>{title}</span>
      <span className={`font-bold ${current?.granted ? 'text-tinta' : 'text-emergencia'}`}>
        {text}{current ? <span className="font-normal text-apagado">, {fmtDateTime(current.created_at)}{current.evidence_note ? ` (${current.evidence_note})` : ''}</span> : null}
      </span>
    </div>
  )
}

// Teléfono, consentimientos y alta del paciente. Todo pasa por funciones de la base que validan permisos y dejan constancia.
export default function PatientAdmin({ patient, adm, onChanged }) {
  const { profile } = useAuth()
  const role = profile.role
  const canDischarge = (role === 'medico' || role === 'jefatura_enfermeria') && adm && !adm.discharged_at

  const [phone, setPhone] = useState(patient.phone ?? '')
  const [editPhone, setEditPhone] = useState(false)
  const [phoneDraft, setPhoneDraft] = useState('')
  const [consents, setConsents] = useState({ data: null, followup: null })
  const [evidence, setEvidence] = useState(EVIDENCE[0])
  const [dischargeOpen, setDischargeOpen] = useState(false)
  const [withFollowup, setWithFollowup] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState({ type: '', text: '' })

  const loadConsents = useCallback(async () => {
    const { data } = await supabase.from('consents')
      .select('consent_type, granted, created_at, evidence_note')
      .eq('patient_id', patient.id).order('created_at', { ascending: false })
    const latest = {}
    for (const c of data ?? []) if (!latest[c.consent_type]) latest[c.consent_type] = c
    setConsents({ data: latest.tratamiento_datos ?? null, followup: latest.seguimiento_post_alta ?? null })
  }, [patient.id])
  useEffect(() => { loadConsents() }, [loadConsents])

  const followupOk = consents.followup?.granted === true && !!phone

  async function run(fn, okText) {
    setBusy(true); setMsg({ type: '', text: '' })
    const { error } = await fn()
    setBusy(false)
    if (error) { setMsg({ type: 'error', text: friendly(error) }); return false }
    setMsg({ type: 'ok', text: okText })
    return true
  }

  async function savePhone() {
    const ok = await run(() => supabase.rpc('set_patient_phone', { p_patient: patient.id, p_phone: phoneDraft.trim() || null }), 'Teléfono actualizado.')
    if (!ok) return
    const { data } = await supabase.from('patients').select('phone').eq('id', patient.id).maybeSingle()
    setPhone(data?.phone ?? '')
    setEditPhone(false)
  }

  async function setConsent(granted) {
    const ok = await run(
      () => supabase.rpc('set_consent', { p_patient: patient.id, p_type: 'seguimiento_post_alta', p_granted: granted, p_evidence: granted ? evidence : 'Retirado a pedido del paciente' }),
      granted ? 'Consentimiento registrado.' : 'Consentimiento retirado.',
    )
    if (ok) loadConsents()
  }

  async function discharge() {
    const ok = await run(() => supabase.rpc('discharge_patient', { p_patient: patient.id, p_followup: withFollowup && followupOk }), 'Alta registrada.')
    if (ok) { setDischargeOpen(false); onChanged?.() }
  }

  const btn = 'rounded-lg border border-tinta/25 px-3 py-1.5 text-sm font-bold hover:bg-hielo disabled:opacity-50'
  const input = 'rounded-lg border-2 border-tinta/25 px-3 py-1.5 outline-none focus:border-altiplano'

  return (
    <section className="rounded-2xl bg-white p-5" aria-labelledby="adm">
      <h2 id="adm" className="font-display text-2xl font-extrabold">Contacto y consentimiento</h2>

      <div className="mt-3 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Teléfono (WhatsApp)</span>
          {!editPhone ? (
            <span className="flex items-center gap-3">
              <strong>{phone || 'Sin teléfono'}</strong>
              <button className={btn} onClick={() => { setPhoneDraft(phone); setEditPhone(true) }}>Editar</button>
            </span>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <label htmlFor="ph" className="sr-only">Teléfono</label>
              <input id="ph" inputMode="tel" value={phoneDraft} onChange={(e) => setPhoneDraft(e.target.value)} placeholder="Ej.: 71234567" className={`w-40 ${input}`} />
              <button className={btn} disabled={busy} onClick={savePhone}>Guardar</button>
              <button className={btn} onClick={() => setEditPhone(false)}>Cancelar</button>
            </span>
          )}
        </div>

        <ConsentRow title="Tratamiento de datos" current={consents.data} />
        <ConsentRow title="Seguimiento posterior al alta" current={consents.followup} />

        <div className="flex flex-wrap items-center gap-2">
          {consents.followup?.granted ? (
            <button className={btn} disabled={busy} onClick={() => setConsent(false)}>Retirar consentimiento de seguimiento</button>
          ) : (
            <>
              <label htmlFor="evid" className="sr-only">Cómo se obtuvo el consentimiento</label>
              <select id="evid" value={evidence} onChange={(e) => setEvidence(e.target.value)} className={input}>
                {EVIDENCE.map((o) => <option key={o}>{o}</option>)}
              </select>
              <button className={btn} disabled={busy} onClick={() => setConsent(true)}>Registrar consentimiento de seguimiento</button>
            </>
          )}
        </div>
      </div>

      {canDischarge && (
        <div className="mt-5 border-t border-tinta/10 pt-4">
          {!dischargeOpen ? (
            <button className="rounded-lg bg-tinta px-4 py-2 text-sm font-bold text-white hover:opacity-90" onClick={() => { setDischargeOpen(true); setWithFollowup(followupOk) }}>Dar de alta</button>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="font-bold">¿Dar de alta a {patient.full_name}?</p>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={withFollowup && followupOk} disabled={!followupOk} onChange={(e) => setWithFollowup(e.target.checked)} />
                <span>
                  Activar el seguimiento posterior al alta
                  {!followupOk && <span className="block text-apagado">Requiere el consentimiento de seguimiento y el teléfono del paciente.</span>}
                </span>
              </label>
              <div className="flex gap-2">
                <button className="rounded-lg bg-altiplano px-4 py-2 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50" disabled={busy} onClick={discharge}>Confirmar alta</button>
                <button className={btn} onClick={() => setDischargeOpen(false)}>Cancelar</button>
              </div>
            </div>
          )}
        </div>
      )}

      {msg.text && (
        <p role={msg.type === 'error' ? 'alert' : 'status'} className={`mt-3 text-sm font-bold ${msg.type === 'error' ? 'text-emergencia' : 'text-altiplano'}`}>{msg.text}</p>
      )}
    </section>
  )
}