'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, Check, User, Lock, Eye, EyeOff } from "lucide-react";
import { updateProfile, changePassword } from './actions';
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface ProfileFormProps {
    user: {
        id: string;
        name: string | null;
        email: string;
        createdAt: Date;
    };
}

export function ProfileForm({ user }: ProfileFormProps) {
    const [name, setName] = useState(user.name || '');
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState('');

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [changingPw, setChangingPw] = useState(false);
    const [pwSuccess, setPwSuccess] = useState(false);
    const [pwError, setPwError] = useState('');
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const handleSaveProfile = async () => {
        setSaving(true);
        setError('');
        setSaved(false);
        try {
            const result = await updateProfile({ name: name.trim() });
            if (result.success) {
                setSaved(true);
                setTimeout(() => setSaved(false), 3000);
            } else {
                setError(result.message || 'Error al guardar');
            }
        } catch {
            setError('Error inesperado');
        } finally {
            setSaving(false);
        }
    };

    const handleChangePassword = async () => {
        setChangingPw(true);
        setPwError('');
        setPwSuccess(false);
        try {
            const result = await changePassword({ currentPassword, newPassword, confirmPassword });
            if (result.success) {
                setPwSuccess(true);
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                setTimeout(() => setPwSuccess(false), 3000);
            } else {
                setPwError(result.message || 'Error al cambiar contraseña');
            }
        } catch {
            setPwError('Error inesperado');
        } finally {
            setChangingPw(false);
        }
    };

    const initials = (user.name || user.email).split(/\s+/).filter((w) => /^\p{L}/u.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    const since = new Date(user.createdAt).toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });

    return (
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
            {/* Ficha */}
            <aside className="flex flex-col items-center rounded-[28px] bg-white p-7 text-center shadow-[0_2px_2px_rgba(28,31,29,0.04)] lg:sticky lg:top-6">
                <Avatar className="h-24 w-24">
                    <AvatarFallback className="bg-[#EFF2C4] text-2xl font-semibold text-primary">{initials || '?'}</AvatarFallback>
                </Avatar>
                <p className="mt-4 text-lg font-semibold tracking-[-0.01em] text-foreground">{name.trim() || user.name || user.email}</p>
                <p className="mt-0.5 max-w-full truncate text-sm text-muted-foreground">{user.email}</p>
                <p className="mt-5 w-full rounded-[18px] bg-[#F6F6F3] px-4 py-3 text-xs text-muted-foreground">Miembro desde {since}</p>
            </aside>

            <div className="min-w-0 space-y-6">
            {/* Profile Info */}
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F7F8E6] text-primary">
                            <User className="h-[18px] w-[18px]" strokeWidth={1.7} fill="currentColor" fillOpacity={0.12} />
                        </span>
                        <div>
                            <CardTitle>Información personal</CardTitle>
                            <CardDescription>Actualiza tu nombre y revisa tu información.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="name">Nombre</Label>
                            <Input
                                id="name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Tu nombre"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <Input
                                id="email"
                                value={user.email}
                                disabled
                                className="bg-[#F6F6F3] text-muted-foreground"
                            />
                            <p className="text-[11px] text-muted-foreground">El email no se puede cambiar.</p>
                        </div>
                    </div>

                    {error && <p className="text-sm text-destructive">{error}</p>}

                    <div className="flex justify-end">
                        <Button onClick={handleSaveProfile} disabled={saving || name.trim() === (user.name || '')}>
                            {saving ? (
                                <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Guardando...</>
                            ) : saved ? (
                                <><Check className="h-4 w-4 mr-2" /> Guardado</>
                            ) : (
                                'Guardar cambios'
                            )}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Change Password */}
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFEFEF] text-[#6A6969]">
                            <Lock className="h-[18px] w-[18px]" strokeWidth={1.7} fill="currentColor" fillOpacity={0.12} />
                        </span>
                        <div>
                            <CardTitle>Cambiar contraseña</CardTitle>
                            <CardDescription>Ingresa tu contraseña actual para establecer una nueva.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="currentPassword">Contraseña actual</Label>
                        <div className="relative">
                            <Input
                                id="currentPassword"
                                type={showCurrent ? 'text' : 'password'}
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder="Ingresa tu contraseña actual"
                            />
                            <button
                                type="button"
                                onClick={() => setShowCurrent(!showCurrent)}
                                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-[#EEEEEA] hover:text-foreground"
                            >
                                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="newPassword">Nueva contraseña</Label>
                            <div className="relative">
                                <Input
                                    id="newPassword"
                                    type={showNew ? 'text' : 'password'}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Mínimo 8 caracteres"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowNew(!showNew)}
                                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-[#EEEEEA] hover:text-foreground"
                                >
                                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
                            <div className="relative">
                                <Input
                                    id="confirmPassword"
                                    type={showConfirm ? 'text' : 'password'}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Repite la nueva contraseña"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirm(!showConfirm)}
                                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-[#EEEEEA] hover:text-foreground"
                                >
                                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>
                    </div>

                    {newPassword && newPassword.length < 8 && (
                        <p className="text-xs text-[#B45309]">La contraseña debe tener al menos 8 caracteres</p>
                    )}
                    {confirmPassword && newPassword !== confirmPassword && (
                        <p className="text-xs text-destructive">Las contraseñas no coinciden</p>
                    )}

                    {pwError && <p className="text-sm text-destructive">{pwError}</p>}
                    {pwSuccess && <p className="text-sm text-[#16A34A]">Contraseña actualizada correctamente</p>}

                    <div className="flex justify-end">
                        <Button
                            onClick={handleChangePassword}
                            disabled={changingPw || !currentPassword || !newPassword || newPassword.length < 8 || newPassword !== confirmPassword}
                            variant="outline"
                        >
                            {changingPw ? (
                                <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Cambiando...</>
                            ) : (
                                'Cambiar contraseña'
                            )}
                        </Button>
                    </div>
                </CardContent>
            </Card>
            </div>
        </div>
    );
}
