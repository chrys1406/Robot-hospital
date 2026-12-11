import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fmtDateTime } from '../news2'
import { ROLE_LABEL } from '../nav'

const PAGE = 25
const GROUPS = [
  ['', 'Todas las acciones'], ['alerta.%', 'Alertas'], ['paciente.%', 'Pacientes (consulta, registro y alta)'],
  ['historial.%', 'Historial clínico (consulta y compartir)'], ['asistente.%', 'Asistente'], ['mensaje.%', 'Mensajes'],
  ['usuario.%', 'Usuarios'], ['seguimiento.%', 'Seguimiento'], ['consentimiento.%', 'Consentimientos'],, ['reglas.%', 'Reglas clínicas'],
]
const LABEL = {
  'alerta.generada': 'Alerta generada', 'alerta.acusada': 'Alerta acusada', 'alerta.en_atencion': 'Alerta en atención',
  'alerta.accion': 'Acción registrada en una alerta', 'alerta.cerrada': 'Alerta cerrada', 'alerta.escalada': 'Alerta escalada',
  'paciente.consultado': 'Expediente consultado', 'paciente.registrado': 'Paciente registrado', 'paciente.alta': 'Paciente dado de alta',
  'paciente.telefono': 'Teléfono del paciente actualizado', 'consentimiento.otorgado': 'Consentimiento registrado', 'consentimiento.retirado': 'Consentimiento retirado', 'historial.consultado': 'Historial clínico consultado',
  'historial.compartido': 'Historial compartido', 'historial.revocado': 'Acceso al historial quitado',
  'documento.creado': 'Documento clínico creado', 'mensaje.via_asistente': 'Mensaje enviado desde el asistente',
  'asistente.consulta': 'Consulta al asistente', 'reglas.aprobadas': 'Reglas NEWS2 aprobadas',
  'cuestionario.aprobado': 'Cuestionario aprobado', 'usuario.creado': 'Usuario creado', 'usuario.modificado': 'Usuario modificado',
  'usuario.contrasena_restablecida': 'Contraseña restablecida', 'seguimiento.enlace_creado': 'Enlace de seguimiento creado',
  'seguimiento.enlace_renovado': 'Enlace de seguimiento renovado', 'auditoria.exportada': 'Bitácora exportada',
}

