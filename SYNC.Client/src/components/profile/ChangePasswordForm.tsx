
import { useState } from 'react';
import type { FormEvent } from 'react';
import { changePassword } from '../../api/profile';
import {
    Eye,
    EyeOff,
    KeyRound,
    LockKeyhole,
    ChevronDown,
} from 'lucide-react';

export default function ChangePasswordForm() {
    const [expanded, setExpanded] = useState(false);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        setMessage('');
        setError('');

        if (newPassword.length < 8) {
            setError('Nowe hasło musi zawierać minimum 8 znaków.');
            return;
        }

        if (newPassword.length > 72) {
            setError('Nowe hasło może mieć najwyżej 72 znaki.');
            return;
        }

        if (newPassword === currentPassword) {
            setError('Nowe hasło musi różnić się od obecnego.');
            return;
        }

        if (newPassword !== confirmPassword) {
            setError('Nowe hasła nie są identyczne.');
            return;
        }

        setSubmitting(true);

        try {
            await changePassword({
                currentPassword,
                newPassword,
                confirmPassword,
            });

            setMessage('Hasło zostało pomyślnie zmienione.');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');

            setShowCurrent(false);
            setShowNew(false);
            setShowConfirm(false);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Wystąpił błąd podczas zmiany hasła.'
            );
        } finally {
            setSubmitting(false);
        }
    };

    const inputClass =
        'w-full rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-3 pr-12 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100';

    const PasswordField = ({
        label,
        value,
        onChange,
        visible,
        setVisible,
        minLength,
        maxLength,
    }: {
        label: string;
        value: string;
        onChange: (value: string) => void;
        visible: boolean;
        setVisible: (value: boolean) => void;
        minLength?: number;
        maxLength?: number;
    }) => (
        <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
                {label}
            </label>

            <div className="relative">
                <input
                    type={visible ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    required
                    minLength={minLength}
                    maxLength={maxLength}
                    className={inputClass}
                    placeholder="Wpisz hasło"
                    autoComplete="off"
                />

                <button
                    type="button"
                    onClick={() => setVisible(!visible)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-blue-100 hover:text-blue-600"
                    aria-label={visible ? 'Ukryj hasło' : 'Pokaż hasło'}
                >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
            </div>
        </div>
    );

    return (
        <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
            <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-blue-50/50"
            >
                <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                        <KeyRound size={18} strokeWidth={1.8} />
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold text-slate-800">
                            Zmiana hasła
                        </h2>
                        <p className="mt-0.5 text-sm text-slate-500">
                            Zaktualizuj hasło do swojego konta
                        </p>
                    </div>
                </div>

                <ChevronDown
                    size={18}
                    className={`text-slate-400 transition-transform duration-300 ${
                        expanded ? 'rotate-180' : ''
                    }`}
                />
            </button>

            {expanded && (
                <div className="border-t border-blue-50 px-4 py-4">
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <PasswordField
                            label="Obecne hasło"
                            value={currentPassword}
                            onChange={setCurrentPassword}
                            visible={showCurrent}
                            setVisible={setShowCurrent}
                        />

                        <div>
                            <PasswordField
                                label="Nowe hasło"
                                value={newPassword}
                                onChange={setNewPassword}
                                visible={showNew}
                                setVisible={setShowNew}
                                minLength={8}
                                maxLength={72}
                            />

                            <p className="mt-2 text-xs text-slate-400">
                                Od 8 do 72 znaków. Litery, cyfry i znaki specjalne są dozwolone, żaden z nich nie jest wymagany. Nowe hasło musi różnić się od obecnego.
                            </p>
                        </div>

                        <PasswordField
                            label="Potwierdź nowe hasło"
                            value={confirmPassword}
                            onChange={setConfirmPassword}
                            visible={showConfirm}
                            setVisible={setShowConfirm}
                            minLength={8}
                            maxLength={72}
                        />

                        {message && (
                            <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                                {message}
                            </div>
                        )}

                        {error && (
                            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                                {error}
                            </div>
                        )}

                        <div className="flex justify-end border-t border-blue-50 pt-4">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <LockKeyhole size={16} />
                                {submitting ? 'Zapisywanie...' : 'Zmień hasło'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    );
}
