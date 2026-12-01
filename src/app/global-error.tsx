"use client";
/** Último recurso: erro no próprio layout raiz. Precisa renderizar <html>. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui", padding: "4rem", textAlign: "center" }}>
        <h2>Algo deu muito errado</h2>
        <p>Nada foi gravado pela metade. {error.digest && <code>ref: {error.digest}</code>}</p>
        <button onClick={reset} style={{ marginTop: "1rem", padding: "0.5rem 1rem" }}>
          Tentar de novo
        </button>
      </body>
    </html>
  );
}
