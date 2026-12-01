import { useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

// Escucha cambios en tablas (Supabase Realtime) y vuelve a cargar. Además consulta cada cierto tiempo,
// por si el tiempo real no estuviera activo.
export function useRealtimeRefresh(tables, onChange, { pollMs = 30_000 } = {}) {
  const cb = useRef(onChange)
  useEffect(() => { cb.current = onChange })
  const key = tables.join(',')

  useEffect(() => {
    let timer = 0
    const bump = () => { clearTimeout(timer); timer = setTimeout(() => cb.current(), 300) }
    const channel = supabase.channel(`rt-${key}-${Math.random().toString(36).slice(2, 8)}`)
    for (const table of key.split(',')) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, bump)
    }
    channel.subscribe()
    const poll = pollMs ? setInterval(() => cb.current(), pollMs) : 0
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      supabase.removeChannel(channel)
    }
  }, [key, pollMs])
}