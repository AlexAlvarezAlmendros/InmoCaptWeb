import { track } from "@/lib/analytics";

/**
 * Answers to the questions an agent asks before signing up. Every answer
 * describes what the product does today; check the code before changing one
 * (data source and dedupe: api/src/services/dedupe.ts; hidden phones:
 * contactPrivacy.ts; cancellation at period end: routes/plans.ts).
 */
export const FAQ_ITEMS = [
  {
    id: "origen",
    q: "¿De dónde salen los inmuebles?",
    a: "De anuncios públicos que publican los propios propietarios en portales inmobiliarios y de anuncios cuando venden sin agencia. Los agrupamos por zonas y, si un mismo piso aparece en varios portales, lo ves una sola vez: un contacto, un crédito.",
  },
  {
    id: "actualizacion",
    q: "¿Cómo se actualizan las listas?",
    a: "Cuando aparecen anuncios nuevos de particulares en una zona, los añadimos a su lista y te avisamos por email. Los anuncios que se retiran aparecen tachados, para que no pierdas el tiempo. En tu panel ves cuándo se actualizó cada lista por última vez.",
  },
  {
    id: "credito",
    q: "¿Qué es un crédito?",
    a: "Un crédito revela el teléfono del propietario y el enlace al anuncio original. Lo que revelas queda guardado en tu cuenta y no vuelves a pagarlo. Los créditos del plan se renuevan cada mes; los de los packs adicionales no caducan.",
  },
  {
    id: "prueba",
    q: "¿Cómo funciona la prueba gratis?",
    a: "Al crear tu cuenta tienes 7 días y 3 créditos para revelar tus primeros contactos en la zona que elijas. No pedimos tarjeta, así que al terminar no se cobra nada: si quieres seguir, eliges un plan. Los contactos que revelaste se quedan guardados.",
  },
  {
    id: "agencias",
    q: "¿Y si un propietario no quiere que le llamen agencias?",
    a: "Si el anuncio pide que no llamen agencias, o el propietario nos pide que borremos sus datos, ocultamos su teléfono y no vuelve a aparecer en las siguientes actualizaciones.",
  },
  {
    id: "cancelar",
    q: "¿Hay permanencia? ¿Cómo cancelo?",
    a: "No hay permanencia. Cancelas cuando quieras desde la página de tu plan y mantienes el acceso hasta el final del mes que ya has pagado; después no se renueva.",
  },
  {
    id: "cambiar",
    q: "¿Puedo cambiar de zona?",
    a: "Sí. Con Starter y Pro cambias tus listas desde el panel y el cambio se aplica al empezar el siguiente mes. Con Unlimited tienes todas las listas.",
  },
  {
    id: "zona",
    q: "¿Y si mi zona no está?",
    a: "Desde tu panel puedes pedir una lista para tu zona y te avisamos por email cuando la aprobemos.",
  },
] as const;

export type FaqId = (typeof FAQ_ITEMS)[number]["id"];

export function Faq({
  page,
  ids,
  title = "Preguntas frecuentes",
}: {
  /** Page name for analytics (landing, pricing). */
  page: string;
  /** Questions to show, in this order. All of them by default. */
  ids?: readonly FaqId[];
  title?: string;
}) {
  const items = ids
    ? ids.map((id) => FAQ_ITEMS.find((item) => item.id === id)!)
    : FAQ_ITEMS;

  return (
    <section
      aria-labelledby={`faq-heading-${page}`}
      className="border-t border-border-light py-12 sm:py-20 dark:border-border-dark"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <h2
          id={`faq-heading-${page}`}
          className="text-center text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl"
        >
          {title}
        </h2>
        <div className="mt-10 divide-y divide-border-light rounded-lg border border-border-light bg-white dark:divide-border-dark dark:border-border-dark dark:bg-card-dark">
          {items.map((item) => (
            <details
              key={item.id}
              className="group px-5"
              onToggle={(e) => {
                if (e.currentTarget.open) {
                  track("faq_open", { page, question: item.id });
                }
              }}
            >
              <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium text-slate-900 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-white [&::-webkit-details-marker]:hidden">
                {item.q}
                <svg
                  className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-45"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 5v14m-7-7h14"
                  />
                </svg>
              </summary>
              <p className="pb-5 text-slate-600 dark:text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
