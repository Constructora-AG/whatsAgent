import type { JWT } from 'next-auth/jwt';
import { prisma } from '@/lib/prisma';

// The role and company are copied into the JWT at sign-in. Without this, a
// role change made by an admin (e.g. Asesor → Admin) only took effect after
// the person signed out and back in. We re-read them from the database at most
// every REFRESH_MS, so changes apply within seconds without a query per request.
const REFRESH_MS = 30_000;

export async function refreshTokenFromDb(token: JWT | null): Promise<JWT | null> {
    if (!token?.id) return token;
    const checkedAt = typeof token.roleCheckedAt === 'number' ? token.roleCheckedAt : 0;
    if (Date.now() - checkedAt < REFRESH_MS) return token;

    try {
        const user = await prisma.user.findUnique({
            where: { id: token.id },
            select: { role: true, companyId: true },
        });
        // Account deleted: end the session.
        if (!user) return null;
        return { ...token, role: user.role, companyId: user.companyId, roleCheckedAt: Date.now() };
    } catch (err) {
        // A transient DB error must not log people out; keep the current token.
        console.error('[auth] could not refresh role:', err);
        return token;
    }
}
