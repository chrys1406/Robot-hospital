import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { useRealtimeRefresh } from '../useRealtimeRefresh'
import { age, fmtDateTime } from '../news2'

const EVIDENCE = ['Verbal', 'Firmado en papel']
const EMPTY = {
  full_name: '', birth_date: '', sex: '', national_id: '', phone: '', bed: '', doctor: '',
  consent_data: false, consent_followup: false, evidence: EVIDENCE[0],
}
const friendly = (e) => {
  if (e?.code === 'P0001' || e?.code === '42501') return e.message
  if (e?.code === '23505') return 'Ya existe un paciente con esos datos.'
  return 'No se pudo registrar al paciente. Revisa los datos e inténtalo de nuevo.'
}
const adultMax = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10) }

const field = 'mt-1 w-full rounded-xl border-2 border-tinta/25 px-3 py-2 outline-none focus:border-altiplano'
const label = 'text-sm font-bold'

export default function Patients() {
  const { profile } = useAuth()
  const [rows, setRows] = useState({ loading: true, error: '', items: [] })
  const [doctors, setDoctors] = useState([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)       // { id, name }

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('admissions')
      .select('id, bed, admitted_at, patients(id, code, full_name, birth_date, phone), profiles:responsible_doctor_id(full_name)')
      .is('discharged_at', null).order('admitted_at', { ascending: false })
    setRows(err ? { loading: false, error: 'No se pudo cargar la lista de pacientes.', items: [] } : { loading: false, error: '', items: data })
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['admissions', 'patients'], load)
  useEffect(() => {
    supabase.from('profiles').select('id, full_name, specialty').eq('role', 'medico').eq('is_active', true).order('full_name')
      .then(({ data }) => setDoctors(data ?? []))
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows.items
    return rows.items.filter((r) => r.patients.full_name.toLowerCase().includes(q) || r.patients.code.toLowerCase().includes(q))
  }, [rows.items, query])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(''); setDone(null)
    const { data, error: err } = await supabase.rpc('register_patient', {
      p_full_name: form.full_name,
      p_birth_date: form.birth_date || null,
      p_sex: form.sex || null,
      p_national_id: form.national_id || null,
      p_phone: form.phone || null,
      p_bed: form.bed || null,
      p_responsible_doctor: form.doctor || null,
      p_consent_data: form.consent_data,
      p_consent_followup: form.consent_followup,
      p_evidence: form.evidence,
    })
    setBusy(false)
    if (err) { setError(friendly(err)); return }
    setDone({ id: data, name: form.full_name.trim() })
    setForm(EMPTY)
    setOpen(false)
    load()
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Pacientes</h1>
          <p className="mt-1 max-w-prose text-apagado">
            Pacientes internados en {profile.services?.name ?? 'tu servicio'}. Aquí se registra el ingreso, con el consentimiento del paciente.
          </p>
        </div>
        {!open && (
          <button onClick={() => { setOpen(true); setDone(null) }} className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro">
            Registrar paciente
          </button>
        )}
      </div>

      {done && (
        <p role="status" className="mt-4 rounded-lg bg-white px-4 py-3 font-bold">
          {done.name} quedó registrado e ingresado.{' '}
          <Link to={`/app/paciente/${done.id}`} className="text-altiplano hover:underline">Ver expediente</Link>
        </p>
      )}

      {open && (
        <form onSubmit={submit} className="mt-6 space-y-5 rounded-2xl bg-white p-5" aria-labelledby="np">
          <h2 id="np" className="font-display text-2xl font-extrabold">Nuevo paciente</h2>
          <p className="text-sm text-apagado">Solo se admiten pacientes adultos (18 años o más).</p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="p-name" className={label}>Nombre completo</label>
              <input id="p-name" required value={form.full_name} onChange={set('full_name')} autoComplete="off" className={field} />
            </div>
            <div>
              <label htmlFor="p-birth" className={label}>Fecha de nacimiento</label>
              <input id="p-birth" type="date" required max={adultMax()} value={form.birth_date} onChange={set('birth_date')} className={field} />
            </div>
            <div>
              <label htmlFor="p-sex" className={label}>Sexo</label>
              <select id="p-sex" required value={form.sex} onChange={set('sex')} className={field}>
                <option value="">Elegir…</option><option value="F">Femenino</option><option value="M">Masculino</option><option value="O">Otro</option>
              </select>
            </div>
            <div>
              <label htmlFor="p-id" className={label}>Documento de identidad (opcional)</label>
              <input id="p-id" value={form.national_id} onChange={set('national_id')} autoComplete="off" className={field} />
            </div>
            <div>
              <label htmlFor="p-phone" className={label}>Teléfono (WhatsApp)</label>
              <input id="p-phone" inputMode="tel" placeholder="Ej.: 71234567" value={form.phone} onChange={set('phone')} className={field} />
            </div>
            <div>
              <label htmlFor="p-bed" className={label}>Cama</label>
              <input id="p-bed" value={form.bed} onChange={set('bed')} placeholder="Ej.: 12" className={field} />
            </div>
            <div>
              <label htmlFor="p-doc" className={label}>Médico responsable</label>
              <select id="p-doc" required value={form.doctor} onChange={set('doctor')} className={field}>
                <option value="">Elegir…</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.full_name}{d.specialty ? ` (${d.specialty})` : ''}</option>)}
              </select>
            </div>
          </div>

          <fieldset className="space-y-3 rounded-xl border border-tinta/15 p-4">
            <legend className="px-1 text-sm font-bold">Consentimiento del paciente</legend>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={form.consent_data} onChange={set('consent_data')} />
              <span><strong>Obligatorio.</strong> Acepta que el hospital trate sus datos de salud para su atención.</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={form.consent_followup} onChange={set('consent_followup')} />
              <span>Acepta recibir mensajes de seguimiento después del alta (necesita teléfono). Puede retirarlo cuando quiera.</span>
            </label>
            <div>
              <label htmlFor="p-ev" className="text-sm font-bold">¿Cómo dio su consentimiento?</label>
              <select id="p-ev" value={form.evidence} onChange={set('evidence')} className={`${field} sm:w-60`}>
                {EVIDENCE.map((o) => <option key={o}>{o}</option>)}
              </select>
            </div>
          </fieldset>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-bold text-emergencia">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy} className="rounded-xl bg-altiplano px-5 py-2.5 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">{busy ? 'Registrando…' : 'Registrar e ingresar'}</button>
            <button type="button" onClick={() => { setOpen(false); setError('') }} className="rounded-xl border border-tinta/25 px-5 py-2.5 font-bold hover:bg-hielo">Cancelar</button>
          </div>
        </form>
      )}

      <div className="mt-6">
        <label htmlFor="q" className="sr-only">Buscar paciente</label>
        <input id="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre o código"
          className="w-full max-w-sm rounded-xl border-2 border-tinta/25 px-3 py-2 outline-none focus:border-altiplano" />
      </div>

      {rows.loading && <p className="mt-6 text-apagado">Cargando…</p>}
      {rows.error && <p role="alert" className="mt-6 font-bold text-emergencia">{rows.error}</p>}
      {!rows.loading && !rows.error && filtered.length === 0 && (
        <p className="mt-6 rounded-2xl bg-white p-6 text-apagado">{query ? 'Ningún paciente coincide con la búsqueda.' : 'No hay pacientes internados en tu servicio.'}</p>
      )}

      <ul className="mt-4 space-y-3">
        {filtered.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
            <div>
              <Link to={`/app/paciente/${r.patients.id}`} className="text-lg font-bold hover:underline">{r.patients.full_name}</Link>
              <p className="text-sm text-apagado">
                {r.patients.code}, {age(r.patients.birth_date)} años{r.bed ? `, cama ${r.bed}` : ''}. Ingresó {fmtDateTime(r.admitted_at)}.
                {r.profiles?.full_name ? ` Responsable: ${r.profiles.full_name}.` : ''}
                {!r.patients.phone && <strong className="text-prio-media"> Sin teléfono.</strong>}
              </p>
            </div>
            <Link to={`/app/signos?paciente=${r.patients.id}`} className="rounded-lg border border-tinta/25 px-4 py-2 text-sm font-bold hover:bg-hielo">Registrar signos</Link>
          </li>
        ))}
      </ul>
    </div>
  )
}