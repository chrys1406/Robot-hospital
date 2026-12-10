import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export default function ChangePassword() {
  const { signOut } = useAuth()
  const [pass, setPass] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (pass.length < 10 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) { setError('Usa al menos 10 caracteres, con letras y números.'); return }
    if (pass !== again) { setError('Las contraseñas no coinciden.'); return }
    setBusy(true); setError('')
    const { error: err } = await supabase.auth.updateUser({ password: pass, data: { must_change_password: false } })
    if (err) {
      setBusy(false)
      setError(/same|different/i.test(err.message) ? 'La contraseña nueva debe ser distinta de la temporal.' : 'No se pudo cambiar la contraseña. Inténtalo de nuevo.')
      return
    }
    await supabase.auth.refreshSession()   // actualiza la sesión y entra al panel
    setBusy(false)
  }

  const field = 'mt-1 w-full rounded-xl border-2 border-tinta/25 bg-white px-4 py-3 text-lg outline-none focus:border-altiplano'
  return (
    <div className="grid min-h-svh place-items-center bg-hielo p-4 text-tinta">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow">
        <h1 className="font-display text-2xl font-extrabold">Crea tu contraseña</h1>
        <p className="mt-1 text-apagado">Estás usando una contraseña temporal. Elige una propia para continuar.</p>
        <label htmlFor="np" className="mt-5 block text-sm font-bold">Contraseña nueva</label>
        <input id="np" type="password" autoComplete="new-password" required autoFocus value={pass} onChange={(e) => setPass(e.target.value)} className={field} />
        <p className="mt-1 text-xs text-apagado">Al menos 10 caracteres, con letras y números.</p>
        <label htmlFor="np2" className="mt-4 block text-sm font-bold">Repite la contraseña</label>
        <input id="np2" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} className={field} />
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-emergencia">{error}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={signOut} className="flex-1 rounded-xl border border-tinta/25 px-4 py-3 font-bold hover:bg-hielo">Salir</button>
          <button disabled={busy} className="flex-1 rounded-xl bg-altiplano px-4 py-3 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-60">
            {busy ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </div>
      </form>
    </div>
  )
}