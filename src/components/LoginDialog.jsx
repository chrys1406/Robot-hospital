import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export default function LoginDialog({ open, onClose }) {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const emailRef = useRef(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    emailRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await signIn(email, password)
      setPassword('')
      onClose()
      navigate('/app')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-tinta/25 bg-white px-4 py-3 text-lg outline-none focus:border-altiplano'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/60 p-4" onMouseDown={onClose}>
      <div
        role="dialog" aria-modal="true" aria-labelledby="login-title"
        className="w-full max-w-sm rounded-2xl bg-clinico p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="login-title" className="font-display text-2xl font-extrabold">Acceso del personal</h2>
        <p className="mt-1 text-apagado">Ingresa con las credenciales que te dio el hospital.</p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-bold">Correo</label>
            <input id="login-email" ref={emailRef} type="email" required autoComplete="username"
              value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="login-pass" className="block text-sm font-bold">Contraseña</label>
            <input id="login-pass" type="password" required autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-emergencia">{error}</p>}

          <div className="flex gap-3">
            <button type="button" onClick={onClose}
              className="flex-1 rounded-xl border border-tinta/25 px-4 py-3 font-bold hover:bg-hielo">
              Cancelar
            </button>
            <button type="submit" disabled={busy}
              className="flex-1 rounded-xl bg-altiplano px-4 py-3 font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-60">
              {busy ? 'Ingresando…' : 'Ingresar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}