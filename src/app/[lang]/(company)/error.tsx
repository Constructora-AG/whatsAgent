'use client'

import { StatusScreen, STATUS_PRIMARY } from '@/components/status-screen';

export default function CompanyError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusScreen
      kind="error"
      title="Algo salió mal"
      description="No se pudo cargar esta sección. Intenta de nuevo; si sigue pasando, avísale al administrador."
      detail={error?.digest ? `Código: ${error.digest}` : undefined}
    >
      <button type="button" onClick={reset} className={STATUS_PRIMARY}>Reintentar</button>
    </StatusScreen>
  )
}
