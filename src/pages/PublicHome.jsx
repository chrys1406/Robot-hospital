import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AssistantRobot,
  ChatBar,
  RobotBubble,
  useAssistant,
  useRobotMood,
} from "../modules/assistant";
import { useAuth } from "../auth/AuthProvider";
import LoginDialog from "../components/LoginDialog";
import BuildingMap from "./public/BuildingMap";
import VisitInfo from "./public/VisitInfo";
import { usePublicBot } from "./public/usePublicBot";
import { usePublicInfo } from "./public/usePublicInfo";

const QUICK = [
  { label: "Horario de visita", ask: "¿Cuál es el horario de visita?" },
  {
    label: "Qué llevar a una consulta",
    ask: "¿Qué necesito para una consulta externa?",
  },
  {
    label: "Atención de emergencia",
    ask: "¿Qué necesito para atención de emergencia?",
  },
  { label: "Dónde queda el hospital", ask: "¿Dónde queda el hospital?" },
];

export default function PublicHome() {
  const { profile } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [notice, setNotice] = useState("");
  const robotRef = useRef(null);
  const noticeTimer = useRef(0);

  const info = usePublicInfo();
  const { respond, transcribe } = usePublicBot();
  const assistant = useAssistant({ autoSpeak: true, transcribe, respond });
  const { robotState, thinking } = useRobotMood({
    assistant,
    typing,
    robotRef,
  });
  const busy = thinking || assistant.phase === "hablando";

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const showNotice = (msg) => {
    clearTimeout(noticeTimer.current);
    setNotice(msg);
    noticeTimer.current = setTimeout(() => setNotice(""), 6000);
  };

  const handleSend = ({ text, photo }) => {
    if (photo)
      showNotice(
        "Por ahora no puedo revisar fotos por este canal. Si tienes una herida o te sientes mal, acude a Emergencias.",
      );
    if (text) assistant.sendText(text);
  };

  const ask = (text) => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    assistant.sendText(text);
  };

  return (
    <>
      {/* Fondo claro del código 1 (hielo) */}
      <div className="min-h-svh overflow-x-clip bg-hielo text-tinta">
        <header className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4">
          {profile ? (
            <Link
              to="/app"
              className="rounded-lg bg-altiplano px-4 py-2 text-sm font-bold text-white hover:bg-altiplano-oscuro"
            >
              Ir a mi panel
            </Link>
          ) : (
            <button
              onClick={() => setLoginOpen(true)}
              className="rounded-lg border border-altiplano px-4 py-2 text-sm font-bold text-altiplano hover:bg-altiplano hover:text-white"
            >
              Acceso del personal
            </button>
          )}
          <div className="text-right">
            <p className="font-display text-base font-bold leading-tight">
              Hospital del Norte
            </p>
            <p className="text-xs text-apagado">El Alto, Bolivia</p>
          </div>
        </header>

        <main>
          <section
            aria-labelledby="hero-title"
            className="mx-auto grid min-w-0 max-w-7xl items-center gap-6 px-4 pb-12 lg:min-h-[calc(100svh-6rem)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)] lg:gap-8"
          >
            <div className="order-2 min-w-0 lg:order-1">
              <h1
                id="hero-title"
                className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl"
              >
                ¿Qué necesitas hoy en el hospital?
              </h1>
              <p className="mt-4 max-w-prose text-lg text-apagado">
                Soy el asistente del Hospital del Norte. Háblame o escríbeme y
                te oriento: dónde queda cada servicio, qué documentos llevar y
                cuándo son las visitas.
              </p>

              <div
                className="mt-6 flex flex-wrap gap-2"
                role="group"
                aria-label="Preguntas frecuentes"
              >
                {QUICK.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    disabled={busy}
                    onClick={() => assistant.sendText(c.ask)}
                    className="rounded-full border border-tinta/20 bg-clinico px-4 py-2 text-sm font-medium hover:border-altiplano hover:text-altiplano disabled:opacity-50"
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="mt-6 w-full">
                <ChatBar
                  onSend={handleSend}
                  onToggleRecord={assistant.listen}
                  isRecording={assistant.isRecording}
                  micSupported={assistant.supported}
                  busy={busy}
                  onTypingChange={setTyping}
                />
              </div>

              <div className="mt-3 min-h-6 space-y-2">
                {assistant.error && (
                  <p
                    role="alert"
                    className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-emergencia"
                  >
                    {assistant.error}
                  </p>
                )}
                {notice && (
                  <p
                    role="status"
                    className="rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800"
                  >
                    {notice}
                  </p>
                )}
                {assistant.userText && (
                  <p className="w-full min-w-0 max-w-full whitespace-pre-wrap break-words rounded-xl bg-white/70 px-3 py-2 text-sm text-apagado [overflow-wrap:anywhere]">
                    <span className="font-bold">Tú:</span> {assistant.userText}
                  </p>
                )}
              </div>

              <p className="mt-4 flex items-start gap-2 text-sm text-apagado">
                <span
                  className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emergencia"
                  aria-hidden
                />
                <span>
                  Si es una urgencia, no esperes: ve directo a Emergencias. El
                  hospital atiende las 24 horas. No doy diagnósticos ni
                  reemplazo al personal de salud.
                </span>
              </p>
            </div>

            {/* Escenario del código 2: robot a la izquierda, burbuja a la derecha */}
            <div className="relative order-1 h-[52svh] min-h-80 lg:order-2 lg:h-[78svh]">
              <div className="absolute inset-0 lg:right-auto lg:w-[62%]">
                <div
                  aria-hidden
                  className="absolute left-1/2 top-1/2 aspect-square w-[96%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cielo"
                />
                <div
                  aria-hidden
                  className="absolute left-1/2 top-1/2 aspect-square w-[74%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70"
                />
                <div className="absolute inset-0">
                  <AssistantRobot ref={robotRef} state={robotState} />
                </div>
              </div>

              {/* Burbuja: abajo en móvil, derecha en desktop */}
              <div className="pointer-events-none absolute inset-x-3 bottom-2 z-10 flex justify-center lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-[8%] lg:w-[36%] lg:justify-start">
                <RobotBubble thinking={thinking} text={assistant.botText} />
              </div>
              <p className="sr-only" aria-live="polite">
                {assistant.botText}
              </p>
            </div>
          </section>

          {/* Franja de colores de pisos del código 2 */}
          <div className="flex h-1.5" aria-hidden>
            <span className="flex-1 bg-piso-0" />
            <span className="flex-1 bg-piso-1" />
            <span className="flex-1 bg-piso-2" />
            <span className="flex-1 bg-piso-3" />
          </div>

          <section id="servicios" className="bg-clinico text-tinta">
            <div className="mx-auto max-w-7xl px-4 py-14">
              <BuildingMap info={info} busy={busy} onAsk={ask} />
            </div>
          </section>

          <section className="bg-hielo text-tinta">
            <div className="mx-auto max-w-7xl px-4 py-14">
              <VisitInfo info={info} />
            </div>
          </section>
        </main>

        <footer className="border-t border-tinta/10 bg-clinico text-tinta">
          <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-apagado">
            SeguiMed es un sistema de apoyo y supervisión: no reemplaza al
            personal médico. Ante una urgencia, acude a Emergencias.
          </p>
        </footer>
      </div>

      <LoginDialog open={loginOpen} onClose={() => setLoginOpen(false)} />
    </>
  );
}
