import { useMemo, useState } from 'react'

const FLOORS = [
  { key: 'Piso 03', label: 'Piso 3', border: 'border-piso-3' },
  { key: 'Piso 02', label: 'Piso 2', border: 'border-piso-2' },
  { key: 'Piso 01', label: 'Piso 1', border: 'border-piso-1' },
  { key: 'Planta baja', label: 'Planta baja', border: 'border-piso-0' },
]

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const blockOf = (s) => /bloque\s*([ab])/i.exec(s.location_notes ?? '')?.[1]?.toUpperCase() ?? null

function Pill({ service, selected, hit, dim, onClick }) {
  const tone = selected
    ? 'border-tinta bg-tinta text-white'
    : hit
      ? 'border-ocre bg-ocre font-bold text-tinta'
      : 'border-tinta/15 bg-clinico text-tinta hover:border-altiplano hover:text-altiplano'
  return (
    <button
      type="button" aria-pressed={selected} onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${tone} ${dim ? 'opacity-35' : ''}`}
    >
      {service.name}
    </button>
  )
}

export default function BuildingMap({ info, busy, onAsk }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const q = norm(query).trim()

  const { floors, annex } = useMemo(() => {
    const rows = FLOORS.map((f) => {
      const blocks = new Map()
      for (const s of info.services.filter((x) => x.floor === f.key)) {
        const b = blockOf(s)
        blocks.set(b, [...(blocks.get(b) ?? []), s])
      }
      return { ...f, blocks: [...blocks.entries()].sort(([a], [b]) => String(a).localeCompare(String(b))) }
    })
    return { floors: rows, annex: info.services.filter((s) => !s.floor) }
  }, [info.services])

  const matches = (s) => !q || norm(s.name).includes(q) || norm(s.description).includes(q)
  const matchCount = info.services.filter(matches).length

  const pill = (s) => (
    <Pill
      key={s.id} service={s}
      selected={selected?.id === s.id}
      hit={!!q && matches(s)}
      dim={!!q && !matches(s)}
      onClick={() => setSelected(s)}
    />
  )

  if (info.status === 'loading') return <p className="text-apagado">Cargando el plano del edificio…</p>
  if (info.status === 'error') {
    return (
      <div role="alert">
        <p className="font-bold">No pudimos cargar los servicios del hospital.</p>
        <button onClick={info.reload} className="mt-2 rounded-lg border border-altiplano px-4 py-2 text-sm font-bold text-altiplano hover:bg-altiplano hover:text-white">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  const location = selected && (selected.floor
    ? `${selected.floor.replace('Piso 0', 'Piso ')}${blockOf(selected) ? `, Bloque ${blockOf(selected)}` : ''}`
    : 'Ubicación por confirmar directamente en el hospital')

  return (
    <div>
      <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Encuentra tu servicio</h2>
      <p className="mt-2 max-w-prose text-lg text-apagado">
        Escribe el nombre de lo que buscas o toca un servicio para ver en qué piso está.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <label htmlFor="service-search" className="block text-sm font-bold">Buscar servicio</label>
          <input
            id="service-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Por ejemplo: cardiología, laboratorio, pediatría"
            className="mt-1 w-full rounded-xl border border-tinta/25 bg-white px-4 py-3 text-lg outline-none focus:border-altiplano"
          />
          <p className="mt-2 text-sm text-apagado" aria-live="polite">
            {q ? (matchCount ? `${matchCount} ${matchCount === 1 ? 'resultado' : 'resultados'}` : 'No encontramos ese servicio. Prueba con otra palabra.') : ' '}
          </p>

          <div className="mt-4 min-h-44 rounded-2xl border border-tinta/15 bg-white p-5" aria-live="polite">
            {selected ? (
              <>
                <h3 className="font-display text-2xl font-bold">{selected.name}</h3>
                <p className="mt-1 text-lg font-bold text-altiplano">{location}</p>
                {selected.description && <p className="mt-2 text-apagado">{selected.description}</p>}
                <p className="mt-2 text-apagado">
                  {selected.schedule ? `Horario: ${selected.schedule}.` : 'Consultorio y horario: confírmalos directamente en el hospital.'}
                </p>
                <button
                  type="button" disabled={busy} onClick={() => onAsk(`¿Dónde queda ${selected.name} y qué necesito para ser atendido?`)}
                  className="mt-4 rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro disabled:opacity-50"
                >
                  Preguntar al asistente
                </button>
              </>
            ) : (
              <p className="text-apagado">Toca un servicio en el plano para ver su ubicación aquí.</p>
            )}
          </div>
        </div>

        <div>
          <div className="overflow-hidden rounded-2xl border border-tinta/15 bg-white">
            <div className="divide-y divide-tinta/10">
              {floors.filter((f) => f.blocks.length > 0).map((f) => (
                <div key={f.key} className="grid grid-cols-[5rem_minmax(0,1fr)] sm:grid-cols-[7rem_minmax(0,1fr)]">
                  <div className={`flex items-center border-l-[10px] ${f.border} px-3 py-4`}>
                    <span className="font-display text-base font-bold">{f.label}</span>
                  </div>
                  <div className="grid gap-4 p-4">
                    {f.blocks.map(([block, list]) => (
                      <div key={block ?? 'unico'}>
                        {block && <p className="mb-2 text-sm font-bold text-apagado">Bloque {block}</p>}
                        <div className="flex flex-wrap gap-2">{list.map(pill)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="h-1.5 bg-tinta" aria-hidden />
          </div>

          {annex.length > 0 && (
            <div className="mt-5">
              <p className="font-display text-lg font-bold">Apoyo diagnóstico y urgencias</p>
              <p className="text-sm text-apagado">Ubicación por confirmar directamente en el hospital.</p>
              <div className="mt-2 flex flex-wrap gap-2">{annex.map(pill)}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}