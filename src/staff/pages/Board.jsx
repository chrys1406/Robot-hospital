import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { useWard } from "../useWard";
import { useNow } from "../useNow";
import PriorityBadge from "../components/PriorityBadge";
import { PRIORITY, STATUS_LABEL, ago, age } from "../news2";

const STALE_HOURS = 12; // ajustar al protocolo de controles del hospital

function BedTile({ row, now }) {
  const p = row.patients;
  const last = row.last;
  const hours = last
    ? (now - new Date(last.measured_at).getTime()) / 3_600_000
    : null;
  const stale = hours !== null && hours > STALE_HOURS;
  const top = row.openAlerts[0];
  const sex = p.sex === "F" ? "femenino" : p.sex === "M" ? "masculino" : "otro";

  return (
    <article
      className={`flex flex-col rounded-2xl border-2 bg-white p-4 ${PRIORITY[last?.news2_priority]?.bar ?? "border-tinta/15"}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-apagado">Cama</p>
          <p className="font-display text-3xl font-extrabold leading-none">
            {row.bed ?? "Sin asignar"}
          </p>
        </div>
        <PriorityBadge
          priority={last?.news2_priority}
          score={last?.news2_total}
        />
      </header>

      <h3 className="mt-3 text-lg font-bold">
        <Link
          to={`/app/paciente/${p.id}`}
          className="hover:text-altiplano hover:underline"
        >
          {p.full_name}
        </Link>
      </h3>
      <p className="text-sm text-apagado">
        {p.code}, {age(p.birth_date)} años, {sex}
      </p>

      <p
        className={`mt-3 text-sm ${stale ? "font-bold text-prio-media" : "text-apagado"}`}
      >
        {last
          ? `Último control ${ago(last.measured_at, now)}`
          : "Sin controles registrados"}
        {stale ? ` (más de ${STALE_HOURS} h)` : ""}
      </p>

      {top && (
        <Link
          to={`/app/alertas?alerta=${top.id}`}
          className="mt-3 flex items-center gap-2 rounded-lg bg-hielo px-3 py-2 text-sm font-bold hover:bg-cielo"
        >
          <span
            aria-hidden
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${PRIORITY[top.priority].dot} ${top.status === "notificada" ? "motion-safe:animate-pulse" : ""}`}
          />
          Alerta {PRIORITY[top.priority].label.toLowerCase()},{" "}
          {STATUS_LABEL[top.status].toLowerCase()}
        </Link>
      )}

      <div className="mt-auto pt-4">
        <Link
          to={`/app/signos?paciente=${p.id}`}
          className="inline-block rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro"
        >
          Registrar signos
        </Link>
      </div>
    </article>
  );
}

export default function Board() {
  const { profile } = useAuth();
  const ward = useWard();
  const now = useNow();

  const pending = ward.rows
    .flatMap((r) => r.openAlerts)
    .filter((a) => a.status === "notificada").length;
  const inCare = ward.rows
    .flatMap((r) => r.openAlerts)
    .filter((a) => a.status === "en_atencion").length;
  const title =
    profile.role === "medico"
      ? "Mis pacientes internados"
      : profile.services?.name
        ? `Tablero de ${profile.services.name}`
        : "Tablero del servicio";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            {title}
          </h1>
          <p className="mt-1 text-apagado">
            {ward.rows.length}{" "}
            {ward.rows.length === 1 ? "paciente" : "pacientes"}, {pending}{" "}
            {pending === 1 ? "alerta pendiente" : "alertas pendientes"} de
            acuse, {inCare} en atención. Se actualiza solo.
          </p>
        </div>
        <ul
          className="flex flex-wrap gap-2"
          aria-label="Significado de los colores"
        >
          {Object.entries(PRIORITY)
            .reverse()
            .map(([k]) => (
              <li key={k}>
                <PriorityBadge priority={k} />
              </li>
            ))}
        </ul>
      </div>

      {ward.loading && <p className="mt-8 text-apagado">Cargando pacientes…</p>}
      {ward.error && (
        <p role="alert" className="mt-8 font-bold text-emergencia">
          {ward.error}
        </p>
      )}
      {!ward.loading && !ward.error && ward.rows.length === 0 && (
        <p className="mt-8 rounded-2xl bg-white p-6 text-apagado">
          No hay pacientes internados que puedas ver en este momento.
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {ward.rows.map((r) => (
          <BedTile key={r.id} row={r} now={now} />
        ))}
      </div>
    </div>
  );
}
