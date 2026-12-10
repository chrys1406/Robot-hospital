import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { api, ApiError } from '../../lib/api'
import { useAuth } from '../../auth/AuthProvider'
import { ROLE_LABEL } from '../nav'

const ROLES = ['medico', 'enfermeria', 'jefatura_enfermeria', 'calidad']
const NEEDS_SERVICE = ['enfermeria', 'jefatura_enfermeria']
const isWard = (s) => s.name.startsWith('Hospitalización')   // las salas de internación son los servicios de enfermería

function UserForm({ mode, user, services, onClose, onSaved }) {
  const editing = mode === 'edit'
  const [f, setF] = useState({
    email: '', fullName: '', role: user?.role ?? 'enfermeria', serviceId: user?.service_id ?? '', specialty: user?.specialty ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const needs = NEEDS_SERVICE.includes(f.role)
  const options = services.filter((s) => (needs ? isWard(s) : !isWard(s)))
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const field = 'mt-1 w-full rounded-xl border-2 border-tinta/25 bg-white px-3 py-2.5 outline-none focus:border-altiplano'

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const serviceId = f.role === 'calidad' ? null : f.serviceId || null
      const specialty = f.role === 'medico' ? f.specialty.trim() || null : null
      const result = editing
        ? await api.patch(`/admin/users/${user.id}`, { role: f.role, serviceId, specialty })
        : await api.post('/admin/users', {
            email: f.email.trim(), fullName: f.fullName.trim(), role: f.role,
            ...(serviceId ? { serviceId } : {}), ...(specialty ? { specialty } : {}),
          })
      onSaved(result)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/60 p-4" onMouseDown={onClose}>
      <form role="dialog" aria-modal="true" aria-labelledby="uf-title" onSubmit={submit}
        onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="uf-title" className="font-display text-xl font-extrabold">{editing ? `Editar a ${user.full_name}` : 'Nuevo usuario'}</h2>

        {!editing && (
          <>
            <label htmlFor="uf-name" className="mt-4 block text-sm font-bold">Nombre completo</label>
            <input id="uf-name" required minLength={3} value={f.fullName} onChange={(e) => set('fullName', e.target.value)} className={field} autoFocus />
            <label htmlFor="uf-mail" className="mt-4 block text-sm font-bold">Correo</label>
            <input id="uf-mail" type="email" required value={f.email} onChange={(e) => set('email', e.target.value)} className={field} />
          </>
        )}

        <label htmlFor="uf-role" className="mt-4 block text-sm font-bold">Rol</label>
        <select id="uf-role" value={f.role} onChange={(e) => setF((x) => ({ ...x, role: e.target.value, serviceId: '' }))} className={field}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>

        {f.role !== 'calidad' && (
          <>
            <label htmlFor="uf-svc" className="mt-4 block text-sm font-bold">{needs ? 'Sala de internación' : 'Servicio (opcional)'}</label>
            <select id="uf-svc" required={needs} value={f.serviceId} onChange={(e) => set('serviceId', e.target.value)} className={field}>
              <option value="">{needs ? 'Elige una sala…' : 'Sin servicio'}</option>
              {options.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </>
        )}

        {f.role === 'medico' && (
          <>
            <label htmlFor="uf-spec" className="mt-4 block text-sm font-bold">Especialidad</label>
            <input id="uf-spec" value={f.specialty} maxLength={80} onChange={(e) => set('specialty', e.target.value)} className={field} />
          </>
        )}

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-emergencia">{error}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-tinta/25 px-4 py-2.5 font-bold hover:bg-hielo">Cancelar</button>
          <button disabled={busy} className="flex-1 rounded-xl bg-altiplano px-4 py-2.5 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50">
            {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default function Users() {
  const { session } = useAuth()
  const me = session.user.id
  const [state, setState] = useState({ loading: true, error: '', users: [] })
  const [services, setServices] = useState([])
  const [form, setForm] = useState(null)
  const [secret, setSecret] = useState(null)
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      const d = await api.get('/admin/users')
      setState({ loading: false, error: '', users: d.users })
    } catch (e) {
      setState({ loading: false, error: e instanceof ApiError ? e.message : 'No se pudo cargar la lista.', users: [] })
    }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    supabase.from('services').select('id, name').order('name').then(({ data }) => setServices(data ?? []))
  }, [])

  async function toggle(u) {
    setBusy(u.id); setMsg('')
    try { await api.patch(`/admin/users/${u.id}`, { isActive: !u.is_active }); await load() }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'No se pudo cambiar el estado.') }
    finally { setBusy('') }
  }

  async function reset(u) {
    if (!window.confirm(`¿Restablecer la contraseña de ${u.full_name}? La actual dejará de funcionar.`)) return
    setBusy(u.id); setMsg('')
    try {
      const r = await api.post(`/admin/users/${u.id}/reset-password`)
      setCopied(false)
      setSecret({ title: 'Contraseña restablecida', who: u.full_name, email: u.email, password: r.temporaryPassword })
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'No se pudo restablecer.') }
    finally { setBusy('') }
  }

  function saved(result) {
    setForm(null)
    if (result.temporaryPassword) {
      setCopied(false)
      setSecret({ title: 'Usuario creado', who: result.user.fullName, email: result.user.email, password: result.temporaryPassword })
    } else setMsg('Cambios guardados.')
    load()
  }

  async function copy() {
    try { await navigator.clipboard.writeText(secret.password); setCopied(true) } catch { setMsg('No se pudo copiar. Selecciona la contraseña y cópiala a mano.') }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Usuarios</h1>
          <p className="mt-1 max-w-prose text-apagado">Altas, roles y accesos del personal. Cada cambio queda en la bitácora. Dirección no ve datos clínicos de pacientes.</p>
        </div>
        <button onClick={() => setForm({ mode: 'create' })} className="rounded-lg bg-altiplano px-5 py-2.5 font-bold text-white hover:bg-altiplano-oscuro">Nuevo usuario</button>
      </div>

      {msg && <p role="status" className="mt-4 rounded-lg bg-tinta px-4 py-2 font-bold text-white">{msg}</p>}
      {state.loading && <p className="mt-6 text-apagado">Cargando…</p>}
      {state.error && <p role="alert" className="mt-6 font-bold text-emergencia">{state.error}</p>}

      <div className="mt-6 overflow-x-auto rounded-2xl bg-white p-2">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="text-apagado">
            <tr>{['Nombre', 'Correo', 'Rol', 'Servicio', 'Estado', 'Acciones'].map((h) => <th key={h} className="px-3 py-3 font-bold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-tinta/10">
            {state.users.map((u) => {
              const locked = u.id === me || u.role === 'director'
              return (
                <tr key={u.id} className={u.is_active ? '' : 'text-apagado'}>
                  <td className="px-3 py-3 font-bold">{u.full_name}{u.id === me && <span className="font-normal text-apagado"> (tú)</span>}</td>
                  <td className="px-3">{u.email ?? '—'}</td>
                  <td className="px-3">{ROLE_LABEL[u.role]}</td>
                  <td className="px-3">{u.services?.name ?? '—'}</td>
                  <td className="px-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${u.is_active ? 'bg-green-50 text-prio-baja' : 'bg-hielo'}`}>{u.is_active ? 'Activo' : 'Desactivado'}</span></td>
                  <td className="px-3">
                    {locked ? <span className="text-xs text-apagado">No editable</span> : (
                      <span className="flex flex-wrap gap-x-3 gap-y-1">
                        <button onClick={() => setForm({ mode: 'edit', user: u })} className="font-bold text-altiplano hover:underline">Editar</button>
                        <button disabled={busy === u.id} onClick={() => toggle(u)} className="font-bold text-altiplano hover:underline disabled:opacity-50">{u.is_active ? 'Desactivar' : 'Activar'}</button>
                        <button disabled={busy === u.id} onClick={() => reset(u)} className="font-bold text-altiplano hover:underline disabled:opacity-50">Restablecer contraseña</button>
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {form && <UserForm mode={form.mode} user={form.user} services={services} onClose={() => setForm(null)} onSaved={saved} />}

      {secret && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="sec-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="sec-title" className="font-display text-xl font-extrabold">{secret.title}</h2>
            <p className="mt-1 text-apagado">{secret.who}{secret.email ? `, ${secret.email}` : ''}</p>
            <p className="mt-4 text-sm font-bold">Contraseña temporal</p>
            <p className="mt-1 select-all break-all rounded-lg bg-hielo p-3 font-mono text-lg">{secret.password}</p>
            <p className="mt-3 text-sm text-apagado">Entrégasela de forma segura. Solo se muestra ahora y deberá cambiarla en su primer ingreso.</p>
            <div className="mt-5 flex gap-3">
              <button onClick={copy} className="flex-1 rounded-xl border border-tinta/25 px-4 py-2.5 font-bold hover:bg-hielo">{copied ? 'Copiada' : 'Copiar'}</button>
              <button onClick={() => setSecret(null)} className="flex-1 rounded-xl bg-altiplano px-4 py-2.5 font-bold text-white hover:bg-altiplano-oscuro">Listo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}