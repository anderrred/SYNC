import axios from 'axios';
import axiosClient from './axiosClient';
import type { MarketplaceOffer } from '../types/marketplace';

export interface MarketplaceOfferDto {
  assignmentId: number;
  shiftId: number;
  ownerId: number;
  ownerFullName: string;
  startTime: string;
  endTime: string;
  description: string;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 403) {
      return 'Brak uprawnień do tej operacji.';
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
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

function splitFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? 'Pracownik',
    lastName: parts.slice(1).join(' '),
  };
}

export function mapMarketplaceOffer(dto: MarketplaceOfferDto): MarketplaceOffer {
  const { firstName, lastName } = splitFullName(dto.ownerFullName ?? '');

  return {
    id: String(dto.assignmentId),
    shiftId: String(dto.shiftId),
    ownerId: String(dto.ownerId),
    owner: {
      id: String(dto.ownerId),
      firstName,
      lastName,
      email: '',
      role: 'Worker',
    },
    startTime: dto.startTime,
    endTime: dto.endTime,
    department: dto.description?.trim() || 'Zmiana',
    createdAt: dto.startTime,
  };
}

export async function getMarketplaceOffers(): Promise<MarketplaceOffer[]> {
  try {
    const { data } = await axiosClient.get<MarketplaceOfferDto[]>('/Shifts/marketplace');
    return Array.isArray(data) ? data.map(mapMarketplaceOffer) : [];
  } catch (error) {
    if (axios.isAxiosError(error) && !error.response) {
      throw new Error('Nie udało się połączyć z serwerem.');
    }
    throw new Error(getApiErrorMessage(error, 'Nie udało się pobrać ofert giełdy.'));
  }
}

export async function requestReplacement(shiftId: number): Promise<string> {
  try {
    const { data } = await axiosClient.post<{ message?: string }>(
      `/Shifts/${shiftId}/request-replacement`,
    );
    return data?.message ?? 'Zmiana została wystawiona na giełdę.';
  } catch (error) {
    throw new Error(getApiErrorMessage(error, 'Nie udało się wystawić zmiany na giełdę.'));
  }
}

export async function takeReplacement(shiftId: number): Promise<string> {
  try {
    const { data } = await axiosClient.post<{ message?: string }>(
      `/Shifts/${shiftId}/take-replacement`,
    );
    return data?.message ?? 'Zmiana została przejęta.';
  } catch (error) {
    throw new Error(getApiErrorMessage(error, 'Nie udało się przejąć zmiany.'));
  }
}
