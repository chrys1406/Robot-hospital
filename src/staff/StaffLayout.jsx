import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { NAV, ROLE_LABEL } from './nav'
import NotificationBell from './components/NotificationBell'
import AssistantDock from './components/AssistantDock'
import ChangePassword from './ChangePassword'

export default function StaffLayout() {
  const { profile, session, signOut } = useAuth()
  const navigate = useNavigate()
  const tabs = NAV[profile.role] ?? []
    if (session?.user?.user_metadata?.must_change_password) return <ChangePassword />

  return (
    <div className="min-h-svh bg-hielo text-tinta">
      <header className="bg-tinta text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-altiplano text-lg font-bold" aria-hidden>✚</span>
            <div>
              <p className="font-display text-lg font-extrabold leading-none">SeguiMed</p>
              <p className="text-xs text-white/75">Hospital del Norte</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-bold leading-tight">{profile.full_name}</p>
              <p className="text-xs text-white/75">
                {ROLE_LABEL[profile.role]}{profile.services?.name ? `, ${profile.services.name}` : ''}
              </p>
            </div>
            <button
              onClick={async () => { await signOut(); navigate('/') }}
              className="rounded-lg border border-white/30 px-3 py-2 text-sm font-bold hover:bg-white/10"
            >
              Salir
            </button>
          </div>

          <nav aria-label="Secciones" className="-mb-px flex w-full gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <NavLink
                key={t.to} to={t.to}
                className={({ isActive }) =>
                  `whitespace-nowrap border-b-4 px-4 py-3 text-sm font-bold ${isActive ? 'border-ocre text-white' : 'border-transparent text-white/75 hover:text-white'}`}
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="flex h-1" aria-hidden>
          <span className="flex-1 bg-piso-0" /><span className="flex-1 bg-piso-1" />
          <span className="flex-1 bg-piso-2" /><span className="flex-1 bg-piso-3" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        <Outlet />
      </main>

      {profile.role === 'medico' && <AssistantDock />}
    </div>
  )
}