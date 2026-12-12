import { useState } from 'react'
import { Link } from 'react-router-dom'
import PriorityBadge from './PriorityBadge'

const prio = (label) => (label ?? '').replace('-', '_')   // el backend manda "baja-media"; el sistema usa "baja_media"
const CITA = { programada: 'Programada', confirmada: 'Confirmada', atendida: 'Atendida', cancelada: 'Cancelada', no_asistio: 'No asistió' }
const CONS = { alerta: 'Alerta', confusion: 'Confusión', voz: 'Voz', dolor: 'Dolor', inconsciente: 'No responde' }
const DOC = { historia_clinica: 'Historia clínica', epicrisis: 'Epicrisis', laboratorio: 'Laboratorio', imagen: 'Imagen', indicaciones: 'Indicaciones', otro: 'Otro' }
const box = 'mt-2 rounded-xl border border-tinta/10 bg-white p-3 text-sm'

const mins = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`)
const Who = ({ p }) => (
  <Link to={`/app/paciente/${p.id}`} className="font-bold text-altiplano hover:underline">{p.nombre ?? p.codigo}</Link>
)

function Citas({ d }) {
  if (!d.items.length) return <p className={box}>No hay citas hoy.</p>
  return (
    <ul className={`${box} divide-y divide-tinta/10`}>
      {d.items.map((i, k) => (
        <li key={k} className="py-2 first:pt-0 last:pb-0">
          <p><span className="font-bold">{i.hora}</span> <Who p={i.paciente} /></p>
          <p className="text-apagado">{i.motivo}{i.servicio ? `, ${i.servicio}` : ''}. {CITA[i.estado] ?? i.estado}</p>
        </li>
      ))}
    </ul>
  )
}

function Alertas({ d }) {
  if (!d.items.length) return <p className={box}>No hay alertas abiertas.</p>
  return (
    <ul className={`${box} divide-y divide-tinta/10`}>
      {d.items.map((i, k) => (
        <li key={k} className="py-2 first:pt-0 last:pb-0">
          <p className="flex flex-wrap items-center gap-2"><PriorityBadge priority={prio(i.prioridad)} /> <Who p={i.paciente} /></p>
          <p className="text-apagado">Alerta n.º {i.numero}, {i.estado}, hace {mins(i.hace_min)}. {i.regla}</p>
        </li>
      ))}
    </ul>
  )
}

function Pacientes({ d }) {
  if (!d.items.length) return <p className={box}>No encontré pacientes con ese dato.</p>
  return (
    <ul className={`${box} divide-y divide-tinta/10`}>
      {d.items.map((i) => (
        <li key={i.id} className="py-2 first:pt-0 last:pb-0">
          <Who p={{ id: i.id, nombre: i.nombre }} /> <span className="text-apagado">{i.codigo}, {i.edad} años</span>
        </li>
      ))}
    </ul>
  )
}

function Estado({ d }) {
  const c = d.ultimoControl
  return (
    <div className={box}>
      <p className="text-base"><Who p={d.paciente} /> <span className="text-apagado">{d.paciente.codigo}, {d.edad} años</span></p>
      <p className="text-apagado">{d.servicio ?? 'Sin servicio'}{d.cama ? `, cama ${d.cama}` : ''}{d.alta ? ', dado de alta' : ''}</p>
      {c ? (
        <>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <PriorityBadge priority={prio(c.news2_prioridad)} score={c.news2_total} />
            <span className="text-apagado">control hace {mins(c.hace_min)}</span>
          </p>
          <p className="mt-1 text-apagado">
            FR {c.valores.fr}, SpO2 {c.valores.spo2} %, PAS {c.valores.pas}, pulso {c.valores.pulso}, temp {c.valores.temp} °C,
            {' '}{CONS[c.valores.conciencia] ?? c.valores.conciencia}{c.valores.o2_suplementario ? ', con oxígeno' : ''}
          </p>
        </>
      ) : <p className="mt-2 text-apagado">Sin controles registrados.</p>}
      {d.alertasAbiertas.length > 0 && (
        <ul className="mt-2 space-y-1">
          {d.alertasAbiertas.map((a) => (
            <li key={a.numero} className="font-bold text-emergencia">Alerta n.º {a.numero}: {a.prioridad}, {a.estado}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Historial({ d }) {
  return (
    <div className={box}>
      <p className="font-bold"><Who p={d.paciente} /></p>
      {d.documentos.length === 0 && <p className="text-apagado">No hay documentos.</p>}
      <div className="divide-y divide-tinta/10">
        {d.documentos.map((x) => (
          <details key={x.id} className="py-2">
            <summary className="cursor-pointer font-bold">{x.titulo} <span className="font-normal text-apagado">({DOC[x.tipo] ?? x.tipo}, {x.fecha})</span></summary>
            <p className="mt-1 whitespace-pre-line leading-relaxed">{x.texto}</p>
          </details>
        ))}
      </div>
    </div>
  )
}

// Tabla armada por el asistente (por ejemplo, datos leídos de una foto) para bajarla como Excel o PDF
function Tabla({ d }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  async function save(kind) {
    setBusy(kind)
    setErr('')
    try {
      const { downloadExcel, downloadPdf } = await import('../exportTable')
      await (kind === 'xlsx' ? downloadExcel(d) : downloadPdf(d))
    } catch {
      setErr('No se pudo crear el archivo. Inténtalo de nuevo.')
    } finally {
      setBusy('')
    }
  }

  const btn = 'rounded-lg border border-tinta/25 px-3 py-1.5 text-sm font-bold hover:bg-hielo disabled:opacity-50'
  return (
    <div className={box}>
      <p className="font-bold">{d.titulo}</p>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-tinta/10">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-hielo">
            <tr>{d.columnas.map((c, i) => <th key={i} className="px-2 py-1 font-bold">{c}</th>)}</tr>
          </thead>
          <tbody>
            {d.filas.map((f, i) => (
              <tr key={i} className="border-t border-tinta/10">{f.map((v, j) => <td key={j} className="px-2 py-1">{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={!!busy} onClick={() => save('xlsx')} className={btn}>{busy === 'xlsx' ? 'Creando…' : 'Descargar Excel'}</button>
        <button disabled={!!busy} onClick={() => save('pdf')} className={btn}>{busy === 'pdf' ? 'Creando…' : 'Descargar PDF'}</button>
      </div>
      {err && <p role="alert" className="mt-2 font-bold text-emergencia">{err}</p>}
    </div>
  )
}

const RENDER = { citas: Citas, alertas: Alertas, pacientes: Pacientes, estado: Estado, historial: Historial, tabla: Tabla }

export function Cards({ items }) {
  return items.map((d, i) => {
    const C = RENDER[d.kind]
    return C ? <C key={i} d={d} /> : null
  })
}

// Acciones que escriben: el médico las confirma con un botón (nada se ejecuta solo)
export function PendingActions({ items, onConfirm, onCancel }) {
  return items.map((p, i) => (
    <div key={i} className="mt-2 rounded-xl border-2 border-ocre bg-amber-50 p-3 text-sm">
      <p className="font-bold">Acción pendiente de tu confirmación</p>
      <p className="mt-1">{p.summary}</p>
      {p.status === 'idle' && (
        <div className="mt-3 flex gap-2">
          <button onClick={() => onConfirm(i)} className="rounded-lg bg-altiplano px-4 py-2 font-bold text-white hover:bg-altiplano-oscuro">Confirmar</button>
          <button onClick={() => onCancel(i)} className="rounded-lg border border-tinta/25 px-4 py-2 font-bold hover:bg-white">Cancelar</button>
        </div>
      )}
      {p.status === 'busy' && <p className="mt-3 font-bold">Procesando…</p>}
      {p.status === 'done' && <p className="mt-3 font-bold text-prio-baja">{p.message}</p>}
      {p.status === 'cancelled' && <p className="mt-3 text-apagado">Cancelado. No se hizo nada.</p>}
      {p.status === 'error' && <p role="alert" className="mt-3 font-bold text-emergencia">{p.message} Pídeme la acción de nuevo.</p>}
    </div>
  ))
}