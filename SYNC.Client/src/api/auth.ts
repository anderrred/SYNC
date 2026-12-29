import axios from 'axios';
import axiosClient from './axiosClient';
import type { User, UserRole } from '../types/user';

export interface LoginCredentials {
    email: string;
    password: string;
}

interface AuthResponse {
    token: string;
    email: string;
    role: UserRole;
    fullName?: string;
}

function parseJwt(token: string): Record<string, unknown> | null {
    try {
        return JSON.parse(atob(token.split('.')[1]));
    } catch {
        return null;
    }
}

function mapUser(data: AuthResponse): User {
    const payload = parseJwt(data.token);
    const id =
        (payload?.nameid as string | undefined) ??
        (payload?.sub as string | undefined) ??
        (payload?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] as string | undefined) ??
        data.email;

    const fullNameParts = (data.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    const localPart = (data.email ?? '').split('@')[0];
    const emailParts = localPart.split(/[.\-_]/);
    const firstFromEmail = emailParts[0]
        ? emailParts[0].charAt(0).toUpperCase() + emailParts[0].slice(1)
        : 'Użytkownik';

    return {
        id: String(id),
        firstName: fullNameParts[0] ?? firstFromEmail,
        lastName: fullNameParts.slice(1).join(' ') || emailParts.slice(1).join(' '),
        email: data.email,
        role: data.role,
    };
}

function getApiErrorMessage(error: unknown, fallback: string): string {
    if (!axios.isAxiosError(error)) {
        return error instanceof Error && error.message ? error.message : fallback;
    }

    const data = error.response?.data;
    if (typeof data === 'string' && data.trim()) {
        return data;
    }

    if (data && typeof data === 'object') {
        const payload = data as { title?: string; message?: string };
        if (typeof payload.title === 'string' && payload.title.trim()) {
            return payload.title;
        }
        if (typeof payload.message === 'string' && payload.message.trim()) {
            return payload.message;
        }
    }

    return fallback;
}

export async function login(credentials: LoginCredentials): Promise<User> {
    try {
        const { data } = await axiosClient.post<AuthResponse>('/Auth/login', credentials);
        localStorage.setItem('token', data.token);
        return mapUser(data);
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
            throw new Error(getApiErrorMessage(error, 'Nieprawidłowy email lub hasło'));
        }

        throw new Error(getApiErrorMessage(error, 'Nie udało się zalogować. Spróbuj ponownie.'));
    }
}
