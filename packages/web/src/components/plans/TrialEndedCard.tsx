import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, CardContent } from "@/components/ui";
import { usePlanCheckout, usePlans } from "@/hooks/usePlan";
import { formatPrice } from "@/lib/utils";
import { track, trackOnce } from "@/lib/analytics";
import type { ApiError } from "@/services/apiClient";
import type { TrialSummary } from "@/types";

/** The trial covers one zone, so the natural next step is Starter. */
const SUGGESTED_PLAN_ID = "starter";

/**
 * Dashboard screen once the free trial has ended: what the user got out of
 * it, and one plan to carry on with (straight to Stripe Checkout).
 */
export function TrialEndedCard({
  summary,
}: {
  summary: TrialSummary | null | undefined;
}) {
  const navigate = useNavigate();
  const { data: plans } = usePlans();
  const checkout = usePlanCheckout();
  const [error, setError] = useState<string | null>(null);

  const plan = plans?.find((p) => p.id === SUGGESTED_PLAN_ID);
  const reveals = summary?.reveals ?? 0;
  const list = summary?.list ?? null;

  useEffect(() => {
    trackOnce("trial_ended_view", "dashboard_trial_ended_view", {
      reveals,
      has_list: Boolean(list),
    });
  }, [reveals, list]);

  const handleCheckout = () => {
    if (!plan) return;
    setError(null);
    track("plan_checkout_start", {
      plan: plan.id,
      from_plan: "trial",
      location: "trial_ended",
    });
    checkout.mutate(plan.id, {
      onSuccess: (url) => {
        window.location.href = url;
      },
      onError: (err) => {
        const apiErr = err as ApiError;
        const message = apiErr.message || "Error al iniciar el pago";
        track("plan_checkout_error", {
          plan: plan.id,
          status: apiErr.status,
          reason: message,
        });
        setError(message);
      },
    });
  };

  const contacts = reveals === 1 ? "1 contacto" : `${reveals} contactos`;
  const perContact =
    plan && plan.monthlyCredits > 0
      ? formatPrice(Math.round(plan.priceCents / plan.monthlyCredits))
      : null;

  return (
    <Card className="mt-6">
      <CardContent>
        <div className="mx-auto max-w-xl py-6">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Tu prueba gratuita ha terminado
          </h3>

          {reveals > 0 ? (
            <p className="mt-3 text-slate-600 dark:text-slate-300">
              Revelaste <strong>{contacts}</strong>
              {list && (
                <>
                  {" "}
                  de <strong>{list.name}</strong>
                </>
              )}
              . Siguen guardados en tu cuenta: si contratas un plan y eliges esa
              lista, los vuelves a ver sin gastar créditos.
            </p>
          ) : (
            <p className="mt-3 text-slate-600 dark:text-slate-300">
              No llegaste a revelar ningún contacto. Con un plan tienes créditos
              cada mes para contactar con particulares que venden sin agencia.
            </p>
          )}

          {list && (list.newSinceStart > 0 || list.unseen > 0) && (
            <p className="mt-2 text-slate-600 dark:text-slate-300">
              {list.newSinceStart > 0 ? (
                <>
                  Desde que empezaste, han entrado{" "}
                  <strong>{list.newSinceStart} inmuebles nuevos</strong> en la
                  lista.
                </>
              ) : (
                <>
                  Quedan <strong>{list.unseen} inmuebles</strong> que aún no has
                  visto.
                </>
              )}
            </p>
          )}

          {plan && (
            <div className="mt-6 rounded-lg border border-primary/30 bg-primary/5 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Plan {plan.name}
                </span>
                <span className="text-slate-900 dark:text-white">
                  <strong className="text-xl">
                    {formatPrice(plan.priceCents, plan.currency?.toUpperCase())}
                  </strong>
                  <span className="text-sm text-slate-500"> / mes</span>
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {plan.maxLists === 1 ? "1 lista" : `${plan.maxLists} listas`} ·{" "}
                {plan.monthlyCredits} contactos al mes
                {perContact ? ` (unos ${perContact} por contacto)` : ""}. Sin
                permanencia.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button onClick={handleCheckout} disabled={checkout.isPending}>
                  {checkout.isPending
                    ? "Redirigiendo…"
                    : `Contratar ${plan.name}`}
                </Button>
                <button
                  type="button"
                  className="text-sm text-slate-500 underline hover:text-slate-700 dark:hover:text-slate-300"
                  onClick={() => {
                    track("dashboard_upgrade_click", { location: "trial_ended" });
                    navigate("/app/plans");
                  }}
                >
                  Ver todos los planes
                </button>
              </div>
              {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            </div>
          )}

          {!plan && (
            <Button
              className="mt-6"
              onClick={() => {
                track("dashboard_upgrade_click", { location: "trial_ended" });
                navigate("/app/plans");
              }}
            >
              Ver planes
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
