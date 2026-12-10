import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { rank } from './news2'
import { useRealtimeRefresh } from './useRealtimeRefresh'

// Pacientes internados que el usuario puede ver (la base filtra por servicio o equipo de cuidado)
export function useWard() {
  const [state, setState] = useState({ loading: true, error: '', rows: [] })

  const load = useCallback(async () => {
    const { data: adms, error } = await supabase
      .from('admissions')
            .select('id, bed, admitted_at, spo2_scale, patient_id, responsible_doctor_id, profiles:responsible_doctor_id(full_name), patients(id, code, full_name, birth_date, sex), services(name)')
      .is('discharged_at', null)
      .order('bed')
    if (error) { setState({ loading: false, error: 'No se pudo cargar el tablero.', rows: [] }); return }

    const ids = adms.map((a) => a.patient_id)
    let vitals = [], alerts = []
    if (ids.length) {
      const [v, a] = await Promise.all([
        supabase.from('vital_signs').select('patient_id, measured_at, news2_total, news2_priority')
          .in('patient_id', ids).order('measured_at', { ascending: false }).limit(500),
        supabase.from('alerts').select('id, alert_number, patient_id, priority, status, generated_at')
          .in('patient_id', ids).neq('status', 'cerrada'),
      ])
      vitals = v.data ?? []
      alerts = a.data ?? []
    }

    const last = new Map()
    for (const v of vitals) if (!last.has(v.patient_id)) last.set(v.patient_id, v)

    const rows = adms.map((a) => ({
      ...a,
      last: last.get(a.patient_id) ?? null,
      openAlerts: alerts.filter((x) => x.patient_id === a.patient_id).sort((x, y) => rank(y.priority) - rank(x.priority)),
    }))
    rows.sort((x, y) =>
      rank(y.last?.news2_priority) - rank(x.last?.news2_priority)
      || (y.last?.news2_total ?? -1) - (x.last?.news2_total ?? -1)
      || String(x.bed).localeCompare(String(y.bed)))

    setState({ loading: false, error: '', rows })
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['alerts', 'vital_signs', 'admissions'], load)

  return { ...state, reload: load }
}