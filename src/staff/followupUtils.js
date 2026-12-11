// Utilidades del seguimiento posterior al alta (enlace por WhatsApp y lectura de respuestas)

export const FOLLOWUP_STATUS = {
  pendiente: 'Pendiente de respuesta',
  reintento: 'Toca reenviar el enlace',
  sin_respuesta: 'Sin respuesta',
  respondido: 'Respondido',
}

// Solo dígitos; con 8 dígitos se antepone 591 (Bolivia). Devuelve '' si no hay teléfono.
export function phoneDigits(phone) {
  let d = String(phone ?? '').replace(/\D/g, '')
  if (d.length === 8) d = `591${d}`
  return d
}

// Abre WhatsApp directo al número del paciente (si no hay número, WhatsApp pide elegir el contacto)
export function waLink(phone, text) {
  const d = phoneDigits(phone)
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`
}

// Mensaje de seguimiento: presentación, "no soy médico", pregunta, emergencia y cómo darse de baja
export function followupMessage({ name, link, emergencyPhone }) {
  const first = String(name ?? '').trim().split(/\s+/)[0]
  const emergency = emergencyPhone ? `llame al ${emergencyPhone}` : 'acuda a Emergencias del hospital'
  return [
    `Hola${first ? `, ${first}` : ''}. Soy el asistente virtual del Hospital del Norte. No soy médico.`,
    `¿Cómo se siente hoy? Respóndanos aquí (menos de un minuto): ${link}`,
    `En una emergencia, ${emergency}.`,
    'Para dejar de recibir mensajes, abra el enlace y toque «No quiero recibir más mensajes».',
  ].join('\n\n')
}

// Texto legible de una respuesta según el tipo de pregunta
export function formatAnswer(question, value) {
  if (question?.type === 'yesno') return value === 'si' ? 'Sí' : value === 'no' ? 'No' : String(value)
  if (question?.type === 'scale') return `${value} de 10`
  if (question?.type === 'choice') return question.options?.find((o) => o.value === value)?.label ?? String(value)
  return String(value)
}

// Filas { id, label, text, urgent } para mostrar las respuestas con el texto de cada pregunta
export function answerRows(questions, answers) {
  const rows = []
  const known = new Set()
  for (const q of questions ?? []) {
    known.add(q.id)
    const v = answers?.[q.id]
    if (v === undefined || v === null || v === '') continue
    const urgent = q.type === 'choice' && !!q.options?.find((o) => o.value === v)?.urgent
    rows.push({ id: q.id, label: q.text, text: formatAnswer(q, v), urgent })
  }
  // Respuestas de preguntas que ya no están en la versión del cuestionario
  for (const [k, v] of Object.entries(answers ?? {})) if (!known.has(k)) rows.push({ id: k, label: k, text: String(v), urgent: false })
  return rows
}