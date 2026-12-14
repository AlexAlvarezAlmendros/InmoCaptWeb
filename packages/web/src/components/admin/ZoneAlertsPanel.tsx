import { useState } from "react";
import { Button } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { useAdminLists } from "@/hooks/useAdminLists";
import { useNotifyZone, useZoneDemand } from "@/hooks/useAdminRequests";
import type { ZoneDemand } from "@/types";

/**
 * Admin: zones that visitors without an account asked for on the landing.
 * Once a zone has a list, "Avisar" emails everyone waiting for it (one email
 * each; the alerts are deleted 30 days later).
 */
export function ZoneAlertsPanel() {
  const { data: demand, isLoading, error } = useZoneDemand();

  if (isLoading || error || !demand || demand.length === 0) return null;

  return (
    <section className="rounded-lg border border-border-light bg-card-light dark:border-border-dark dark:bg-card-dark">
      <div className="border-b border-border-light p-4 dark:border-border-dark">
        <h2 className="font-semibold text-slate-900 dark:text-white">
          Avisos de zona sin cuenta
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Zonas que se han pedido desde la landing. Cuando una tenga lista,
          elige la lista y pulsa «Avisar»: cada persona recibe un único email.
        </p>
      </div>
      <ul className="divide-y divide-border-light dark:divide-border-dark">
        {demand.map((zone) => (
          <ZoneRow key={zone.zoneKey} zone={zone} />
        ))}
      </ul>
    </section>
  );
}

function ZoneRow({ zone }: { zone: ZoneDemand }) {
  const { data: lists } = useAdminLists();
  const notify = useNotifyZone();
  const [listId, setListId] = useState("");
  const [showEmails, setShowEmails] = useState(false);
  const result = notify.data?.data;

  return (
    <li className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <p className="font-medium text-slate-900 dark:text-white">{zone.zone}</p>
        <p className="text-sm text-slate-500">
          {zone.pending} esperando
          {zone.notified > 0 && ` · ${zone.notified} ya avisados`} · último{" "}
          {formatDate(zone.lastRequestedAt)}
          {zone.pending > 0 && (
            <>
              {" · "}
              <button
                type="button"
                onClick={() => setShowEmails((v) => !v)}
                className="text-primary hover:underline"
              >
                {showEmails ? "ocultar emails" : "ver emails"}
              </button>
            </>
          )}
        </p>
        {showEmails && (
          <p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-400">
            {zone.pendingEmails.join(", ")}
          </p>
        )}
        {result && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400" role="status">
            {result.sent} avisados
            {result.failed > 0 && `, ${result.failed} fallidos (vuelve a pulsar para reintentar)`}
          </p>
        )}
        {notify.error && (
          <p className="mt-1 text-sm text-red-600">{notify.error.message}</p>
        )}
      </div>
      {zone.pending > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <label htmlFor={`zone-list-${zone.zoneKey}`} className="sr-only">
            Lista para {zone.zone}
          </label>
          <select
            id={`zone-list-${zone.zoneKey}`}
            value={listId}
            onChange={(e) => setListId(e.target.value)}
            className="h-10 max-w-[16rem] rounded-lg border border-border-light bg-white px-3 text-sm dark:border-border-dark dark:bg-card-dark dark:text-white"
          >
            <option value="">Elige la lista…</option>
            {lists?.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="accent"
            disabled={!listId}
            isLoading={notify.isPending}
            onClick={() => notify.mutate({ zoneKey: zone.zoneKey, listId })}
          >
            Avisar ({zone.pending})
          </Button>
        </div>
      )}
    </li>
  );
}
