'use client'

import { StatusScreen, STATUS_PRIMARY } from '@/components/status-screen'

export default function AuthError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusScreen fullScreen kind="error" title="No pudimos iniciar sesión" description="Ocurrió un error al validar tu acceso. Intenta de nuevo.">
      <button type="button" onClick={reset} className={STATUS_PRIMARY}>Reintentar</button>
    </StatusScreen>
  )
}