const detailText = (d) =>
  Object.entries(d ?? {}).map(([k, v]) => `${k}: ${v !== null && typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ')
const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

export default function Audit() {
  const [group, setGroup] = useState('')
  const [viaOnly, setViaOnly] = useState(false)
  const [since, setSince] = useState('')
  const [until, setUntil] = useState('')
  const [page, setPage] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', rows: [], total: 0 })
  const [people, setPeople] = useState({})
  const [integrity, setIntegrity] = useState(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    supabase.from('profiles').select('id, full_name').then(({ data }) => setPeople(Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name]))))
  }, [])

  const load = useCallback(async () => {
    let q = supabase.from('audit_log')
      .select('id, created_at, actor_id, actor_role, action, detail, via_assistant', { count: 'exact' })
      .order('id', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
    if (group) q = q.like('action', group)
    if (viaOnly) q = q.eq('via_assistant', true)
    if (since) q = q.gte('created_at', new Date(`${since}T00:00:00-04:00`).toISOString())   // hora de La Paz (UTC-4)
    if (until) q = q.lt('created_at', new Date(`${until}T23:59:59.999-04:00`).toISOString())
    const { data, count, error } = await q
    setState(error ? { loading: false, error: 'No se pudo cargar la bitácora.', rows: [], total: 0 } : { loading: false, error: '', rows: data, total: count ?? 0 })
  }, [group, viaOnly, since, until, page])
  useEffect(() => { load() }, [load])

  const change = (setter) => (v) => { setter(v); setPage(0) }

  async function verify() {
    setChecking(true)
    const { data, error } = await supabase.rpc('verify_audit_chain')
    setChecking(false)
    setIntegrity(error ? { at: new Date(), failed: true, error: true } : { at: new Date(), failed: data !== null, id: data })
  }

  async function exportCsv() {
    const head = ['Fecha', 'Persona', 'Rol', 'Acción', 'Vía asistente', 'Detalle']
    const lines = state.rows.map((r) => [fmtDateTime(r.created_at), people[r.actor_id] ?? 'Sistema', ROLE_LABEL[r.actor_role] ?? '', LABEL[r.action] ?? r.action, r.via_assistant ? 'Sí' : 'No', detailText(r.detail)].map(esc).join(','))
    const blob = new Blob(['\ufeff' + [head.map(esc).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'bitacora.csv'; a.click()
    URL.revokeObjectURL(url)
    await supabase.rpc('log_audit', { p_action: 'auditoria.exportada', p_detail: { filas: state.rows.length } })
  }

  const pages = Math.max(1, Math.ceil(state.total / PAGE))
  const field = 'mt-1 rounded-xl border-2 border-tinta/25 bg-white px-3 py-2 outline-none focus:border-altiplano'

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Auditoría</h1>
      <p className="mt-1 max-w-prose text-apagado">Bitácora de accesos y acciones. No se puede editar ni borrar, y cada registro queda encadenado al anterior.</p>

      <section className="mt-6 rounded-2xl bg-white p-5" aria-labelledby="integ">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="integ" className="font-display text-xl font-extrabold">Integridad de la bitácora</h2>
            {!integrity && <p className="text-sm text-apagado">Comprueba que ningún registro fue alterado.</p>}
            {integrity && !integrity.failed && <p role="status" className="font-bold text-prio-baja">Cadena íntegra: ningún registro fue alterado. Verificado a las {integrity.at.toLocaleTimeString('es-BO', { timeZone: 'America/La_Paz', hour: '2-digit', minute: '2-digit' })}.</p>}
            {integrity?.failed && <p role="alert" className="font-bold text-emergencia">{integrity.error ? 'No se pudo verificar.' : `Se detectó una alteración en el registro n.º ${integrity.id}.`}</p>}
          </div>
          <button onClick={verify} disabled={checking} className="rounded-lg bg-altiplano px-5 py-2.5 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">{checking ? 'Verificando…' : 'Verificar integridad'}</button>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div><label htmlFor="a-g" className="block text-sm font-bold">Tipo de acción</label>
          <select id="a-g" value={group} onChange={(e) => change(setGroup)(e.target.value)} className={field}>{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div><label htmlFor="a-s" className="block text-sm font-bold">Desde</label><input id="a-s" type="date" value={since} onChange={(e) => change(setSince)(e.target.value)} className={field} /></div>
        <div><label htmlFor="a-u" className="block text-sm font-bold">Hasta</label><input id="a-u" type="date" value={until} onChange={(e) => change(setUntil)(e.target.value)} className={field} /></div>
        <label className="flex items-center gap-2 pb-2.5 font-bold"><input type="checkbox" checked={viaOnly} onChange={(e) => change(setViaOnly)(e.target.checked)} className="h-5 w-5" />Solo desde el asistente</label>
        <button onClick={exportCsv} disabled={!state.rows.length} className="ml-auto rounded-lg border border-tinta/25 px-4 py-2.5 font-bold hover:bg-white disabled:opacity-50">Descargar esta página (CSV)</button>
      </div>

      {state.error && <p role="alert" className="mt-4 font-bold text-emergencia">{state.error}</p>}
      <div className="mt-4 overflow-x-auto rounded-2xl bg-white p-2">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="text-apagado"><tr>{['Fecha', 'Persona', 'Acción', 'Detalle'].map((h) => <th key={h} className="px-3 py-3 font-bold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-tinta/10">
            {state.loading && <tr><td className="px-3 py-4 text-apagado" colSpan={4}>Cargando…</td></tr>}
            {!state.loading && state.rows.length === 0 && <tr><td className="px-3 py-4 text-apagado" colSpan={4}>No hay registros con estos filtros.</td></tr>}
            {state.rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-3 py-3">{fmtDateTime(r.created_at)}</td>
                <td className="px-3">{people[r.actor_id] ?? 'Sistema'}<span className="block text-xs text-apagado">{ROLE_LABEL[r.actor_role] ?? ''}</span></td>
                <td className="px-3 font-bold">{LABEL[r.action] ?? r.action}{r.via_assistant && <span className="ml-2 rounded-full bg-cielo px-2 py-0.5 text-xs font-bold text-altiplano-oscuro">vía asistente</span>}</td>
                <td className="px-3 text-apagado">{detailText(r.detail)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-apagado">{state.total} registros, página {page + 1} de {pages}</p>
        <div className="flex gap-2">
          <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-tinta/25 px-4 py-2 font-bold hover:bg-white disabled:opacity-40">Anterior</button>
          <button disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-tinta/25 px-4 py-2 font-bold hover:bg-white disabled:opacity-40">Siguiente</button>
        </div>
      </div>
    </div>
  )
}