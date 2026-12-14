import { useMutation, useQuery } from "@tanstack/react-query";
import { publicApi } from "@/lib/publicApi";
import type { PublicZones, ZoneAlertInput } from "@/types";

/** Zones with a list, with aggregated figures (landing). */
export function usePublicZones() {
  return useQuery({
    queryKey: ["public", "zones"],
    queryFn: async () =>
      (await publicApi.get<{ data: PublicZones }>("/zones")).data,
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });
}

/** "Avísame cuando abráis mi zona" (no account). */
export function useZoneAlert() {
  return useMutation({
    mutationFn: (input: ZoneAlertInput) =>
      publicApi.post<{ ok: true }>("/zone-alerts", input),
  });
}
