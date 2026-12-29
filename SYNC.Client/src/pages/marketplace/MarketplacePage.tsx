
import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  Clock3,
  LayoutGrid,
  List,
  MapPin,
  UserRound,
  X,
  Inbox,
} from 'lucide-react';

import { getMarketplaceOffers, takeReplacement } from '../../api/marketplace';
import { useNotification } from '../../context/NotificationContext';
import type { MarketplaceOffer } from '../../types/marketplace';

type ViewMode = 'grid' | 'list';

const dateFormat = new Intl.DateTimeFormat('pl-PL', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('pl-PL', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatDate(value: string) {
  return dateFormat.format(new Date(value));
}

function formatTime(value: string) {
  return timeFormat.format(new Date(value));
}

export default function MarketplacePage() {
  const { showSuccess, showError } = useNotification();

  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [takingOver, setTakingOver] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [selectedOffer, setSelectedOffer] =
    useState<MarketplaceOffer | null>(null);

  async function loadOffers(showSpinner = true) {
    if (showSpinner) {
      setLoading(true);
    }
    setError('');

    try {
      const data = await getMarketplaceOffers();
      setOffers(data);
    } catch (err: unknown) {
      setOffers([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Nie udało się pobrać ofert giełdy.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOffers();
  }, []);

  async function takeOverOffer(offer: MarketplaceOffer) {
    const shiftId = Number(offer.shiftId);
    if (!Number.isFinite(shiftId)) {
      showError('Nie udało się rozpoznać wybranej zmiany.');
      return;
    }

    setTakingOver(true);

    try {
      const message = await takeReplacement(shiftId);
      setSelectedOffer(null);
      showSuccess(message || 'Zmiana została przejęta pomyślnie.');
      await loadOffers(false);
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Nie udało się przejąć zmiany. Spróbuj ponownie.',
      );
    } finally {
      setTakingOver(false);
    }
  }

  return (
    <div className="min-h-full space-y-5 sm:space-y-6">
      {/* Nagłówek */}
      <section className="rounded-[24px] border border-blue-100 bg-white p-4 shadow-xl shadow-blue-900/5 sm:rounded-[28px] sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-2xl bg-blue-50 p-3 text-blue-600">
              <ArrowLeftRight size={27} />
            </div>

            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
                Giełda zmian
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Znajdź zmianę i dopasuj ją do swojego grafiku.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-3 min-[420px]:flex-row min-[420px]:items-center sm:justify-end">
            <span className="whitespace-nowrap rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-center text-sm font-semibold text-blue-700">
              {loading || error ? '…' : `${offers.length} dostępnych ofert`}
            </span>

            <div className="flex justify-center rounded-full border border-blue-100 bg-blue-50 p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Widok kart"
                title="Widok kart"
                className={`rounded-full p-2.5 transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-blue-700'
                }`}
              >
                <LayoutGrid size={18} />
              </button>

              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="Widok listy"
                title="Widok listy"
                className={`rounded-full p-2.5 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-blue-700'
                }`}
              >
                <List size={18} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Lista ofert */}
      {loading ? (
        <section className="rounded-[24px] border border-blue-100 bg-white px-5 py-12 text-center shadow-sm sm:rounded-[28px] sm:px-6 sm:py-16">
          <p className="text-sm text-slate-500">Ładowanie ofert giełdy...</p>
        </section>
      ) : error ? (
        <section className="rounded-[24px] border border-red-200 bg-red-50 px-5 py-12 text-center shadow-sm sm:rounded-[28px] sm:px-6 sm:py-16">
          <p className="text-sm font-medium text-red-700">{error}</p>
        </section>
      ) : offers.length === 0 ? (
        <section className="rounded-[24px] border border-blue-100 bg-white px-5 py-12 text-center shadow-sm sm:rounded-[28px] sm:px-6 sm:py-16">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-500">
            <Inbox size={32} />
          </div>

          <h2 className="mt-5 text-xl font-bold text-slate-800">
            Aktualnie brak dostępnych zmian
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            Gdy pracownicy wystawią swoje zmiany na giełdę,
            pojawią się tutaj. Zajrzyj ponownie później!
          </p>
        </section>
      ) : (
        <section
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
              : 'space-y-3'
          }
        >
          {offers.map((offer) => (
            <article
              key={offer.id}
              className={`min-w-0 rounded-[24px] border border-blue-100 bg-white p-4 shadow-sm shadow-blue-900/5 transition-all hover:border-blue-200 hover:shadow-md sm:p-5 ${
                viewMode === 'grid'
                  ? 'flex flex-col items-start gap-4'
                  : 'flex flex-col gap-5 sm:flex-row sm:items-stretch'
              }`}
            >
              <div className="min-w-0 w-full flex-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    Dostępna zmiana
                  </span>

                  {viewMode === 'grid' && (
                    <CalendarDays
                      size={19}
                      className="shrink-0 text-blue-500"
                    />
                  )}
                </div>

                <h2 className="mt-4 break-words text-lg font-bold text-slate-800">
                  {offer.department}
                </h2>

                <div className="mt-3 space-y-2 text-sm text-slate-500">
                  <p className="flex items-start gap-2">
                    <CalendarDays size={16} className="mt-0.5 shrink-0 text-blue-500" />
                    <span className="capitalize">
                      {formatDate(offer.startTime)}
                    </span>
                  </p>

                  <p className="flex items-center gap-2">
                    <Clock3 size={16} className="shrink-0 text-blue-500" />
                    <span>
                      {formatTime(offer.startTime)} – {formatTime(offer.endTime)}
                    </span>
                  </p>

                  <p className="flex items-center gap-2">
                    <UserRound size={16} className="shrink-0 text-blue-500" />
                    <span className="break-words">
                      {offer.owner
                        ? `${offer.owner.firstName} ${offer.owner.lastName}`
                        : 'Pracownik SYNC'}
                    </span>
                  </p>
                </div>

                {offer.notes && (
                  <p className="mt-3 break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                    {offer.notes}
                  </p>
                )}

                {viewMode === 'grid' && (
                  <button
                    type="button"
                    onClick={() => setSelectedOffer(offer)}
                    className="mt-4 w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 sm:w-auto"
                  >
                    Zobacz szczegóły
                  </button>
                )}
              </div>

              {viewMode === 'list' && (
                <div className="flex w-full shrink-0 flex-col items-stretch justify-between gap-4 sm:w-auto sm:items-end sm:gap-5 sm:ml-auto">
                  <CalendarDays
                    size={24}
                    className="hidden text-blue-500 sm:block"
                  />

                  <button
                    type="button"
                    onClick={() => setSelectedOffer(offer)}
                    className="mt-auto w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 sm:w-auto"
                  >
                    Zobacz szczegóły
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {/* Okno szczegółów oferty */}
      {selectedOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-4"
          onClick={() => setSelectedOffer(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="offer-dialog-title"
            className="my-auto w-full max-w-lg rounded-[24px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Szczegóły oferty
                </span>

                <h2
                  id="offer-dialog-title"
                  className="mt-2 break-words text-2xl font-bold text-slate-800"
                >
                  {selectedOffer.department}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
                aria-label="Zamknij okno"
                className="shrink-0 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={21} />
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-3 sm:p-4">
                <CalendarDays className="shrink-0 text-blue-600" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Data zmiany</p>
                  <p className="mt-1 break-words font-semibold capitalize text-slate-800">
                    {formatDate(selectedOffer.startTime)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-3 sm:p-4">
                <Clock3 className="shrink-0 text-blue-600" />
                <div>
                  <p className="text-xs text-slate-500">Godziny</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {formatTime(selectedOffer.startTime)} – {formatTime(selectedOffer.endTime)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-3 sm:p-4">
                <MapPin className="shrink-0 text-blue-600" />
                <div>
                  <p className="text-xs text-slate-500">Dział</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {selectedOffer.department}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-3 sm:p-4">
                <UserRound className="shrink-0 text-blue-600" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Osoba wystawiająca</p>
                  <p className="mt-1 break-words font-semibold text-slate-800">
                    {selectedOffer.owner
                      ? `${selectedOffer.owner.firstName} ${selectedOffer.owner.lastName}`
                      : 'Pracownik SYNC'}
                  </p>
                </div>
              </div>

              {selectedOffer.notes && (
                <p className="break-words rounded-2xl border border-slate-100 p-4 text-sm text-slate-600">
                  {selectedOffer.notes}
                </p>
              )}
            </div>

            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
                className="w-full flex-1 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                Anuluj
              </button>

              <button
                type="button"
                disabled={takingOver}
                onClick={() => takeOverOffer(selectedOffer)}
                className="w-full flex-1 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {takingOver ? 'Przejmowanie...' : 'Przejmij zmianę'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
