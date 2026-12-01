import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

// Lee directo de Supabase solo lo público (las políticas de la base lo permiten sin iniciar sesión)
export function usePublicInfo() {
  const [state, setState] = useState({ status: 'loading', services: [], kb: [], center: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [s, k, c] = await Promise.all([
        supabase.from('services')
          .select('id, name, description, floor, location_notes, schedule')
          .eq('is_public', true).eq('is_active', true).order('name'),
        supabase.from('kb_documents')
          .select('id, title, category, content').eq('is_published', true).order('title'),
        supabase.from('centers').select('name, address, city').eq('is_active', true).limit(1).maybeSingle(),
      ])
      if (cancelled) return
      if (s.error || k.error) {
        setState({ status: 'error', services: [], kb: [], center: null })
        return
      }
      setState({ status: 'ready', services: s.data, kb: k.data, center: c.data })
    })()
    return () => { cancelled = true }
  }, [attempt])

  const reload = useCallback(() => {
    setState((x) => ({ ...x, status: 'loading' }))
    setAttempt((n) => n + 1)
  }, [])

  return { ...state, reload }
}