import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const PARAMS = [
  { key: 'resp_rate', label: 'Frecuencia respiratoria', unit: 'resp/min' },
  { key: 'spo2', label: 'Saturación', unit: '%' },
  { key: 'systolic_bp', label: 'Presión sistólica', unit: 'mmHg' },
  { key: 'pulse', label: 'Pulso', unit: 'lat/min' },
  { key: 'temperature', label: 'Temperatura', unit: '°C' },
]

const short = (iso) =>
  new Date(iso).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

const axis = { fontSize: 12, fill: '#4a6572' }

export default function VitalsChart({ vitals, baselines }) {
  const [param, setParam] = useState('spo2')
  const data = useMemo(() => vitals.map((v) => ({ ...v, label: short(v.measured_at) })), [vitals])
  const current = PARAMS.find((p) => p.key === param)
  const base = baselines[param]

  if (data.length < 2) {
    return <p className="rounded-xl bg-hielo p-4 text-apagado">Se necesitan al menos dos controles para ver la evolución.</p>
  }

  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-display text-lg font-bold">Puntaje NEWS2</h3>
        <div role="img" aria-label={`Evolución del puntaje NEWS2 en ${data.length} controles. Último valor: ${data.at(-1).news2_total}.`}>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data} margin={{ top: 12, right: 24, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="#0f2f3a" strokeOpacity={0.08} />
              <XAxis dataKey="label" tick={axis} minTickGap={32} />
              <YAxis tick={axis} allowDecimals={false} domain={[0, (max) => Math.max(8, max + 1)]} width={32} />
              <Tooltip formatter={(v) => [v, 'NEWS2']} />
              <ReferenceLine y={5} stroke="#b85000" strokeDasharray="6 4" label={{ value: 'Media (5)', fill: '#b85000', fontSize: 12, position: 'insideTopLeft' }} />
              <ReferenceLine y={7} stroke="#c62828" strokeDasharray="6 4" label={{ value: 'Alta (7)', fill: '#c62828', fontSize: 12, position: 'insideTopLeft' }} />
              <Line type="monotone" dataKey="news2_total" stroke="#0e6ba8" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold">{current.label} ({current.unit})</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Parámetro a graficar">
            {PARAMS.map((p) => (
              <button key={p.key} type="button" aria-pressed={param === p.key} onClick={() => setParam(p.key)}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${param === p.key ? 'border-tinta bg-tinta text-white' : 'border-tinta/20 hover:border-altiplano'}`}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div role="img" aria-label={`Evolución de ${current.label.toLowerCase()}. Último valor: ${data.at(-1)[param]} ${current.unit}.`}>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data} margin={{ top: 12, right: 24, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="#0f2f3a" strokeOpacity={0.08} />
              <XAxis dataKey="label" tick={axis} minTickGap={32} />
              <YAxis tick={axis} domain={['auto', 'auto']} width={40} />
              <Tooltip formatter={(v) => [`${v} ${current.unit}`, current.label]} />
              {base != null && (
                <ReferenceLine y={base} stroke="#f0b429" strokeWidth={2} strokeDasharray="6 4"
                  label={{ value: `Línea base (${base})`, fill: '#8a6400', fontSize: 12, position: 'insideBottomLeft' }} />
              )}
              <Line type="monotone" dataKey={param} stroke="#0e6ba8" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {base == null && <p className="text-sm text-apagado">Este paciente aún no tiene línea base registrada para este parámetro.</p>}
      </div>
    </div>
  )
}