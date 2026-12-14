import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui";
import { usePublicZones, useZoneAlert } from "@/hooks/usePublicZones";
import { PublicApiError } from "@/lib/publicApi";
import { track, trackOnce } from "@/lib/analytics";
import type { PublicZone } from "@/types";

/** Zones shown before "Ver las N zonas": 12 on wide screens, 6 on phones. */
const INITIAL = 12;
const INITIAL_MOBILE = 6;

/** Case- and accent-insensitive text for searching. */
const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const count = (n: number) => n.toLocaleString("es-ES");

/**
 * "Zonas disponibles": the real lists with their figures, a search box and,
 * for zones we don't cover yet, an "avísame" form for visitors without an
 * account.
 */
export function Zones() {
  const { data, isLoading, isError } = usePublicZones();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const q = fold(query);
  const matches = useMemo(() => {
    if (!data) return [];
    if (!q) return data.zones;
    return data.zones.filter(
      (z) => fold(z.name).includes(q) || fold(z.location).includes(q),
    );
  }, [data, q]);

  const searching = q.length > 0;
  const collapsed = !searching && !showAll;
  const visible = collapsed ? matches.slice(0, INITIAL) : matches;
  const noMatch = Boolean(data) && searching && matches.length === 0;

  // Which zones people look for and we don't have: once per search term
  useEffect(() => {
    if (!noMatch || q.length < 3) return;
    const timer = setTimeout(() => {
      trackOnce(`zones_empty:${q}`, "zones_search_empty", { query: q.slice(0, 40) });
    }, 800);
    return () => clearTimeout(timer);
  }, [noMatch, q]);

  return (
    <section
      id="zonas"
      aria-labelledby="zones-heading"
      className="scroll-mt-8 border-t border-border-light py-12 sm:py-20 dark:border-border-dark"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <h2
          id="zones-heading"
          className="text-center text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl"
        >
          ¿Hay lista de tu zona?
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600 dark:text-slate-400">
          {data
            ? `${count(data.totals.zones)} zonas con ${count(data.totals.properties)} inmuebles de particulares. Busca la tuya.`
            : "Busca tu ciudad, comarca o barrio."}
        </p>

        <div className="mx-auto mt-8 max-w-md">
          <label htmlFor="zone-search" className="sr-only">
            Busca tu zona
          </label>
          <input
            id="zone-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ej.: Sabadell, Madrid, Eixample…"
            autoComplete="off"
            className="h-12 w-full rounded-lg border border-border-light bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 dark:border-border-dark dark:bg-card-dark dark:text-white"
          />
        </div>

        {isLoading && (
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        )}

        {data && visible.length > 0 && (
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((zone, i) => (
              <ZoneCard
                key={`${zone.name}|${zone.location}`}
                zone={zone}
                className={collapsed && i >= INITIAL_MOBILE ? "hidden sm:block" : ""}
              />
            ))}
          </ul>
        )}

        {data && collapsed && matches.length > INITIAL_MOBILE && (
          <div className={`mt-6 text-center ${matches.length <= INITIAL ? "sm:hidden" : ""}`}>
            <button
              type="button"
              onClick={() => {
                setShowAll(true);
                track("zones_show_all", { zones: matches.length });
              }}
              className="min-h-[44px] px-4 text-sm font-medium text-primary hover:underline dark:text-slate-200"
            >
              Ver las {matches.length} zonas
            </button>
          </div>
        )}

        {noMatch && (
          <p className="mt-8 text-center text-slate-600 dark:text-slate-400">
            Todavía no tenemos lista de <strong>«{query.trim()}»</strong>. Déjanos
            tu email y te avisamos cuando la abramos.
          </p>
        )}

        <ZoneAlertForm
          key={noMatch ? `prefill:${q}` : "blank"}
          initialZone={noMatch ? query.trim() : ""}
          highlighted={noMatch}
          catalogueLoaded={Boolean(data) && !isError}
        />
      </div>
    </section>
  );
}

