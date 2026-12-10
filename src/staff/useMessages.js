import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { useRealtimeRefresh } from './useRealtimeRefresh'

// Conversaciones del usuario con su último mensaje y los no leídos (la base solo entrega las suyas)
export function useMessages() {
  const { session } = useAuth()
  const uid = session.user.id
  const [state, setState] = useState({ loading: true, error: '', convs: [] })

  const load = useCallback(async () => {
    const [c, m] = await Promise.all([
      supabase.from('conversations')
        .select('id, title, created_at, conversation_members(profile_id, last_read_at, profiles(full_name, role, specialty))'),
      supabase.from('messages')
        .select('id, conversation_id, sender_id, body, patient_id, record_share_id, via_assistant, created_at')
        .order('created_at', { ascending: false }).limit(400),
    ])
    if (c.error || m.error) {
      setState((s) => ({ ...s, loading: false, error: 'No se pudieron cargar los mensajes.' }))
      return
    }

    const byConv = new Map()
    for (const msg of [...m.data].reverse()) {
      byConv.set(msg.conversation_id, [...(byConv.get(msg.conversation_id) ?? []), msg])
    }

    const convs = c.data.map((cv) => {
      const mine = cv.conversation_members.find((x) => x.profile_id === uid)
      const others = cv.conversation_members.filter((x) => x.profile_id !== uid)
      const list = byConv.get(cv.id) ?? []
      const lastRead = mine?.last_read_at ? new Date(mine.last_read_at).getTime() : 0
      return {
        id: cv.id,
        name: cv.title ?? (others.map((o) => o.profiles?.full_name).filter(Boolean).join(', ') || 'Conversación'),
        role: others[0]?.profiles?.role ?? null,
        last: list.at(-1) ?? null,
        unread: list.filter((x) => x.sender_id !== uid && new Date(x.created_at).getTime() > lastRead).length,
        messages: list,
      }
    }).sort((a, b) => new Date(b.last?.created_at ?? 0) - new Date(a.last?.created_at ?? 0))

    setState({ loading: false, error: '', convs })
  }, [uid])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['messages'], load, { pollMs: 20_000 })

  return { ...state, reload: load }
}