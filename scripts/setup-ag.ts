/**
 * Arranque de una base de datos nueva para AG Constructora: empresa, administradores y agente de ventas.
 * Idempotente (se puede correr varias veces). Todo sale del entorno, nada va en el código:
 *
 *   DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... [ADMIN_NAME=...] \
 *   [SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=...] pnpm exec tsx scripts/setup-ag.ts
 */
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const COMPANY_ID = 'agconstructora';

import { AGENT_TYPE_CONFIGS } from '../src/lib/ai-agent-types';

const SALES_PROMPT = AGENT_TYPE_CONFIGS.SALES.defaultPrompt;

async function main() {
    const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME, SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD } = process.env;
    if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
        throw new Error('Faltan DATABASE_URL, ADMIN_EMAIL o ADMIN_PASSWORD.');
    }
    if (ADMIN_PASSWORD.length < 10) throw new Error('ADMIN_PASSWORD debe tener al menos 10 caracteres.');

    const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL);
    const pool = new Pool({ connectionString: DATABASE_URL.replace(/[?&]sslmode=[^&]*/, ''), ssl: isLocal ? false : { rejectUnauthorized: false } });
    const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

    try {
        const company = await prisma.company.upsert({
            where: { id: COMPANY_ID },
            update: {},
            create: { id: COMPANY_ID, name: 'AG Constructora', status: 'ACTIVE' },
        });
        console.log('Empresa:', company.name);

        const adminEmail = ADMIN_EMAIL.trim().toLowerCase();
        await prisma.user.upsert({
            where: { email: adminEmail },
            update: { role: Role.COMPANY_ADMIN, companyId: company.id },
            create: {
                email: adminEmail,
                name: ADMIN_NAME || 'Administrador AG Constructora',
                role: Role.COMPANY_ADMIN,
                companyId: company.id,
                passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
            },
        });
        console.log('Administrador:', adminEmail);

        if (SUPERADMIN_EMAIL && SUPERADMIN_PASSWORD) {
            const email = SUPERADMIN_EMAIL.trim().toLowerCase();
            await prisma.user.upsert({
                where: { email },
                update: { role: Role.COMPANY_ADMIN, companyId: company.id },
                create: { email, name: 'Soporte técnico', role: Role.COMPANY_ADMIN, companyId: company.id, passwordHash: await bcrypt.hash(SUPERADMIN_PASSWORD, 10) },
            });
            console.log('Usuario de soporte:', email);
        }

        const existingAgent = await prisma.aiAgent.findFirst({ where: { companyId: company.id, agentType: 'SALES' } });
        if (!existingAgent) {
            const agent = await prisma.aiAgent.create({
                data: {
                    companyId: company.id,
                    name: 'Asesora AG Constructora',
                    agentType: 'SALES',
                    systemPrompt: SALES_PROMPT,
                    model: 'gpt-5.4-mini',
                    temperature: 0.5,
                    bufferSeconds: 8,
                    transferKeywords: ['asesor', 'humano', 'persona', 'hablar con alguien'],
                    dataCaptureEnabled: false,
                    active: true,
                },
            });
            console.log('Agente IA creado:', agent.name, `(${agent.id})`);
        } else {
            console.log('Agente IA ya existe:', existingAgent.name);
        }
    } finally {
        await prisma.$disconnect();
        await pool.end();
    }
}

main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
});
