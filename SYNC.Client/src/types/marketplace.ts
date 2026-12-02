import type { User } from './user';

export interface MarketplaceOffer {
  id: string;
  shiftId: string;
  ownerId: string;
  owner?: User;
  startTime: string;
  endTime: string;
  department: string;
  notes?: string;
  createdAt: string;
}