import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../lib/api'

function Shell({ children, phone }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-xl px-4 py-4">
          <p className="text-sm font-semibold text-teal-700">Hospital del Norte</p>
          <h1 className="text-lg font-bold">Seguimiento posterior al alta</h1>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-xl px-4 pb-10 text-xs text-slate-500">
        Soy un asistente virtual, no un médico. Si siente que empeora o tiene una urgencia,{' '}
        {phone ? <>llame al <strong>{phone}</strong> o </> : null}acuda a Emergencias del hospital sin esperar.
      </footer>
    </div>
  )
}

const OFF = 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
const ON = 'border-teal-600 bg-teal-600 text-white'

function YesNo({ id, value, onChange }) {
  return (
    <div className="mt-3 flex gap-3" role="group" aria-labelledby={`${id}-label`}>
      {[['si', 'Sí'], ['no', 'No']].map(([v, label]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`flex-1 rounded-xl border-2 px-4 py-3 text-base font-semibold transition ${value === v ? ON : OFF}`}>
          {label}
        </button>
      ))}
    </div>
  )
}

function Choice({ id, options, value, onChange }) {
  return (
    <div className="mt-3 space-y-2" role="group" aria-labelledby={`${id}-label`}>
      {options.map((o) => {
        const on = value === o.value
        const tone = on ? (o.urgent ? 'border-red-700 bg-red-700 text-white' : ON) : OFF
        return (
          <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(o.value)}
            className={`w-full rounded-xl border-2 px-4 py-3 text-left text-base font-semibold transition ${tone}`}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function Scale({ id, value, onChange }) {
  return (
    <div className="mt-3" role="group" aria-labelledby={`${id}-label`}>
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-11">
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}
            className={`rounded-lg border-2 py-2 text-base font-semibold transition ${value === n ? ON : OFF}`}>
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500"><span>Sin dolor</span><span>El peor dolor</span></div>
    </div>
  )
}

// "SALIR": el paciente deja de recibir mensajes de seguimiento (en dos pasos para evitar toques por error)
function OptOut({ token, onDone }) {
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setBusy(true); setError('')
    try {
      const res = await api.post(`/public/followup/${token}/optout`, {}, { auth: false })
      onDone(res.message)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (step === 0) {
    return <button type="button" onClick={() => setStep(1)} className="mt-6 text-sm text-slate-500 underline hover:text-slate-700">No quiero recibir más mensajes</button>
  }
  return (
    <div className="mt-6 rounded-xl border border-slate-300 bg-white p-4 text-sm">
      <p className="font-semibold">¿Quiere dejar de recibir mensajes de seguimiento?</p>
      <p className="mt-1 text-slate-600">Su equipo de salud ya no le enviará este cuestionario. Si cambia de opinión, avise al hospital.</p>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={confirm} className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Guardando…' : 'Sí, dejar de recibir'}</button>
        <button type="button" onClick={() => setStep(0)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">Cancelar</button>
      </div>
    </div>
  )
}

export default function FollowupPage() {
  const { token } = useParams()
  const [state, setState] = useState({ status: 'loading' })   // loading | ready | error | done | optout
  const [answers, setAnswers] = useState({})
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.get(`/public/followup/${token}`, { auth: false })
      .then((d) => !cancelled && setState({ status: 'ready', questions: d.questionnaire.questions, phone: d.emergencyPhone ?? null }))
      .catch((e) => !cancelled && setState({ status: 'error', message: e.message }))
    return () => { cancelled = true }
  }, [token])

  const set = (id, v) => setAnswers((a) => ({ ...a, [id]: v }))

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setSubmitError('')
    try {
      const res = await api.post(`/public/followup/${token}`, { answers }, { auth: false })
      setState((s) => ({ ...s, status: 'done', message: res.message, urgent: res.urgent }))
    } catch (err) {
      setSubmitError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const optedOut = (message) => setState((s) => ({ ...s, status: 'optout', message }))

  if (state.status === 'loading') return <Shell><p className="text-slate-500">Cargando…</p></Shell>

  if (state.status === 'error') {
    return (
      <Shell>
        <div role="alert" className="rounded-xl bg-white p-5 shadow-sm">
          <p className="font-semibold text-slate-900">{state.message}</p>
          <p className="mt-2 text-sm text-slate-500">Si necesita ayuda, comuníquese directamente con el hospital.</p>
        </div>
      </Shell>
    )
  }

  if (state.status === 'optout') {
    return (
      <Shell phone={state.phone}>
        <div role="status" className="rounded-xl bg-white p-5 shadow-sm"><p className="font-semibold">{state.message}</p></div>
      </Shell>
    )
  }

  if (state.status === 'done') {
    return (
      <Shell phone={state.phone}>
        <div role="status" className={`rounded-xl p-5 ${state.urgent ? 'bg-red-50 text-red-800' : 'bg-teal-50 text-teal-900'}`}>
          <p className="text-lg font-bold">{state.urgent ? 'Importante' : 'Respuestas recibidas'}</p>
          <p className="mt-2">{state.message}</p>
        </div>
        <OptOut token={token} onDone={optedOut} />
      </Shell>
    )
  }

  // Preguntas visibles (algunas dependen de una respuesta anterior)
  const visible = state.questions.filter((q) => !q.showIf || answers[q.showIf.question] === String(q.showIf.equals))
  const canSubmit = visible.filter((q) => q.type !== 'text').every((q) => answers[q.id] !== undefined)
  const urgentPicked = state.questions.some((q) => q.type === 'choice' && q.options?.some((o) => o.urgent && answers[q.id] === o.value))

  return (
    <Shell phone={state.phone}>
      <p className="mb-5 text-slate-600">Responda para que su equipo de salud sepa cómo se encuentra. Toma menos de un minuto.</p>
      <form onSubmit={submit} className="space-y-6">
        {visible.map((q) => (
          <div key={q.id} className="rounded-xl bg-white p-4 shadow-sm">
            <p id={`${q.id}-label`} className="font-medium text-slate-900">{q.text}</p>
            {q.type === 'yesno' && <YesNo id={q.id} value={answers[q.id]} onChange={(v) => set(q.id, v)} />}
            {q.type === 'scale' && <Scale id={q.id} value={answers[q.id]} onChange={(v) => set(q.id, v)} />}
            {q.type === 'choice' && <Choice id={q.id} options={q.options ?? []} value={answers[q.id]} onChange={(v) => set(q.id, v)} />}
            {q.type === 'text' && (
              <textarea rows={3} maxLength={500} aria-labelledby={`${q.id}-label`}
                value={answers[q.id] ?? ''} onChange={(e) => set(q.id, e.target.value)}
                className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20" />
            )}
          </div>
        ))}

        {urgentPicked && (
          <div role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 p-4 text-red-900">
            <p className="text-lg font-bold">
              Llame AHORA a emergencias{state.phone ? <>: <a href={`tel:${state.phone.replace(/[^\d+]/g, '')}`} className="underline">{state.phone}</a></> : ''} o acuda al centro.
            </p>
            <p className="mt-1">No espere respuesta por este chat. Toque el botón de abajo para avisar también al personal de salud.</p>
          </div>
        )}

        {submitError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{submitError}</p>}

        <button type="submit" disabled={!canSubmit || busy}
          className={`w-full rounded-xl px-4 py-3 text-base font-semibold text-white disabled:opacity-50 ${urgentPicked ? 'bg-red-700 hover:bg-red-800' : 'bg-teal-600 hover:bg-teal-700'}`}>
          {busy ? 'Enviando…' : urgentPicked ? 'Avisar al personal de salud' : 'Enviar mis respuestas'}
        </button>
        {!canSubmit && <p className="text-center text-xs text-slate-500">Responda las preguntas con opciones para poder enviar.</p>}
      </form>
      <OptOut token={token} onDone={optedOut} />
    </Shell>
  )
}