function ZoneCard({ zone, className = "" }: { zone: PublicZone; className?: string }) {
  const showLocation = fold(zone.location) !== fold(zone.name);
  return (
    <li
      className={`rounded-lg border border-border-light bg-white p-4 dark:border-border-dark dark:bg-card-dark ${className}`}
    >
      <p className="font-semibold text-slate-900 dark:text-white">{zone.name}</p>
      {showLocation && (
        <p className="truncate text-sm text-slate-500">{zone.location}</p>
      )}
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        <strong className="text-slate-900 dark:text-white">{count(zone.properties)}</strong>{" "}
        inmuebles
        {zone.newLast30Days > 0 && (
          <span className="text-accent"> · {count(zone.newLast30Days)} nuevos en 30 días</span>
        )}
      </p>
    </li>
  );
}

function ZoneAlertForm({
  initialZone,
  highlighted,
  catalogueLoaded,
}: {
  initialZone: string;
  highlighted: boolean;
  catalogueLoaded: boolean;
}) {
  const alert = useZoneAlert();
  const [email, setEmail] = useState("");
  const [zone, setZone] = useState(initialZone);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [sentTo, setSentTo] = useState<{ email: string; zone: string } | null>(null);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    alert.mutate(
      { email, zone, consent, website },
      {
        onSuccess: () => {
          track("zone_alert_submit", {
            source: highlighted ? "search_empty" : "form",
          });
          setSentTo({ email, zone });
        },
        onError: (err) => {
          track("zone_alert_error", {
            status: err instanceof PublicApiError ? err.status : 0,
          });
        },
      },
    );
  };

  const error =
    alert.error instanceof PublicApiError && alert.error.status === 429
      ? "Has enviado varias solicitudes seguidas. Prueba de nuevo dentro de un rato."
      : alert.error
        ? alert.error.message
        : null;

  return (
    <div
      className={`mx-auto mt-10 max-w-xl rounded-lg border p-5 sm:p-6 ${
        highlighted
          ? "border-accent bg-accent/5"
          : "border-border-light bg-white dark:border-border-dark dark:bg-card-dark"
      }`}
    >
      {sentTo ? (
        <p className="text-slate-700 dark:text-slate-300" role="status">
          Hecho. Te escribiremos a <strong>{sentTo.email}</strong> en cuanto
          abramos <strong>{sentTo.zone}</strong>. Solo ese email.
        </p>
      ) : (
        <form onSubmit={onSubmit}>
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {catalogueLoaded ? "¿No está tu zona?" : "¿Buscas una zona concreta?"}
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Te avisamos por email cuando abramos una lista allí. No hace falta
            crear cuenta.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="alert-zone" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Zona
              </label>
              <input
                id="alert-zone"
                required
                minLength={2}
                maxLength={120}
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="Ciudad, comarca o barrio"
                className="mt-1 h-11 w-full rounded-lg border border-border-light bg-white px-3 text-base text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 dark:border-border-dark dark:bg-card-dark dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="alert-email" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Email
              </label>
              <input
                id="alert-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="mt-1 h-11 w-full rounded-lg border border-border-light bg-white px-3 text-base text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 dark:border-border-dark dark:bg-card-dark dark:text-white"
              />
            </div>
          </div>
          {/* Honeypot: off-screen for people, bots fill it in */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="alert-website">Web</label>
            <input
              id="alert-website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-border-light text-primary focus:ring-primary"
            />
            <span>
              Acepto que InmoCapt guarde mi email para avisarme una sola vez
              cuando abra esta zona, según la{" "}
              <Link to="/legal/privacidad" className="text-primary underline">
                política de privacidad
              </Link>
              .
            </span>
          </label>
          {error && (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="mt-4" disabled={alert.isPending}>
            {alert.isPending ? "Enviando…" : "Avísame"}
          </Button>
        </form>
      )}
    </div>
  );
}
