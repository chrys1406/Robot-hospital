import { useCallback, useEffect, useMemo, useRef } from 'react'
import { api, ApiError } from '../../lib/api'

const MAX_ENTRIES = 8   // el backend acepta hasta 8 mensajes de historial

// Conecta el robot con el backend: conversación y voz. Las claves de IA viven solo en el servidor.
export function usePublicBot() {
  const history = useRef([])

  // Despierta el servidor y la base apenas se abre la página
  useEffect(() => { api.get('/health', { auth: false }).catch(() => {}) }, [])

  const respond = useCallback(async (input) => {
    const message = (typeof input === 'string' ? input : '').trim().slice(0, 600)
    if (!message) return ''
    try {
      const { reply } = await api.post('/public/chat', { message, history: history.current }, { auth: false })
      history.current = [
        ...history.current,
        { role: 'user', text: message },
        { role: 'assistant', text: reply.slice(0, 800) },
      ].slice(-MAX_ENTRIES)
      return reply
    } catch (e) {
      // El robot dice el error en voz alta, en lenguaje claro
      return e instanceof ApiError ? e.message : 'Disculpa, no pude responder ahora. Inténtalo de nuevo.'
    }
  }, [])

  const transcribe = useCallback(async (blob) => {
    const form = new FormData()
    form.append('audio', blob, 'audio.webm')
    const { text } = await api.upload('/public/transcribe', form, { auth: false })
    return text
  }, [])

  return useMemo(() => ({ respond, transcribe }), [respond, transcribe])
}