
import { useEffect, useState } from 'react';
import {
  Activity,
  CalendarDays,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LayoutGrid,
  List,
} from 'lucide-react';

import { requestReplacement } from '../../api/marketplace';
import { getMyShifts, type MyShift } from '../../api/shifts';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';

type ViewMode = 'timeline' | 'list' | 'grid';

interface ScheduleShift {
  id: string;
  assignedUserId: string;
  startTime: Date;
  endTime: Date;
  department: string;
  color: string;
  isReplacementRequested: boolean;
}

const polishDate = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'short',
});

const fullDate = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('pl-PL', {
  hour: '2-digit',
  minute: '2-digit',
});

function startOfWeek(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);

  const day = result.getDay();
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));

  return result;
}

function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function sameDay(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

const EMPTY_WEEK_MESSAGE = 'Brak zaplanowanych zmian w tym tygodniu.';

function polishShifts(count: number) {
  if (count === 1) return '1 zmiana';
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} zmiany`;
  }
  return `${count} zmian`;
}

function polishPlanned(count: number) {
  if (count === 1) return '1 zaplanowana zmiana';
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} zaplanowane zmiany`;
  }
  return `${count} zaplanowanych zmian`;
}

function colorForDepartment(description: string) {
  const key = description.toLowerCase();
  if (key.includes('magazyn')) return 'sky';
  if (key.includes('pakow')) return 'cyan';
  if (key.includes('produk')) return 'blue';

  const palette = ['blue', 'sky', 'cyan'];
  let hash = 0;
  for (const char of description) {
    hash = (hash + char.charCodeAt(0)) % palette.length;
  }
  return palette[hash];
}

function mapMyShift(shift: MyShift, userId: string): ScheduleShift | null {
  const startTime = new Date(shift.startTime);
  const endTime = new Date(shift.endTime);
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    return null;
  }

  const department = shift.description?.trim() || 'Zmiana';

  return {
    id: String(shift.shiftId),
    assignedUserId: userId,
    startTime,
    endTime,
    department,
    color: colorForDepartment(department),
    isReplacementRequested: Boolean(shift.isReplacementRequested),
  };
}

function formatTime(date: Date) {
  return timeFormat.format(date);
}

function getWeekLabel(start: Date, end: Date) {
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  if (sameMonth) {
    return `${start.getDate()} – ${end.getDate()} ${new Intl.DateTimeFormat(
      'pl-PL',
      { month: 'short' },
    ).format(end)}`;
  }

  if (sameYear) {
    return `${polishDate.format(start)} – ${polishDate.format(end)}`;
  }

  return `${polishDate.format(start)} ${start.getFullYear()} – ${polishDate.format(end)} ${end.getFullYear()}`;
}

function getShiftColors(color: string) {
  const colors: Record<string, string> = {
    blue: 'border-blue-200 bg-blue-100 text-blue-800',
    sky: 'border-sky-200 bg-sky-100 text-sky-800',
    cyan: 'border-cyan-200 bg-cyan-100 text-cyan-800',
  };

  return colors[color] ?? colors.blue;
}

