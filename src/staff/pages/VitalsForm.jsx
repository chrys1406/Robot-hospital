import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { useWard } from '../useWard'
import PriorityBadge from '../components/PriorityBadge'
import { age } from '../news2'

const FIELDS = [
  { key: 'rr',    range: 'resp_rate',   label: 'Frecuencia respiratoria', unit: 'resp/min', mode: 'numeric' },
  { key: 'spo2',  range: 'spo2',        label: 'Saturación de oxígeno',   unit: '%',        mode: 'numeric' },
  { key: 'sbp',   range: 'systolic_bp', label: 'Presión sistólica',       unit: 'mmHg',     mode: 'numeric' },
  { key: 'pulse', range: 'pulse',       label: 'Pulso',                   unit: 'lat/min',  mode: 'numeric' },
  { key: 'temp',  range: 'temperature', label: 'Temperatura',             unit: '°C',       mode: 'decimal' },
]
const CONSCIOUSNESS = [
  ['alerta', 'Alerta'], ['confusion', 'Confusión nueva'], ['voz', 'Responde a la voz'],
  ['dolor', 'Responde al dolor'], ['inconsciente', 'No responde'],
]
const PARAM_LABEL = {
  resp_rate: 'Frecuencia respiratoria', spo2: 'Saturación', supplemental_o2: 'Oxígeno suplementario',
  systolic_bp: 'Presión sistólica', pulse: 'Pulso', consciousness: 'Conciencia', temperature: 'Temperatura',
}
const EMPTY = { rr: '', spo2: '', sbp: '', pulse: '', temp: '' }

const toNum = (s) => (s === '' ? null : Number(String(s).replace(',', '.')))

function fieldStatus(f, raw, ranges) {
  const n = toNum(raw)
  if (n === null) return 'empty'
  if (!Number.isFinite(n) || n < 0) return 'bad'
  if (f.key !== 'temp' && !Number.isInteger(n)) return 'bad'
  const r = ranges[f.range]
  if (!r) return 'ok'
  if (n < Number(r.hard_min) || n > Number(r.hard_max)) return 'impossible'
  if (n < Number(r.soft_min) || n > Number(r.soft_max)) return 'atypical'
  return 'ok'
}

function saveMessage(error) {
  if (error.code === 'SG001') return 'Hay una lectura atípica: confirma que es correcta antes de guardar.'
  if (error.code === 'SG002') return 'Este centro no tiene reglas NEWS2 aprobadas, por eso no se puede calcular.'
  if (error.code === 'SG003') return 'El paciente no tiene un ingreso activo.'
  if (error.code === '22003') return 'Hay un valor imposible. Revisa la lectura.'
  return 'No se pudo guardar el control. Inténtalo de nuevo.'
}

