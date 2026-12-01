export const ROLE_LABEL = {
  medico: 'Médico',
  enfermeria: 'Enfermería',
  jefatura_enfermeria: 'Jefatura de enfermería',
  director: 'Dirección',
  calidad: 'Calidad',
}

const TABLERO = { to: 'tablero', label: 'Tablero del servicio' }
const ALERTAS = { to: 'alertas', label: 'Alertas' }
const SIGNOS = { to: 'signos', label: 'Signos vitales' }
const SEGUIMIENTO = { to: 'seguimiento', label: 'Seguimiento' }

export const NAV = {
  enfermeria: [TABLERO, SIGNOS, ALERTAS, SEGUIMIENTO],
  jefatura_enfermeria: [TABLERO, ALERTAS, SEGUIMIENTO],
  medico: [{ ...TABLERO, label: 'Mis pacientes' }, ALERTAS],
  calidad: [ALERTAS],
  director: [],
}

export const HOME = {
  enfermeria: 'tablero', jefatura_enfermeria: 'tablero', medico: 'tablero', calidad: 'alertas', director: 'pronto',
}