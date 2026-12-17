'use client';

import { Button } from '@/components/ui/button';
import { User, Menu, PanelLeft, ChevronDown } from 'lucide-react';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import Image from 'next/image';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Sidebar, TagData, SidebarDict, ChannelInboxData } from './sidebar';
import { StatusSelector } from './status-selector';
import { LanguageSwitcher } from '@/components/language-switcher';
import { useState } from 'react';
import { updateUserStatus } from '@/lib/user-status';
import { NAV_PANEL_EVENT } from './app-nav';

export interface HeaderDict {
    myAccount: string;
    profile: string;
    signOut: string;
}

interface DashboardHeaderProps {
    title: string;
    lang: string;
    role: 'company' | 'supervisor' | 'agent';
    tags?: TagData[];
    channels?: ChannelInboxData[];
    userStatus?: 'ONLINE' | 'BUSY' | 'OFFLINE';
    userName?: string;
    userEmail?: string;
    dict?: HeaderDict;
    sidebarDict?: SidebarDict;
}

const defaultDict: HeaderDict = {
    myAccount: 'Mi Cuenta',
    profile: 'Perfil',
    signOut: 'Cerrar sesión',
};

export function DashboardHeader({ title, lang, role, tags = [], channels = [], userStatus = 'OFFLINE', userName, userEmail, dict, sidebarDict }: DashboardHeaderProps) {
    const [open, setOpen] = useState(false);
    const initial = userName ? userName.charAt(0).toUpperCase() : null;
    const t = dict || defaultDict;

    return (
        <header className="flex h-16 shrink-0 items-center gap-2 sm:gap-3 border-b border-[#EBECE6] bg-background px-3 sm:px-6 lg:px-8 lg:h-[72px] justify-between">
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 lg:hidden"
                    >
                        <Menu className="h-5 w-5" />
                        <span className="sr-only">Toggle navigation menu</span>
                    </Button>
                </SheetTrigger>
                <SheetContent side="left" className="flex flex-col p-0 w-[280px]">
                    <Sidebar
                        role={role}
                        lang={lang}
                        tags={tags}
                        channels={channels}
                        className="border-none w-full"
                        onLinkClick={() => setOpen(false)}
                        dict={sidebarDict}
                    />
                </SheetContent>
            </Sheet>

            <div className="flex-1 min-w-0 lg:hidden">
                <div className="flex items-center">
                    <Image src="/favicon.png" alt="AG Constructora" width={32} height={32} className="h-8 w-8 rounded-lg sm:hidden" priority />
                    <Image src="/logo.png" alt="AG Constructora" width={51} height={32} className="hidden sm:block h-8 w-auto max-w-none shrink-0" priority />
                </div>
            </div>

            <div className="hidden lg:flex flex-1 items-center gap-3">
                <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event(NAV_PANEL_EVENT))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E4E5DF] bg-white text-foreground/70 hover:text-primary hover:border-[#E2E79A] transition-colors"
                    aria-label={sidebarDict?.togglePanel ?? 'Mostrar u ocultar el menú'}
                    title={sidebarDict?.togglePanel ?? 'Mostrar u ocultar el menú'}
                >
                    <PanelLeft className="h-[18px] w-[18px]" strokeWidth={1.6} />
                </button>
                <span className="sr-only">{title}</span>
            </div>

            <LanguageSwitcher />

            <StatusSelector initialStatus={userStatus} />

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="flex items-center gap-3 rounded-full py-1 pl-1 pr-1 sm:pl-3 text-sm text-foreground hover:bg-white transition-colors"
                    >
                        {userName && <span className="hidden sm:block max-w-[160px] truncate">{userName}</span>}
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFF2C4] text-primary ring-2 ring-white">
                            {initial ? (
                                <span className="text-sm font-semibold">{initial}</span>
                            ) : (
                                <User className="h-5 w-5" />
                            )}
                        </span>
                        <ChevronDown className="hidden sm:block h-4 w-4 text-muted-foreground" />
                        <span className="sr-only">{t.myAccount}</span>
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel>
                        <div>
                            <p>{t.myAccount}</p>
                            {userEmail && <p className="text-xs font-normal text-muted-foreground">{userEmail}</p>}
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem>
                        <Link
                            href={
                                role === 'agent'
                                    ? `/${lang}/agent/profile`
                                    : role === 'supervisor'
                                        ? `/${lang}/company/profile`
                                        : `/${lang}/company/settings`
                            }
                            className="w-full"
                        >
                            {t.profile}
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={async () => {
                        await updateUserStatus('OFFLINE');
                        signOut();
                    }}>
                        {t.signOut}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </header>
    );
}