export default function VitalsForm() {
  const { profile } = useAuth()
  const ward = useWard()
  const [params] = useSearchParams()
  const [patientId, setPatientId] = useState(params.get('paciente') ?? '')
  const [vals, setVals] = useState(EMPTY)
  const [cons, setCons] = useState('alerta')
  const [o2, setO2] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [ranges, setRanges] = useState({})
  const [preview, setPreview] = useState({ key: '', status: 'idle', data: null, error: '' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [result, setResult] = useState(null)
  const refs = useRef([])

  useEffect(() => {
    supabase.from('plausibility_ranges').select('*').then(({ data }) =>
      setRanges(Object.fromEntries((data ?? []).map((r) => [r.parameter, r]))))
  }, [])

  const row = ward.rows.find((r) => r.patient_id === patientId) ?? null
  const statuses = FIELDS.map((f) => fieldStatus(f, vals[f.key], ranges))
  const ready = !!row && statuses.every((s) => s === 'ok' || s === 'atypical')
  const atypical = FIELDS.filter((_, i) => statuses[i] === 'atypical')
  const canSave = ready && (atypical.length === 0 || confirmed) && !saving
  const key = JSON.stringify([patientId, vals, cons, o2])

  // NEWS2 en vivo: lo calcula el motor de reglas de la base de datos, no el navegador
  useEffect(() => {
    if (!ready || !row) return
    let cancelled = false
    const timer = setTimeout(async () => {
      setPreview({ key, status: 'loading', data: null, error: '' })
      const n = (k) => toNum(vals[k])
      const { data, error } = await supabase.rpc('compute_news2', {
        p_center: profile.center_id, p_resp: n('rr'), p_spo2: n('spo2'), p_scale: row.spo2_scale,
        p_sbp: n('sbp'), p_pulse: n('pulse'), p_temp: Math.round(n('temp') * 10) / 10, p_cons: cons, p_o2: o2,
      })
      if (cancelled) return
      setPreview(error
        ? { key, status: 'error', data: null, error: error.code === 'SG002' ? 'No hay reglas NEWS2 aprobadas para este centro.' : 'No se pudo calcular el puntaje.' }
        : { key, status: 'ok', data, error: '' })
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready])

  const shown = ready && preview.key === key ? preview : null

  const setField = (k, raw) => {
    setVals((v) => ({ ...v, [k]: raw.replace(/[^0-9.,]/g, '') }))
    setConfirmed(false)
  }
  const onEnter = (i) => (e) => {
    if (e.key === 'Enter') { e.preventDefault(); refs.current[i + 1]?.focus() }
  }

  async function save(e) {
    e.preventDefault()
    if (!canSave) return
    setSaving(true)
    setSaveError('')
    const n = (k) => toNum(vals[k])
    const { data, error } = await supabase.from('vital_signs').insert({
      patient_id: patientId, resp_rate: n('rr'), spo2: n('spo2'), systolic_bp: n('sbp'), pulse: n('pulse'),
      temperature: Math.round(n('temp') * 10) / 10, consciousness: cons, supplemental_o2: o2,
      atypical_confirmed: atypical.length > 0 && confirmed,
    }).select('id, news2_total, news2_priority').single()

    if (error) { setSaving(false); setSaveError(saveMessage(error)); return }
    const { data: alert } = await supabase.from('alerts').select('alert_number, priority').eq('vital_sign_id', data.id).maybeSingle()
    setSaving(false)
    setResult({ ...data, alert, patient: row.patients.full_name })
    ward.reload()
  }

  function another() {
    setResult(null); setVals(EMPTY); setCons('alerta'); setO2(false); setConfirmed(false); setPatientId(''); setSaveError('')
  }

  if (result) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center" role="status">
        <p className="text-apagado">Control registrado para {result.patient}</p>
        <p className="mt-3 font-display text-6xl font-extrabold">{result.news2_total}</p>
        <div className="mt-3"><PriorityBadge priority={result.news2_priority} large /></div>
        {result.alert ? (
          <p className="mt-5 rounded-xl bg-red-50 p-4 text-left text-emergencia">
            <strong>Se generó la alerta n.º {result.alert.alert_number}.</strong> El sistema notificó al médico responsable y a tu servicio.
            Acúsala desde <Link to="/app/alertas" className="font-bold underline">Alertas</Link>.
          </p>
        ) : (
          <p className="mt-5 text-apagado">Este puntaje no genera alerta.</p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button onClick={another} className="rounded-lg bg-altiplano px-5 py-2.5 font-bold text-white hover:bg-altiplano-oscuro">Registrar otro paciente</button>
          <Link to="/app/tablero" className="rounded-lg border border-tinta/25 px-5 py-2.5 font-bold hover:bg-hielo">Volver al tablero</Link>
        </div>
      </div>
    )
  }

  const input = 'w-full rounded-xl border-2 bg-white px-4 py-3 text-2xl font-bold outline-none focus:border-altiplano'
  const tone = { ok: 'border-tinta/25', empty: 'border-tinta/25', atypical: 'border-ocre', impossible: 'border-emergencia', bad: 'border-emergencia' }

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Registrar signos vitales</h1>
      <p className="mt-1 text-apagado">Completa los cinco valores y la conciencia. Con Enter pasas al siguiente campo.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <form onSubmit={save} className="space-y-5 rounded-2xl bg-white p-5">
          <div>
            <label htmlFor="patient" className="block text-sm font-bold">Paciente</label>
            <select
              id="patient" value={patientId} autoFocus={!patientId}
              onChange={(e) => { setPatientId(e.target.value); setConfirmed(false) }}
              className="mt-1 w-full rounded-xl border-2 border-tinta/25 bg-white px-4 py-3 text-lg outline-none focus:border-altiplano"
            >
              <option value="">Elige un paciente…</option>
              {ward.rows.map((r) => (
                <option key={r.patient_id} value={r.patient_id}>{r.bed ?? 'Sin cama'}: {r.patients.full_name}</option>
              ))}
            </select>
            {row && (
              <p className="mt-2 text-sm text-apagado">
                {row.patients.code}, {age(row.patients.birth_date)} años.
                {row.spo2_scale === 2 && <strong className="text-tinta"> Usa la escala 2 de saturación, indicada por el médico.</strong>}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f, i) => (
              <div key={f.key}>
                <label htmlFor={f.key} className="block text-sm font-bold">{f.label} ({f.unit})</label>
                <input
                  id={f.key} ref={(el) => { refs.current[i] = el }} value={vals[f.key]} inputMode={f.mode}
                  autoComplete="off" onChange={(e) => setField(f.key, e.target.value)} onKeyDown={onEnter(i)}
                  aria-invalid={statuses[i] === 'impossible' || statuses[i] === 'bad'}
                  className={`mt-1 ${input} ${tone[statuses[i]]}`}
                />
                {statuses[i] === 'atypical' && <p className="mt-1 text-sm font-bold text-prio-media">Valor fuera de lo habitual.</p>}
                {statuses[i] === 'impossible' && <p className="mt-1 text-sm font-bold text-emergencia">Valor imposible. Revisa la lectura.</p>}
                {statuses[i] === 'bad' && <p className="mt-1 text-sm font-bold text-emergencia">{f.key === 'temp' ? 'Escribe un número, por ejemplo 36.8.' : 'Escribe un número entero.'}</p>}
              </div>
            ))}
          </div>

          <fieldset>
            <legend className="text-sm font-bold">Estado de conciencia</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CONSCIOUSNESS.map(([v, label]) => (
                <button key={v} type="button" aria-pressed={cons === v} onClick={() => { setCons(v); setConfirmed(false) }}
                  className={`rounded-xl border-2 px-4 py-2.5 font-bold ${cons === v ? 'border-tinta bg-tinta text-white' : 'border-tinta/25 hover:border-altiplano'}`}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-bold">¿Recibe oxígeno suplementario?</legend>
            <div className="mt-2 flex gap-2">
              {[[false, 'No, respira aire ambiente'], [true, 'Sí, con oxígeno']].map(([v, label]) => (
                <button key={String(v)} type="button" aria-pressed={o2 === v} onClick={() => { setO2(v); setConfirmed(false) }}
                  className={`rounded-xl border-2 px-4 py-2.5 font-bold ${o2 === v ? 'border-tinta bg-tinta text-white' : 'border-tinta/25 hover:border-altiplano'}`}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {atypical.length > 0 && (
            <label className="flex items-start gap-3 rounded-xl border-2 border-ocre bg-amber-50 p-4">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1 h-5 w-5" />
              <span>
                <strong>Lectura atípica:</strong> {atypical.map((f) => f.label.toLowerCase()).join(', ')}.
                Confirmo que revisé la medición y es correcta.
              </span>
            </label>
          )}

          {saveError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-bold text-emergencia">{saveError}</p>}

          <button type="submit" disabled={!canSave}
            className="w-full rounded-xl bg-altiplano px-5 py-3.5 text-lg font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
            {saving ? 'Guardando…' : 'Guardar control'}
          </button>
        </form>

        <aside className="h-fit rounded-2xl bg-white p-5 lg:sticky lg:top-6" aria-live="polite">
          <p className="font-display text-lg font-bold">Puntaje NEWS2</p>
          {!shown && <p className="mt-3 text-apagado">{ready ? 'Calculando…' : 'Completa los valores para ver el puntaje.'}</p>}
          {shown?.status === 'error' && <p className="mt-3 font-bold text-emergencia">{shown.error}</p>}
          {shown?.status === 'ok' && (
            <>
              <p className="mt-2 font-display text-6xl font-extrabold">{shown.data.total}</p>
              <div className="mt-2"><PriorityBadge priority={shown.data.priority} large /></div>
              <ul className="mt-4 divide-y divide-tinta/10">
                {Object.entries(shown.data.detalle).map(([k, v]) => (
                  <li key={k} className="flex justify-between py-1.5 text-sm">
                    <span>{PARAM_LABEL[k] ?? k}</span>
                    <span className={v.puntos >= 3 ? 'font-bold text-emergencia' : v.puntos > 0 ? 'font-bold' : 'text-apagado'}>{v.puntos}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-apagado">Reglas aplicadas: {shown.data.rule_name}. El cálculo lo hace el sistema; la decisión clínica es del profesional.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}