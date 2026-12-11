import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import RequireRole from './auth/RequireRole'
import PublicHome from './pages/PublicHome'
import FollowupPage from './pages/FollowupPage'
import StaffLayout from './staff/StaffLayout'
import Board from './staff/pages/Board'
import VitalsForm from './staff/pages/VitalsForm'
import Alerts from './staff/pages/Alerts'
import Followups from './staff/pages/Followups'
import Patients from './staff/pages/Patients'
import Placeholder from './staff/pages/Placeholder'
import { HOME } from './staff/nav'
import Patient from './staff/pages/Patient'
import Messages from './staff/pages/Messages'
import Supervision from './staff/pages/Supervision'
import Users from './staff/pages/Users'
import Audit from './staff/pages/Audit'
import Quality from './staff/pages/Quality'

const CLINICAL = ['enfermeria', 'jefatura_enfermeria', 'medico']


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

          <Route path="/app" element={<RequireRole><StaffLayout /></RequireRole>}>
            <Route index element={<StaffIndex />} />
            <Route path="tablero" element={<RequireRole roles={CLINICAL}><Board /></RequireRole>} />
            <Route path="signos" element={<RequireRole roles={CLINICAL}><VitalsForm /></RequireRole>} />
            <Route path="alertas" element={<Alerts />} />
            <Route path="seguimiento" element={<RequireRole roles={CLINICAL}><Followups /></RequireRole>} />
            <Route path="pacientes" element={<RequireRole roles={['jefatura_enfermeria']}><Patients /></RequireRole>} />
            <Route path="paciente/:id" element={<RequireRole roles={CLINICAL}><Patient /></RequireRole>} />
            <Route path="mensajes" element={<RequireRole roles={CLINICAL}><Messages /></RequireRole>} />
            <Route path="supervision" element={<RequireRole roles={['jefatura_enfermeria']}><Supervision /></RequireRole>} />
            <Route path="usuarios" element={<RequireRole roles={['director']}><Users /></RequireRole>} />
            <Route path="auditoria" element={<RequireRole roles={['director', 'calidad']}><Audit /></RequireRole>} />
            <Route path="cumplimiento" element={<RequireRole roles={['calidad']}><Quality /></RequireRole>} />
            <Route path="*" element={<Placeholder />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}