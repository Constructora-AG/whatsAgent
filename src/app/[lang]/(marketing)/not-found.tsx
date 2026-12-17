import Link from 'next/link'
import { StatusScreen, STATUS_PRIMARY } from '@/components/status-screen'

export default function NotFound() {
  return (
    <StatusScreen fullScreen kind="not-found" title="Página no encontrada" description="La página que buscas no existe o cambió de lugar.">
      <Link href="/es/login" className={STATUS_PRIMARY}>Ir a iniciar sesión</Link>
    </StatusScreen>
  )
}
