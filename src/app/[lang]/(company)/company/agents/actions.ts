'use server';

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';

const ASSIGNABLE_ROLES = [Role.AGENT, Role.SUPERVISOR] as const;

// Roles an admin can switch an existing member between (includes promoting to /
// demoting from COMPANY_ADMIN). Only admins may create another admin.
const MANAGEABLE_ROLES = [Role.AGENT, Role.SUPERVISOR, Role.COMPANY_ADMIN] as const;
type ManageableRole = typeof MANAGEABLE_ROLES[number];

function parseRole(value: FormDataEntryValue | null): ManageableRole {
    if (value === Role.COMPANY_ADMIN) return Role.COMPANY_ADMIN;
    if (value === Role.SUPERVISOR) return Role.SUPERVISOR;
    return Role.AGENT;
}

export async function createAgent(prevState: string | undefined, formData: FormData) {
    const session = await auth();

    if (!session?.user?.companyId) {
        return 'Error: Tu sesión expiró. Vuelve a iniciar sesión.';
    }
    const isAdmin = session.user.role === Role.COMPANY_ADMIN;
    const isSupervisor = session.user.role === Role.SUPERVISOR;
    if (!isAdmin && !isSupervisor) {
        return 'Error: No tienes permiso para invitar asesores.';
    }

    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    // Supervisors can only add plain agents; admins can also create supervisors and admins.
    const role = isAdmin ? parseRole(formData.get('role')) : Role.AGENT;

    if (!name || !email || !password) {
        return 'Error: Completa todos los campos.';
    }

    try {
        const existingUser = await prisma.user.findUnique({
            where: { email },
        });

        if (existingUser) {
            return 'Error: Ya hay una cuenta con ese correo.';
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await prisma.user.create({
            data: {
                name,
                email,
                passwordHash: hashedPassword,
                role,
                companyId: session.user.companyId,
            },
        });

        revalidatePath('/[lang]/company/agents', 'page');
        return 'Success: Asesor invitado.';
    } catch (error) {
        console.error('Failed to create user:', error);
        return 'Error: No se pudo crear la cuenta. Vuelve a intentarlo.';
    }
}

export async function updateAgent(prevState: string | undefined, formData: FormData) {
    const session = await auth();
    if (!session?.user?.companyId) return 'Error: Tu sesión expiró. Vuelve a iniciar sesión.';
    if (session.user.role !== Role.COMPANY_ADMIN) {
        return 'Error: Solo un administrador puede editar asesores.';
    }

    const id = formData.get('id') as string;
    const name = formData.get('name') as string;
    const email = formData.get('email') as string;

    if (!id || !name || !email) return 'Error: Completa todos los campos.';

    try {
        await prisma.user.update({
            where: {
                id,
                companyId: session.user.companyId,
                role: { in: [...ASSIGNABLE_ROLES] },
            },
            data: { name, email },
        });

        revalidatePath('/[lang]/company/agents', 'page');
        return 'Success: Cambios guardados.';
    } catch (error) {
        console.error('Failed to update user:', error);
        return 'Error: No se pudieron guardar los cambios.';
    }
}

export async function setUserRole(id: string, role: ManageableRole) {
    const session = await auth();
    if (!session?.user?.companyId) {
        throw new Error('Unauthorized');
    }
    if (session.user.role !== Role.COMPANY_ADMIN) {
        throw new Error('Only company admins can change roles');
    }
    if (id === session.user.id) {
        throw new Error('Cannot change your own role');
    }
    if (!MANAGEABLE_ROLES.includes(role)) {
        throw new Error('Invalid role');
    }

    await prisma.user.update({
        where: {
            id,
            companyId: session.user.companyId,
            role: { in: [...MANAGEABLE_ROLES] },
        },
        data: { role },
    });

    revalidatePath('/[lang]/company/agents', 'page');
}

export async function toggleAgentStatus(id: string, isActive: boolean) {
    const session = await auth();
    if (!session?.user?.companyId) {
        throw new Error('Unauthorized');
    }
    if (session.user.role !== Role.COMPANY_ADMIN) {
        throw new Error('Only company admins can toggle user status');
    }

    try {
        await prisma.user.update({
            where: {
                id,
                companyId: session.user.companyId,
                role: { in: [...ASSIGNABLE_ROLES] },
            },
            data: { active: isActive },
        });
        revalidatePath('/[lang]/company/agents', 'page');
    } catch {
        throw new Error('Failed to update user status');
    }
}

export async function deleteAgent(id: string) {
    const session = await auth();
    if (!session?.user?.companyId) return 'Error: Tu sesión expiró. Vuelve a iniciar sesión.';
    if (session.user.role !== Role.COMPANY_ADMIN) {
        return 'Error: Solo un administrador puede eliminar asesores.';
    }

    try {
        await prisma.user.delete({
            where: {
                id,
                companyId: session.user.companyId,
                role: { in: [...ASSIGNABLE_ROLES] },
            },
        });

        revalidatePath('/[lang]/company/agents', 'page');
        return 'Success: Asesor eliminado.';
    } catch {
        return 'Error: No se pudo eliminar el asesor.';
    }
}
