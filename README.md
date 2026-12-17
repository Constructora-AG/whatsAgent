# AG Constructora · Agentes IA de WhatsApp

Bandeja de WhatsApp de AG Constructora con agentes de IA que atienden a interesados y compradores con la información de los proyectos, y pasan a un asesor lo que necesita criterio. Incluye bandeja de asesores, difusiones con plantillas aprobadas y conexión de WhatsApp por coexistencia (el número sigue funcionando en la app WhatsApp Business).

Fork de la app de 2020Home, sin Shopify, carritos abandonados ni avisos de entrega. Ver `PRODUCT.md` y `DESIGN.md`.

## Stack
Next.js 16 · Prisma 7 (adaptador `pg`) · Auth.js · Postgres + Storage del Supabase self-hosted de AG (Coolify) · Vercel (cuenta Hobby de AG: crons diarios en `vercel.json`).

## Crons frecuentes
Vercel Hobby solo permite crons diarios. Los que corren seguido van en el crontab del VPS de AG (2.25.120.171, `/etc/cron.d/whatsagent`) y llaman la app con `Authorization: Bearer $CRON_SECRET`:
- `/api/cron/broadcasts` cada minuto (motor de difusiones)
- `/api/cron/close-presence` cada 5 minutos

Los diarios (`cleanup-docs`, `whatsapp-tokens`) siguen en `vercel.json`.

## Dónde se edita cada cosa
- Plantillas e instrucciones por defecto de los agentes: `src/lib/ai-agent-types.ts`
- Cómo responde el agente (prompt de sistema, transferencia a humano): `src/jobs/ai-agent.ts`
- La información de los proyectos se carga en cada agente (campo «Información de los proyectos»), no en el código.
- Colores y tipografía: `src/app/globals.css`, `src/app/layout.tsx`
- Pantalla de acceso: `src/app/[lang]/(auth)/auth-shell.tsx`

## Arranque de una base nueva
```bash
pnpm install
cp .env.example .env.local   # y llenar las variables
DIRECT_URL=... pnpm exec prisma migrate deploy
DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm exec tsx scripts/setup-ag.ts
pnpm dev
```
Las migraciones arrancan en `20261217000000_inicial` (una sola, generada del esquema) más el bloqueo RLS de Supabase.
