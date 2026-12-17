'use client'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="es">
      <body className="flex min-h-screen items-center justify-center bg-[#F6F6F3] p-6 text-[#1C1F1D]" style={{ fontFamily: 'system-ui, sans-serif' }}>
        <div className="w-full max-w-md space-y-4 rounded-[28px] bg-white p-10 text-center">
          <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-[20px] bg-[#FEF3C7] text-[#B45309] text-xl font-bold">!</div>
          <h2 className="text-xl font-semibold">Algo salió mal</h2>
          <p className="mx-auto max-w-sm text-sm text-[#5E625B]">
            Ocurrió un error inesperado. Por favor intenta de nuevo.
          </p>
          <button
            onClick={reset}
            className="inline-flex items-center justify-center h-11 rounded-full bg-[#6F7508] px-6 text-sm font-medium text-white hover:bg-[#5C6106] transition-colors"
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  )
}
