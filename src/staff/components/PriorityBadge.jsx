import { PRIORITY } from '../news2'

export default function PriorityBadge({ priority, score, large = false }) {
  const p = PRIORITY[priority]
  if (!p) return <span className="rounded-full bg-hielo px-2.5 py-1 text-sm font-bold text-apagado">Sin puntaje</span>
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 font-bold ${p.badge} ${large ? 'text-base' : 'text-sm'}`}>
      {p.label}{score != null ? ` (${score})` : ''}
    </span>
  )
}