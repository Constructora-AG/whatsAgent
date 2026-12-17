import Link from 'next/link'
import { StatusScreen, STATUS_PRIMARY } from '@/components/status-screen'

// URL que no existe en ninguna sección.
export default function RootNotFound() {
  return (
    <StatusScreen fullScreen kind="not-found" title="Página no encontrada" description="La página que buscas no existe o cambió de lugar.">
      <Link href="/es/company" className={STATUS_PRIMARY}>Volver al inicio</Link>
    </StatusScreen>
  )
}
