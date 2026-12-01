export const PRIORITY = {
  alta:       { label: 'Alta',       rank: 3, badge: 'bg-prio-alta text-white',      bar: 'border-prio-alta',      dot: 'bg-prio-alta' },
  media:      { label: 'Media',      rank: 2, badge: 'bg-prio-media text-white',     bar: 'border-prio-media',     dot: 'bg-prio-media' },
  baja_media: { label: 'Baja-media', rank: 1, badge: 'bg-prio-bajamedia text-tinta', bar: 'border-prio-bajamedia', dot: 'bg-prio-bajamedia' },
  baja:       { label: 'Baja',       rank: 0, badge: 'bg-prio-baja text-white',      bar: 'border-prio-baja',      dot: 'bg-prio-baja' },
}

export const STATUS_LABEL = {
  generada: 'Generada',
  notificada: 'Pendiente de acuse',
  acusada: 'Acusada',
  en_atencion: 'En atención',
  cerrada: 'Cerrada',
}

export const EVENT_LABEL = {
  generada: 'Generada', notificada: 'Notificada', acusada: 'Acusada', en_atencion: 'En atención',
  accion_registrada: 'Acción registrada', escalada: 'Escalada', cerrada: 'Cerrada', nota: 'Nota',
}

export const rank = (p) => PRIORITY[p]?.rank ?? -1
export const age = (birth) => Math.floor((Date.now() - new Date(birth).getTime()) / 31_557_600_000)

export function ago(iso, now = Date.now()) {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000))
  if (min < 1) return 'hace un momento'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60), m = min % 60
  if (h < 24) return m ? `hace ${h} h ${m} min` : `hace ${h} h`
  const d = Math.floor(h / 24)
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`
}

export function deadlineLabel(iso, now = Date.now()) {
  if (!iso) return null
  const min = Math.round((new Date(iso).getTime() - now) / 60_000)
  if (min >= 0) return { late: false, text: min === 0 ? 'el plazo vence ahora' : `el plazo de acuse vence en ${min} min` }
  return { late: true, text: `plazo de acuse vencido hace ${-min} min` }
}

export const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })