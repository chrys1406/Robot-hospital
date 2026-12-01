import { useAuth } from '../../auth/AuthProvider'

const TEXT = {
  medico: 'El expediente con gráficas de evolución, los mensajes entre médicos y tu asistente llegan en la siguiente entrega.',
  director: 'La administración de usuarios y la configuración del centro llegan en la siguiente entrega.',
  calidad: 'La consulta de la bitácora de auditoría llega en la siguiente entrega.',
  enfermeria: 'Esta sección llega en la siguiente entrega.',
  jefatura_enfermeria: 'La supervisión del servicio llega en la siguiente entrega.',
}

export default function Placeholder() {
  const { profile } = useAuth()
  return (
    <div className="rounded-2xl bg-white p-8">
      <h1 className="font-display text-2xl font-extrabold">Pronto</h1>
      <p className="mt-2 max-w-prose text-apagado">{TEXT[profile.role]}</p>
    </div>
  )
}