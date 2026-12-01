import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { useRealtimeRefresh } from './useRealtimeRefresh'

export function useNotifications() {
  const { session } = useAuth()
  const uid = session?.user?.id
  const [items, setItems] = useState([])

  const load = useCallback(async () => {
    const { data } = await supabase.from('notifications')
      .select('id, kind, title, body, ref_type, ref_id, created_at, read_at')
      .order('created_at', { ascending: false }).limit(20)
    setItems(data ?? [])
  }, [])

  useEffect(() => { if (uid) load() }, [uid, load])
  useRealtimeRefresh(['notifications'], load, { pollMs: 45_000 })

  const markRead = useCallback(async (id) => {
    const at = new Date().toISOString()
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, read_at: at } : i)))
    await supabase.from('notifications').update({ read_at: at }).eq('id', id)
  }, [])

  const markAllRead = useCallback(async () => {
    const at = new Date().toISOString()
    const unread = items.filter((i) => !i.read_at).map((i) => i.id)
    if (!unread.length) return
    setItems((prev) => prev.map((i) => ({ ...i, read_at: i.read_at ?? at })))
    await supabase.from('notifications').update({ read_at: at }).in('id', unread)
  }, [items])

  return { items, unread: items.filter((i) => !i.read_at).length, markRead, markAllRead }
}