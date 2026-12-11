import { Hono } from 'hono'
import { adminDb } from '../lib/supabase.js'
import { rateLimit } from '../lib/rateLimit.js'
import { hashToken } from './followups.js'

export const followupPublicRoutes = new Hono()
followupPublicRoutes.use('*', rateLimit({ windowMs: 60_000, max: 20 }))

const MSG = {
  403: 'El seguimiento por mensajes está desactivado para este paciente. Si desea retomarlo, avise al hospital.',
  404: 'Este enlace no es válido.',
  409: 'Ya recibimos sus respuestas. ¡Gracias!',
  410: 'Este enlace venció. Pida uno nuevo al hospital.',
}
const TOKEN_RE = /^[A-Za-z0-9_-]{40,60}$/
const CONSENT = 'seguimiento_post_alta'

// ¿El paciente tiene hoy un consentimiento vigente para el seguimiento? (RN-01)
async function consentGranted(db, patientId) {
  const { data } = await db.from('current_consents').select('granted')
    .eq('patient_id', patientId).eq('consent_type', CONSENT).maybeSingle()
  return data?.granted === true
}

// Teléfono de emergencias del centro (puede no estar configurado todavía)
async function emergencyPhone(db, centerId) {
  const { data } = await db.from('centers').select('emergency_phone').eq('id', centerId).maybeSingle()
  return data?.emergency_phone ?? null
}

async function load(token) {
  if (!TOKEN_RE.test(token)) return { code: 404 }
  const db = adminDb()
  const { data: req } = await db.from('followup_requests')
    .select('id, patient_id, center_id, status, token_expires_at, questionnaire_id')
    .eq('access_token_hash', hashToken(token)).maybeSingle()
  if (!req) return { code: 404 }
  if (!(await consentGranted(db, req.patient_id))) return { code: 403 }
  if (!req.token_expires_at || new Date(req.token_expires_at) < new Date()) return { code: 410 }
  if (req.status === 'respondido') return { code: 409 }
  const { data: q } = await db.from('followup_questionnaires').select('name, questions, status')
    .eq('id', req.questionnaire_id).maybeSingle()
  if (!q || q.status !== 'aprobado') return { code: 404 }
  return { req, q, db, phone: await emergencyPhone(db, req.center_id) }
}

// Valida cada respuesta según el tipo de pregunta; devuelve null si algo no es válido
function validate(questions, answers) {
  const out = {}
  for (const q of questions) {
    // Preguntas condicionales (p. ej. "¿Qué molestia empeoró?" solo si respondió "Peor")
    if (q.showIf && out[q.showIf.question] !== String(q.showIf.equals)) continue

    const v = answers?.[q.id]
    if (v === undefined || v === null || v === '') {
      if (q.type === 'text') continue
      return null
    }
    if (q.type === 'yesno') {
      const s = String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      if (s !== 'si' && s !== 'no') return null
      out[q.id] = s
    } else if (q.type === 'scale') {
      const n = Number(v)
      if (!Number.isInteger(n) || n < 0 || n > 10) return null
      out[q.id] = String(n)
    } else if (q.type === 'choice') {
      const s = String(v)
      if (!Array.isArray(q.options) || !q.options.some((o) => o.value === s)) return null
      out[q.id] = s
    } else if (q.type === 'text') {
      out[q.id] = String(v).slice(0, 500)
    } else return null
  }
  return out
}

// Las preguntas (sin las reglas de alerta ni datos del paciente)
followupPublicRoutes.get('/:token', async (c) => {
  const r = await load(c.req.param('token'))
  if (r.code) return c.json({ error: MSG[r.code] }, r.code)
  return c.json({
    questionnaire: {
      name: r.q.name,
      questions: r.q.questions.map(({ id, text, type, options, showIf }) => ({
        id, text, type,
        ...(options && { options: options.map(({ value, label, urgent }) => ({ value, label, urgent: !!urgent })) }),
        ...(showIf && { showIf }),
      })),
    },
    emergencyPhone: r.phone,
  })
})

// Guarda las respuestas. Si cumplen una regla, la base crea la alerta (el paciente nunca decide prioridades).
followupPublicRoutes.post('/:token', async (c) => {
  const r = await load(c.req.param('token'))
  if (r.code) return c.json({ error: MSG[r.code] }, r.code)

  const body = await c.req.json().catch(() => null)
  const answers = validate(r.q.questions, body?.answers)
  if (!answers) return c.json({ error: 'Revise sus respuestas: falta alguna o no es válida.' }, 400)

  const { data: resp, error } = await r.db.from('followup_responses')
    .insert({ request_id: r.req.id, patient_id: r.req.patient_id, answers }).select('id').single()
  if (error) {
    if (error.code === '23505') return c.json({ error: MSG[409] }, 409)
    console.error('[followup/responder]', error.code, error.message)
    return c.json({ error: 'No pudimos guardar sus respuestas. Inténtelo de nuevo.' }, 500)
  }

  const { data: alerts } = await r.db.from('alerts').select('priority').eq('followup_response_id', resp.id)
  const notified = (alerts?.length ?? 0) > 0
  const urgent = alerts?.some((a) => a.priority === 'alta') ?? false
  const callNow = r.phone ? `Llame AHORA a emergencias: ${r.phone} o acuda al centro.` : 'Acuda AHORA a Emergencias del hospital.'
  const callIf = r.phone ? `llame ya al ${r.phone}` : 'acuda ya a Emergencias del hospital'
  return c.json({
    ok: true, notified, urgent,
    message: urgent
      ? `${callNow} No espere respuesta por este chat. Ya avisamos al personal de salud.`
      : notified
        ? `Avisamos a su equipo de salud. Si es grave, ${callIf}.`
        : 'Gracias, registramos su respuesta. Si algo cambia, escríbanos.',
  })
})

// El paciente retira su consentimiento (equivale a "SALIR"). Funciona incluso con el enlace vencido o ya respondido.
followupPublicRoutes.post('/:token/optout', async (c) => {
  const token = c.req.param('token')
  if (!TOKEN_RE.test(token)) return c.json({ error: MSG[404] }, 404)
  const db = adminDb()
  const { data: req } = await db.from('followup_requests').select('id, patient_id, center_id')
    .eq('access_token_hash', hashToken(token)).maybeSingle()
  if (!req) return c.json({ error: MSG[404] }, 404)

  if (await consentGranted(db, req.patient_id)) {
    const { error } = await db.from('consents').insert({
      patient_id: req.patient_id, consent_type: CONSENT, granted: false,
      evidence_note: 'Retirado por el propio paciente desde el enlace de seguimiento',
    })
    if (error) {
      console.error('[followup/optout]', error.code, error.message)
      return c.json({ error: 'No pudimos registrar su decisión. Inténtelo de nuevo.' }, 500)
    }
    const { error: aerr } = await db.rpc('log_audit', {
      p_action: 'consentimiento.retirado', p_entity_type: 'patient', p_entity_id: req.patient_id,
      p_patient: req.patient_id, p_detail: { tipo: CONSENT, via: 'enlace_del_paciente' },
      p_via_assistant: false, p_center: req.center_id,
    })
    if (aerr) console.error('[followup/optout] auditoría', aerr.message)
  }
  return c.json({ ok: true, message: 'Listo. No recibirá más mensajes de seguimiento. Si cambia de opinión, avise al hospital.' })
})