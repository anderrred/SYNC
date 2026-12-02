
import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react';

import type { MarketplaceOffer } from '../types/marketplace';

interface MarketplaceContextType {
  offers: MarketplaceOffer[];
  publishOffer: (offer: MarketplaceOffer) => void;
  removeOffer: (offerId: string) => void;
  isPublished: (shiftId: string) => boolean;
}

const MarketplaceContext = createContext<
  MarketplaceContextType | undefined
>(undefined);

export function MarketplaceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);

  function publishOffer(offer: MarketplaceOffer) {
    setOffers((current) => {
      if (current.some((item) => item.shiftId === offer.shiftId)) {
        return current;
      }

      return [...current, offer];
    });
  }

  function removeOffer(offerId: string) {
    setOffers((current) =>
      current.filter((offer) => offer.id !== offerId),
    );
  }

  function isPublished(shiftId: string) {
    return offers.some((offer) => offer.shiftId === shiftId);
  }

  return (
    <MarketplaceContext.Provider
      value={{
        offers,
        publishOffer,
        removeOffer,
        isPublished,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const context = useContext(MarketplaceContext);

  if (!context) {
    throw new Error(
      'useMarketplace must be used inside MarketplaceProvider',
    );
  }

  return context;
}
