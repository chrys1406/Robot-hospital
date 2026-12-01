import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import RequireRole from './auth/RequireRole'
import PublicHome from './pages/PublicHome'
import FollowupPage from './pages/FollowupPage'
import RobotDev from './App'
import StaffLayout from './staff/StaffLayout'
import Board from './staff/pages/Board'
import VitalsForm from './staff/pages/VitalsForm'
import Alerts from './staff/pages/Alerts'
import Followups from './staff/pages/Followups'
import Placeholder from './staff/pages/Placeholder'
import { HOME } from './staff/nav'

const CLINICAL = ['enfermeria', 'jefatura_enfermeria', 'medico']
const NURSING = ['enfermeria', 'jefatura_enfermeria']

function StaffIndex() {
  const { profile } = useAuth()
  return <Navigate to={`/app/${HOME[profile.role]}`} replace />
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<PublicHome />} />
          <Route path="/seguimiento/:token" element={<FollowupPage />} />
          <Route path="/dev/robot" element={<RobotDev />} />

          <Route path="/app" element={<RequireRole><StaffLayout /></RequireRole>}>
            <Route index element={<StaffIndex />} />
            <Route path="tablero" element={<RequireRole roles={CLINICAL}><Board /></RequireRole>} />
            <Route path="signos" element={<RequireRole roles={CLINICAL}><VitalsForm /></RequireRole>} />
            <Route path="alertas" element={<Alerts />} />
            <Route path="seguimiento" element={<RequireRole roles={NURSING}><Followups /></RequireRole>} />
            <Route path="*" element={<Placeholder />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}