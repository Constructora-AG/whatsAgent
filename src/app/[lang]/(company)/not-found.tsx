import Link from 'next/link'
import { StatusScreen, STATUS_PRIMARY } from '@/components/status-screen'

export default function CompanyNotFound() {
  return (
    <StatusScreen kind="not-found" title="Página no encontrada" description="La página que buscas no existe o cambió de lugar.">
      <Link href="/es/company" className={STATUS_PRIMARY}>Volver al inicio</Link>
    </StatusScreen>
  )
}
