export const ROLE_LABEL = {
  medico: 'Médico',
  enfermeria: 'Enfermería',
  jefatura_enfermeria: 'Jefatura de enfermería',
  director: 'Dirección',
  calidad: 'Calidad',
}

const TABLERO = { to: 'tablero', label: 'Tablero del servicio' }
const PACIENTES = { to: 'pacientes', label: 'Pacientes' }
const ALERTAS = { to: 'alertas', label: 'Alertas' }
const SIGNOS = { to: 'signos', label: 'Signos vitales' }
const SEGUIMIENTO = { to: 'seguimiento', label: 'Seguimiento' }
const MENSAJES = { to: 'mensajes', label: 'Mensajes' }
const SUPERVISION = { to: 'supervision', label: 'Supervisión' }
const USUARIOS = { to: 'usuarios', label: 'Usuarios' }
const AUDITORIA = { to: 'auditoria', label: 'Auditoría' }
const CUMPLIMIENTO = { to: 'cumplimiento', label: 'Cumplimiento' }

export const NAV = {
  enfermeria: [TABLERO, SIGNOS, ALERTAS, SEGUIMIENTO, MENSAJES],
  jefatura_enfermeria: [SUPERVISION, TABLERO, PACIENTES, ALERTAS, SEGUIMIENTO, MENSAJES],
  medico: [{ ...TABLERO, label: 'Mis pacientes' }, ALERTAS, SEGUIMIENTO, MENSAJES],
  calidad: [CUMPLIMIENTO, ALERTAS, AUDITORIA],
  director: [USUARIOS, AUDITORIA],
}

export const HOME = {
  enfermeria: 'tablero',
  jefatura_enfermeria: 'supervision',
  medico: 'tablero',
  calidad: 'cumplimiento',
  director: 'usuarios',
}