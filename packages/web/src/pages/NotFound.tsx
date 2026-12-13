import { Link } from "react-router-dom";
import { Button } from "@/components/ui";
import { useSEO } from "@/hooks/useSEO";

/**
 * Cualquier ruta que no existe. Vercel sirve el SPA con un 200 en todas las
 * URLs, así que el `noindex` es lo que evita que Google las indexe como
 * copias de la home.
 */
export function NotFoundPage() {
  useSEO({ title: "Página no encontrada", noindex: true });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface-light px-4 text-center dark:bg-surface-dark">
      <p className="text-sm font-semibold text-primary">Error 404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
        Esta página no existe
      </h1>
      <p className="mt-4 max-w-md text-slate-600 dark:text-slate-400">
        Puede que el enlace esté mal escrito o que la página se haya movido.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <Link to="/">
          <Button>Ir al inicio</Button>
        </Link>
        <Link
          to="/pricing"
          className="text-sm font-medium text-primary hover:underline"
        >
          Ver planes y precios
        </Link>
      </div>
    </main>
  );
}
