import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNotifications } from '../useNotifications'
import { ago } from '../news2'

const target = (n) =>
  n.ref_type === 'alert' ? `/app/alertas?alerta=${n.ref_id}`
  : n.ref_type === 'followup_request' ? '/app/seguimiento'
  : n.ref_type === 'conversation' ? `/app/mensajes?c=${n.ref_id}`
  : null

export default function NotificationBell() {
  const { items, unread, markRead, markAllRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const onDoc = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); window.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true"
        aria-label={unread ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
        className="relative rounded-lg border border-white/30 px-3 py-2 text-sm font-bold text-white hover:bg-white/10"
      >
        Avisos
        {unread > 0 && (
          <span className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full bg-prio-alta px-1 text-xs font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[90vw] rounded-2xl border border-tinta/15 bg-white text-tinta shadow-xl">
          <div className="flex items-center justify-between border-b border-tinta/10 px-4 py-3">
            <p className="font-display font-bold">Avisos</p>
            <button onClick={markAllRead} className="text-sm font-bold text-altiplano hover:underline">Marcar todo como leído</button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-6 text-center text-apagado">No tienes avisos.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => { markRead(n.id); const to = target(n); setOpen(false); if (to) navigate(to) }}
                  className={`block w-full border-b border-tinta/5 px-4 py-3 text-left hover:bg-hielo ${n.read_at ? '' : 'bg-cielo/40'}`}
                >
                  <p className={`text-sm ${n.read_at ? '' : 'font-bold'}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-sm text-apagado">{n.body}</p>}
                  <p className="mt-1 text-xs text-apagado">{ago(n.created_at)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}