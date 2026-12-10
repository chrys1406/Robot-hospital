import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'

const friendly = (e) => (e.code === '42501' || e.code === 'P0001' ? e.message : 'No se pudo compartir. Inténtalo de nuevo.')

export default function ShareDialog({ patient, onClose, onDone }) {
  const { session } = useAuth()
  const [doctors, setDoctors] = useState([])
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('profiles').select('id, full_name, specialty')
      .eq('role', 'medico').eq('is_active', true).neq('id', session.user.id).order('full_name')
      .then(({ data }) => setDoctors(data ?? []))
  }, [session.user.id])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error: err } = await supabase.rpc('share_record', {
      p_patient: patient.id, p_with: to, p_reason: reason.trim() || null, p_via_assistant: false, p_expires_at: null,
    })
    setBusy(false)
    if (err) { setError(friendly(err)); return }
    const name = doctors.find((d) => d.id === to)?.full_name
    onDone(`Historial compartido con ${name}. Se le avisó en mensajes.`)
  }

  const field = 'mt-1 w-full rounded-xl border-2 border-tinta/25 bg-white px-3 py-2.5 outline-none focus:border-altiplano'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/60 p-4" onMouseDown={onClose}>
      <form role="dialog" aria-modal="true" aria-labelledby="share-title" onSubmit={submit}
        onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="share-title" className="font-display text-xl font-extrabold">Compartir historial</h2>
        <p className="mt-1 text-sm text-apagado">
          {patient.full_name} ({patient.code}). El otro médico podrá ver su expediente hasta que le quites el acceso.
          Queda registrado en la bitácora.
        </p>

        <label htmlFor="share-to" className="mt-4 block text-sm font-bold">Compartir con</label>
        <select id="share-to" value={to} onChange={(e) => setTo(e.target.value)} className={field} required autoFocus>
          <option value="">Elige un médico…</option>
          {doctors.map((d) => <option key={d.id} value={d.id}>{d.full_name}{d.specialty ? `, ${d.specialty}` : ''}</option>)}
        </select>

        <label htmlFor="share-reason" className="mt-4 block text-sm font-bold">Motivo (opcional)</label>
        <input id="share-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200}
          placeholder="Por ejemplo: interconsulta" className={field} />

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-emergencia">{error}</p>}

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-tinta/25 px-4 py-2.5 font-bold hover:bg-hielo">Cancelar</button>
          <button type="submit" disabled={!to || busy} className="flex-1 rounded-xl bg-altiplano px-4 py-2.5 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
            {busy ? 'Compartiendo…' : 'Compartir'}
          </button>
        </div>
      </form>
    </div>
  )
}