export default function ShiftsPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useNotification();

  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [shifts, setShifts] = useState<ScheduleShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishingShiftId, setPublishingShiftId] = useState<string | null>(null);

  const today = new Date();
  const weekStart = startOfWeek(selectedDate);
  const weekEnd = addDays(weekStart, 6);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError('');

    getMyShifts()
      .then((data) => {
        if (cancelled) return;
        setShifts(
          data
            .map((shift) => mapMyShift(shift, user?.id ?? ''))
            .filter((shift): shift is ScheduleShift => shift !== null),
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setShifts([]);
        setError(
          err instanceof Error
            ? err.message
            : 'Nie udało się pobrać harmonogramu.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const weekShifts = shifts.filter(
    (shift) =>
      shift.startTime >= weekStart &&
      shift.startTime < addDays(weekEnd, 1),
  );

  const currentMonthShifts = shifts.filter(
    (shift) =>
      shift.startTime.getMonth() === today.getMonth() &&
      shift.startTime.getFullYear() === today.getFullYear(),
  );

  const nextShift = shifts
    .filter((shift) => shift.startTime >= today)
    .sort(
      (first, second) =>
        first.startTime.getTime() - second.startTime.getTime(),
    )[0];

  const days = Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart, index),
  );

  const monthName = new Intl.DateTimeFormat('pl-PL', {
    month: 'long',
    year: 'numeric',
  }).format(today);

  function changeWeek(direction: number) {
    setSelectedDate((current) => addDays(current, direction * 7));
  }

  function goToToday() {
    setSelectedDate(new Date());
  }

  async function handlePublishShift(shift: ScheduleShift) {
    if (!user || shift.isReplacementRequested || publishingShiftId) {
      return;
    }

    const shiftId = Number(shift.id);
    if (!Number.isFinite(shiftId)) {
      showError('Nie udało się rozpoznać wybranej zmiany.');
      return;
    }

    setPublishingShiftId(shift.id);

    try {
      const message = await requestReplacement(shiftId);
      setShifts((current) =>
        current.map((item) =>
          item.id === shift.id
            ? { ...item, isReplacementRequested: true }
            : item,
        ),
      );
      showSuccess(message || 'Zmiana została wystawiona na giełdę.');
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Nie udało się wystawić zmiany na giełdę.',
      );
    } finally {
      setPublishingShiftId(null);
    }
  }

  function renderPublishButton(shift: ScheduleShift) {
    const published = shift.isReplacementRequested;
    const publishing = publishingShiftId === shift.id;

    return (
      <button
        type="button"
        disabled={published || publishing || !user}
        onClick={() => handlePublishShift(shift)}
        className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
          published
            ? 'cursor-not-allowed bg-green-50 text-green-700'
            : 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
        }`}
      >
        {published
          ? 'Wystawiono na giełdę'
          : publishing
            ? 'Wystawianie...'
            : 'Wystaw na giełdę'}
      </button>
    );
  }

  return (
    <div className="min-h-full">
      <section className="overflow-hidden rounded-[28px] border border-blue-100 bg-white text-slate-800 shadow-xl shadow-blue-900/5">
        <div className="flex flex-col gap-6 p-5 sm:p-7 lg:p-8">
          <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
            <div>
              <div className="flex items-center gap-3">
                <CalendarDays className="h-7 w-7 text-blue-600" />
                <h1 className="text-3xl font-bold tracking-tight text-slate-800 sm:text-4xl">
                  Mój Harmonogram
                </h1>
              </div>

              <div className="mt-8 flex flex-wrap gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                  {loading || error ? '…' : `${polishShifts(weekShifts.length)} w tym tygodniu`}
                </span>

                <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700">
                  {loading || error ? '…' : currentMonthShifts.length} w tym miesiącu
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-full border border-blue-100 bg-blue-50 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('timeline')}
                  title="Oś czasu"
                  aria-label="Widok osi czasu"
                  className={`rounded-full p-3 transition-colors ${
                    viewMode === 'timeline'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-blue-700'
                  }`}
                >
                  <Activity size={19} />
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="Lista"
                  aria-label="Widok listy"
                  className={`rounded-full p-3 transition-colors ${
                    viewMode === 'list'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-blue-700'
                  }`}
                >
                  <List size={19} />
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Siatka kart"
                  aria-label="Widok kart"
                  className={`rounded-full p-3 transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-blue-700'
                  }`}
                >
                  <LayoutGrid size={19} />
                </button>
              </div>

              <div className="flex max-w-full flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => changeWeek(-1)}
                  aria-label="Poprzedni tydzień"
                  className="rounded-full border border-blue-100 bg-white p-3 text-slate-600 transition-colors hover:bg-blue-50"
                >
                  <ChevronLeft size={20} />
                </button>

                <span className="min-w-0 max-w-[11rem] text-center text-xs font-semibold text-slate-700 sm:min-w-[155px] sm:max-w-none sm:text-sm">
                  {getWeekLabel(weekStart, weekEnd)}
                </span>

                <button
                  type="button"
                  onClick={() => changeWeek(1)}
                  aria-label="Następny tydzień"
                  className="rounded-full border border-blue-100 bg-white p-3 text-slate-600 transition-colors hover:bg-blue-50"
                >
                  <ChevronRight size={20} />
                </button>

                <button
                  type="button"
                  onClick={goToToday}
                  className="rounded-full border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100"
                >
                  Dziś
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-[24px] border border-blue-200 bg-gradient-to-r from-blue-50 to-sky-50 p-5 sm:p-6">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
              <Clock3 size={16} />
              Najbliższa zmiana
            </div>

            {loading ? (
              <p className="mt-3 text-lg font-semibold text-slate-600">
                Ładowanie harmonogramu...
              </p>
            ) : error ? (
              <p className="mt-3 text-lg font-semibold text-red-700">
                Nie udało się odczytać zmian
              </p>
            ) : nextShift ? (
              <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xl font-bold text-slate-800">
                    {nextShift.department}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {fullDate.format(nextShift.startTime)}
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-2xl font-bold text-blue-700">
                    {formatTime(nextShift.startTime)} – {formatTime(nextShift.endTime)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Zaplanowana zmiana
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-lg font-semibold text-slate-600">
                Brak nadchodzących zmian
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-blue-100 p-4 sm:p-7">
          {loading && (
            <p className="rounded-2xl border border-blue-100 bg-blue-50 p-8 text-center text-sm text-slate-500">
              Ładowanie harmonogramu...
            </p>
          )}

          {!loading && error && (
            <p className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-700">
              {error}
            </p>
          )}

          {!loading && !error && (
          <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Harmonogram tygodnia
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {getWeekLabel(weekStart, weekEnd)}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <CalendarCheck2 size={16} />
              {polishPlanned(weekShifts.length)}
            </div>
          </div>

          {weekShifts.length === 0 && (
            <p className="mb-4 rounded-2xl border border-blue-100 bg-blue-50 p-8 text-center text-sm text-slate-500">
              {EMPTY_WEEK_MESSAGE}
            </p>
          )}

          {viewMode === 'timeline' && (
            <div className="overflow-x-auto rounded-2xl border border-blue-100">
              <div className="min-w-[650px]">
                <div className="grid grid-cols-[76px_1fr] border-b border-blue-100 bg-blue-50">
                  <div className="p-3" />

                  <div className="grid grid-cols-5 px-3 py-3 text-xs font-bold text-blue-700">
                    {[6, 10, 14, 18, 22].map((hour) => (
                      <span key={hour}>{hour}:00</span>
                    ))}
                  </div>
                </div>

                {days.map((day) => {
                  const dayShifts = weekShifts.filter((shift) =>
                    sameDay(shift.startTime, day),
                  );

                  const isToday = sameDay(day, today);

                  return (
                    <div
                      key={day.toISOString()}
                      className={`grid min-h-[76px] grid-cols-[76px_1fr] border-b border-blue-100 last:border-b-0 ${
                        isToday ? 'bg-blue-50/70' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-col items-center justify-center">
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            isToday ? 'text-blue-700' : 'text-slate-500'
                          }`}
                        >
                          {new Intl.DateTimeFormat('pl-PL', {
                            weekday: 'short',
                          }).format(day)}
                        </span>

                        <span
                          className={`mt-1 text-lg font-bold ${
                            isToday ? 'text-blue-700' : 'text-slate-700'
                          }`}
                        >
                          {day.getDate()}
                        </span>
                      </div>

                      <div className="relative flex items-center border-l border-blue-100 px-3">
                        {dayShifts.length === 0 ? (
                          <div className="w-full rounded-full border border-blue-100 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-400">
                            Brak zmian
                          </div>
                        ) : (
                          <div className="flex w-full flex-col gap-2 py-2">
                            {dayShifts.map((shift) => {
                              const startHour =
                                shift.startTime.getHours() +
                                shift.startTime.getMinutes() / 60;

                              const endHour =
                                shift.endTime.getHours() +
                                shift.endTime.getMinutes() / 60;

                              const left = Math.max(0, ((startHour - 6) / 16) * 100);
                              const width = Math.max(
                                8,
                                ((Math.min(endHour, 22) - Math.max(startHour, 6)) / 16) * 100,
                              );

                              return (
                                <div
                                  key={shift.id}
                                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${getShiftColors(shift.color)}`}
                                  style={{
                                    marginLeft: `${left}%`,
                                    width: `${width}%`,
                                  }}
                                >
                                  <span className="block truncate">
                                    {shift.department}
                                  </span>
                                  <span className="mt-1 block text-[10px] opacity-80">
                                    {formatTime(shift.startTime)} – {formatTime(shift.endTime)}
                                  </span>
                                  <div className="mt-2">
                                    {renderPublishButton(shift)}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'list' && (
            <div className="space-y-3">
              {weekShifts.length === 0 ? null : (
                weekShifts.map((shift) => (
                  <div
                    key={shift.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm shadow-blue-900/5 transition-colors hover:bg-blue-50/40 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        {shift.department}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {fullDate.format(shift.startTime)}
                      </p>
                    </div>

                    <div className="flex flex-col gap-3 sm:items-end">
                      <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                        <Clock3 size={17} />
                        {formatTime(shift.startTime)} – {formatTime(shift.endTime)}
                      </div>
                      {renderPublishButton(shift)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {viewMode === 'grid' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {weekShifts.length === 0 ? null : (
                weekShifts.map((shift) => (
                  <div
                    key={shift.id}
                    className={`rounded-2xl border p-5 shadow-sm shadow-blue-900/5 ${getShiftColors(shift.color)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider opacity-80">
                        {polishDate.format(shift.startTime)}
                      </span>
                      <CalendarDays size={18} />
                    </div>

                    <h3 className="mt-5 text-lg font-bold">
                      {shift.department}
                    </h3>

                    <div className="mt-3 flex items-center gap-2 text-sm">
                      <Clock3 size={16} />
                      {formatTime(shift.startTime)} – {formatTime(shift.endTime)}
                    </div>

                    <div className="mt-4">
                      {renderPublishButton(shift)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
          </>
          )}
        </div>

        <div className="border-t border-blue-100 bg-blue-50/50 p-5 sm:p-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
                Podsumowanie miesiąca
              </p>
              <p className="mt-1 text-lg font-bold capitalize text-slate-800">
                {monthName}
              </p>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50 px-5 py-3">
              <p className="text-xs text-blue-700">
                Liczba zaplanowanych zmian
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-800">
                {loading || error ? '—' : currentMonthShifts.length}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
