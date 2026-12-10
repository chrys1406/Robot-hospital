import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { useMessages } from '../useMessages'
import { ago, fmtDateTime } from '../news2'
import { ROLE_LABEL } from '../nav'

export default function Messages() {
  const { session } = useAuth()
  const uid = session.user.id
  const { loading, error, convs, reload } = useMessages()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('c')
  const selected = convs.find((c) => c.id === selectedId) ?? null

  const [colleagues, setColleagues] = useState([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState('')
  const bottom = useRef(null)
  const marking = useRef(false)

  useEffect(() => {
    supabase.from('profiles').select('id, full_name, role, specialty')
      .eq('is_active', true).in('role', ['medico', 'enfermeria', 'jefatura_enfermeria']).neq('id', uid).order('full_name')
      .then(({ data }) => setColleagues(data ?? []))
  }, [uid])

  // Al abrir una conversación con mensajes nuevos, se marca como leída
  useEffect(() => {
    if (!selected || selected.unread === 0 || marking.current) return
    marking.current = true
    const at = new Date().toISOString()
    supabase.from('conversation_members').update({ last_read_at: at })
      .eq('conversation_id', selected.id).eq('profile_id', uid)
      .then(() => supabase.from('notifications').update({ read_at: at })
        .eq('ref_type', 'conversation').eq('ref_id', selected.id).is('read_at', null))
      .then(() => reload())
      .finally(() => { marking.current = false })
  }, [selected, uid, reload])

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }) }, [selected?.messages.length, selectedId])

  async function start(otherId) {
    if (!otherId) return
    setErr('')
    const { data, error: e } = await supabase.rpc('get_or_create_direct_conversation', { p_other: otherId })
    if (e) { setErr('No se pudo abrir la conversación.'); return }
    await reload()
    setParams({ c: data })
  }

  async function send(e) {
    e?.preventDefault()
    const body = draft.trim()
    if (!body || !selected || sending) return
    setSending(true); setErr('')
    const { error: e2 } = await supabase.rpc('send_message', { p_conversation: selected.id, p_body: body })
    setSending(false)
    if (e2) { setErr('No se pudo enviar el mensaje. Inténtalo de nuevo.'); return }
    setDraft('')
    reload()
  }

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Mensajes</h1>
      <p className="mt-1 text-apagado">Comunicación entre el personal del hospital. Los mensajes no se pueden editar ni borrar.</p>

      <div className="mt-6 grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className={selected ? 'hidden lg:block' : ''}>
          <label htmlFor="new-conv" className="block text-sm font-bold">Nueva conversación</label>
          <select id="new-conv" value="" onChange={(e) => start(e.target.value)}
            className="mt-1 w-full rounded-xl border-2 border-tinta/25 bg-white px-3 py-2.5 outline-none focus:border-altiplano">
            <option value="">Escribir a…</option>
            {colleagues.map((c) => <option key={c.id} value={c.id}>{c.full_name}, {ROLE_LABEL[c.role]}</option>)}
          </select>

          {loading && <p className="mt-4 text-apagado">Cargando…</p>}
          {error && <p role="alert" className="mt-4 font-bold text-emergencia">{error}</p>}
          {!loading && !error && convs.length === 0 && <p className="mt-4 rounded-xl bg-white p-4 text-apagado">Aún no tienes conversaciones.</p>}

          <ul className="mt-4 space-y-2">
            {convs.map((c) => (
              <li key={c.id}>
                <button onClick={() => setParams({ c: c.id })} aria-current={c.id === selectedId}
                  className={`block w-full rounded-xl border-2 bg-white p-3 text-left hover:border-altiplano ${c.id === selectedId ? 'border-altiplano' : 'border-transparent'}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className={c.unread ? 'font-extrabold' : 'font-bold'}>{c.name}</span>
                    {c.unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-prio-alta px-1.5 text-xs font-bold text-white">{c.unread}</span>}
                  </span>
                  {c.role && <span className="block text-xs text-apagado">{ROLE_LABEL[c.role]}</span>}
                  {c.last && (
                    <span className="mt-1 block truncate text-sm text-apagado">
                      {c.last.sender_id === uid ? 'Tú: ' : ''}{c.last.body}
                    </span>
                  )}
                  {c.last && <span className="block text-xs text-apagado">{ago(c.last.created_at)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className={`flex min-h-[28rem] flex-col rounded-2xl bg-white ${selected ? '' : 'hidden lg:flex'}`} aria-label="Conversación">
          {!selected ? (
            <p className="m-auto p-6 text-apagado">Elige una conversación o empieza una nueva.</p>
          ) : (
            <>
              <header className="flex items-center gap-3 border-b border-tinta/10 px-4 py-3">
                <button onClick={() => setParams({})} className="text-sm font-bold text-altiplano hover:underline lg:hidden">Volver</button>
                <div>
                  <h2 className="font-display text-lg font-extrabold leading-tight">{selected.name}</h2>
                  {selected.role && <p className="text-xs text-apagado">{ROLE_LABEL[selected.role]}</p>}
                </div>
              </header>

              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" style={{ maxHeight: '60svh' }} aria-live="polite">
                {selected.messages.length === 0 && <p className="text-apagado">Todavía no hay mensajes. Escribe el primero.</p>}
                {selected.messages.map((m) => {
                  const mine = m.sender_id === uid
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${mine ? 'bg-altiplano text-white' : 'bg-hielo'}`}>
                        {m.record_share_id && <p className={`text-xs font-bold ${mine ? 'text-white/90' : 'text-altiplano'}`}>Historial compartido</p>}
                        <p className="whitespace-pre-line">{m.body}</p>
                        {m.patient_id && (
                          <Link to={`/app/paciente/${m.patient_id}`} className={`mt-1 inline-block text-sm font-bold underline ${mine ? 'text-white' : 'text-altiplano'}`}>
                            Ver expediente del paciente
                          </Link>
                        )}
                        <p className={`mt-1 text-xs ${mine ? 'text-white/80' : 'text-apagado'}`}>
                          {fmtDateTime(m.created_at)}{m.via_assistant ? ', enviado desde el asistente' : ''}
                        </p>
                      </div>
                    </div>
                  )
                })}
                <div ref={bottom} />
              </div>

              <form onSubmit={send} className="border-t border-tinta/10 p-3">
                {err && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-bold text-emergencia">{err}</p>}
                <div className="flex items-end gap-2">
                  <label htmlFor="msg" className="sr-only">Mensaje</label>
                  <textarea id="msg" rows={2} value={draft} maxLength={1000} onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e) }}
                    placeholder="Escribe un mensaje. Enter envía, Mayús + Enter hace un salto de línea."
                    className="flex-1 resize-none rounded-xl border-2 border-tinta/25 px-3 py-2 outline-none focus:border-altiplano" />
                  <button disabled={!draft.trim() || sending}
                    className="rounded-xl bg-altiplano px-5 py-3 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
                    {sending ? 'Enviando…' : 'Enviar'}
                  </button>
                </div>
                <p className="mt-1 text-xs text-apagado">No incluyas datos personales innecesarios: usa el código del paciente.</p>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  )
}