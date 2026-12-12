import { useCallback, useEffect, useRef, useState } from 'react'
import { useMatch } from 'react-router-dom'
import { AssistantRobot, ChatBar, useAssistant, useRobotMood } from '../../modules/assistant'
import { api, ApiError } from '../../lib/api'
import { Cards, PendingActions } from './AssistantCards'
import { compressImage } from '../imageUtils'

const QUICK = [
  { label: 'Mis citas de hoy', ask: '¿Qué citas tengo hoy?' },
  { label: 'Mis alertas abiertas', ask: '¿Tengo alertas abiertas?' },
]

const IMAGE_TTL = 15 * 60_000                                   // la foto sigue "en la conversación" 15 minutos
const NO_INSTRUCTION = 'Foto enviada sin instrucciones.'      // el asistente responde resumiendo y preguntando qué hacer

export default function AssistantDock() {
  const [open, setOpen] = useState(false)
  const [typing, setTyping] = useState(false)
  const [notice, setNotice] = useState('')
  const [turns, setTurns] = useState([])
  const [focus, setFocus] = useState(null)
  const robotRef = useRef(null)
  const endRef = useRef(null)
  const history = useRef([])
  const focusRef = useRef(null)
  const pageFocusRef = useRef(null)
  const seq = useRef(0)
  const noticeTimer = useRef(0)
  const imageRef = useRef(null)                // foto activa de la conversación (se reenvía mientras siga vigente)
  const [hasImage, setHasImage] = useState(false)

  // Si el médico está viendo el expediente de un paciente, "él" es ese paciente
  const onPatientPage = useMatch('/app/paciente/:id')
  useEffect(() => { pageFocusRef.current = onPatientPage?.params.id ?? null })
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  const respond = useCallback(async (input) => {
    const message = (typeof input === 'string' ? input : '').trim().slice(0, 1000)
    if (!message) return ''
    let image = imageRef.current
    if (image && Date.now() - image.t > IMAGE_TTL) { image = null; imageRef.current = null; setHasImage(false) }
    const showThumb = !!image && !image.shown
    if (image) image.shown = true
    const n = ++seq.current
    setTurns((t) => [...t, { id: `u${n}`, role: 'user', text: message === NO_INSTRUCTION ? '' : message, imageUrl: showThumb ? image.url : undefined }])
    try {
      const r = await api.post('/assistant/chat', {
        message,
        history: history.current,
        focusPatientId: pageFocusRef.current ?? focusRef.current?.id ?? null,
        ...(image && { image: { mime: image.mime, data: image.data } }),
      })
      history.current = [
        ...history.current,
        { role: 'user', text: message },
        { role: 'assistant', text: r.reply.slice(0, 1500) },
      ].slice(-10)
      focusRef.current = r.focus ?? focusRef.current
      setFocus(focusRef.current)
      setTurns((t) => [...t, {
        id: `a${n}`, role: 'assistant', text: r.reply, display: r.display ?? [],
        pending: (r.pending ?? []).map((p) => ({ ...p, status: 'idle' })),
      }])
      return r.reply
    } catch (e) {
      const text = e instanceof ApiError ? e.message : 'No pude procesar eso. Inténtalo de nuevo.'
      setTurns((t) => [...t, { id: `e${n}`, role: 'assistant', text, error: true, display: [], pending: [] }])
      return text
    }
  }, [])

  const transcribe = useCallback(async (blob) => {
    const form = new FormData()
    form.append('audio', blob, 'audio.webm')
    const { text } = await api.upload('/assistant/transcribe', form)
    return text
  }, [])

  const assistant = useAssistant({ autoSpeak: true, transcribe, respond })
  const { robotState, thinking } = useRobotMood({ assistant, typing, robotRef })
  const busy = thinking || assistant.phase === 'hablando'

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [turns, open])
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const clearImage = () => { imageRef.current = null; setHasImage(false) }

  function close() {
    assistant.stop()
    clearImage()
    setOpen(false)
  }

  const showNotice = (msg) => {
    clearTimeout(noticeTimer.current)
    setNotice(msg)
    noticeTimer.current = setTimeout(() => setNotice(''), 5000)
  }
  const handleSend = async ({ text, photo }) => {
    if (!photo) {
      if (text) assistant.sendText(text)
      return
    }
    try {
      imageRef.current = { ...(await compressImage(photo)), t: Date.now(), shown: false }
      setHasImage(true)
    } catch {
      showNotice('No se pudo leer la foto. Prueba con una imagen JPG o PNG.')
      return
    }
    assistant.sendText(text || NO_INSTRUCTION)
  }

  const patchPending = (turnId, index, patch) =>
    setTurns((t) => t.map((x) => (x.id !== turnId ? x : { ...x, pending: x.pending.map((p, i) => (i === index ? { ...p, ...patch } : p)) })))

  async function confirm(turn, index) {
    patchPending(turn.id, index, { status: 'busy' })
    try {
      const r = await api.post('/assistant/confirm', { token: turn.pending[index].token })
      patchPending(turn.id, index, { status: 'done', message: r.message })
      assistant.say(r.message)
    } catch (e) {
      patchPending(turn.id, index, { status: 'error', message: e instanceof ApiError ? e.message : 'No se pudo completar la acción.' })
    }
  }

  const status = robotState === 'escuchando' ? 'Te escucho…' : thinking ? 'Pensando…' : robotState === 'hablando' ? 'Hablando…' : ''

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-altiplano px-5 py-3 font-bold text-white shadow-xl hover:bg-altiplano-oscuro">
        <span aria-hidden>✚</span> Mi asistente
      </button>
    )
  }

  return (
    <aside aria-label="Asistente del médico" className="fixed inset-y-0 right-0 z-40 flex w-full flex-col bg-hielo shadow-2xl sm:w-[26rem]">
      <header className="flex items-start justify-between gap-3 bg-tinta px-4 py-3 text-white">
        <div>
          <h2 className="font-display text-lg font-extrabold leading-tight">Mi asistente</h2>
          <p className="text-xs text-white/80">Consulta tus citas, alertas y pacientes. Lo que escribe algo pide tu confirmación.</p>
        </div>
        <button onClick={close} className="rounded-lg border border-white/30 px-3 py-1.5 text-sm font-bold hover:bg-white/10">Cerrar</button>
      </header>

      <div className="relative h-44 shrink-0 bg-cielo">
        <div className="absolute inset-0"><AssistantRobot ref={robotRef} state={robotState} /></div>
        {status && <p className="absolute bottom-2 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold" role="status">{status}</p>}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3" aria-live="polite">
        {turns.length === 0 && (
          <div className="rounded-xl bg-white p-4 text-sm">
            <p className="font-bold">¿En qué te ayudo?</p>
            <p className="mt-1 text-apagado">Por ejemplo: «¿Qué citas tengo hoy?», «¿Cómo está Rosa Choque?», «Léeme el historial de Edgar» o «Compárteselo al doctor Carlos». Puedes hablarme con el micrófono o adjuntar una foto.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button key={q.label} disabled={busy} onClick={() => assistant.sendText(q.ask)}
                  className="rounded-full border-2 border-tinta/20 px-3 py-1.5 text-sm font-bold hover:border-altiplano hover:text-altiplano disabled:opacity-50">{q.label}</button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t) => t.role === 'user' ? (
          <div key={t.id} className="flex flex-col items-end gap-1">
            {t.imageUrl && <img src={t.imageUrl} alt="Foto enviada" className="max-h-40 max-w-[85%] rounded-xl object-cover" />}
            {t.text && <p className="max-w-[85%] rounded-2xl bg-altiplano px-4 py-2 text-white">{t.text}</p>}
          </div>
        ) : (
          <div key={t.id}>
            <p className={`max-w-[92%] rounded-2xl bg-white px-4 py-2 ${t.error ? 'font-bold text-emergencia' : ''}`}>{t.text}</p>
            <Cards items={t.display} />
            <PendingActions items={t.pending} onConfirm={(i) => confirm(t, i)} onCancel={(i) => patchPending(t.id, i, { status: 'cancelled' })} />
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="border-t border-tinta/10 bg-white p-3">
        {focus && !onPatientPage && (
          <p className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-hielo px-3 py-1.5 text-sm">
            <span className="truncate">Hablamos de <strong>{focus.name}</strong></span>
            <button onClick={() => { focusRef.current = null; setFocus(null) }} className="shrink-0 font-bold text-altiplano hover:underline">Quitar</button>
          </p>
        )}
        {hasImage && (
          <p className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-hielo px-3 py-1.5 text-sm">
            <span className="truncate">Foto en la conversación (se quita sola a los 15 min)</span>
            <button onClick={clearImage} className="shrink-0 font-bold text-altiplano hover:underline">Quitar</button>
          </p>
        )}
        {assistant.error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-bold text-emergencia">{assistant.error}</p>}
        {notice && <p role="status" className="mb-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800">{notice}</p>}
        <ChatBar
          onSend={handleSend}
          onToggleRecord={assistant.listen}
          isRecording={assistant.isRecording}
          micSupported={assistant.supported}
          busy={busy}
          onTypingChange={setTyping}
        />
      </div>
    </aside>
  )
}