import { env } from "@/lib/env";

/**
 * Calls to the API's public endpoints (/api/public/*) from pages without a
 * session. The regular apiClient always asks Auth0 for a token and sends
 * visitors to the login when there is none.
 */
export class PublicApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${env.API_URL}/public${path}`, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new PublicApiError(
      (body as { error?: string }).error || "No se ha podido completar la petición",
      response.status,
    );
  }
  return body as T;
}

export const publicApi = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data: unknown) =>
    request<T>(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
};
