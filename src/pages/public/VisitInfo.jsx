export default function VisitInfo({ info }) {
  if (info.status !== 'ready') return null
  const { kb, center } = info
  const visit = kb.find((d) => d.category === 'visitas')
  const admission = kb.filter((d) => d.category === 'admision')
  const loc = kb.find((d) => d.category === 'ubicacion')
  const mapsUrl = loc?.content.match(/https?:\/\/[^\s)]+/)?.[0]?.replace(/[.,;]+$/, '')

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="lg:sticky lg:top-8 lg:self-start">
        <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Antes de venir</h2>

        {visit && (
          <div className="mt-6">
            <p className="text-sm font-bold text-apagado">{visit.title}</p>
            <p className="mt-1 font-display text-2xl font-bold leading-snug">{visit.content}</p>
          </div>
        )}

        <div className="mt-6 rounded-xl border-l-8 border-emergencia bg-white p-4">
          <p className="font-bold">Urgencias</p>
          <p className="mt-1 text-apagado">
            El hospital atiende las 24 horas. Los consultorios externos tienen horarios propios: confírmalos antes de venir.
          </p>
        </div>

        {center && (
          <address className="mt-6 not-italic text-apagado">
            {center.name}<br />{center.address}, {center.city}
          </address>
        )}
        {mapsUrl && (
          <a
            href={mapsUrl} target="_blank" rel="noopener noreferrer"
            className="mt-3 inline-block rounded-lg border border-altiplano px-4 py-2 text-sm font-bold text-altiplano hover:bg-altiplano hover:text-white"
          >
            Abrir la ruta en Google Maps
          </a>
        )}
      </div>

      <div className="space-y-8">
        {admission.map((d) => (
          <article key={d.id} className="border-l-4 border-altiplano pl-5">
            <h3 className="font-display text-xl font-bold">{d.title}</h3>
            <p className="mt-2 max-w-prose text-lg leading-relaxed">{d.content}</p>
          </article>
        ))}
      </div>
    </div>
  )
}