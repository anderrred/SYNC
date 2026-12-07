
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  Users,
  Wallet,
  LayoutGrid,
  List,
  UserPlus,
  Plus,
  Clock3,
  X,
  Trash2,
} from 'lucide-react';

import {
  assignWorker,
  createShiftPool,
  deleteShift,
  getAllShifts,
  getWorkersForAssignment,
  removeWorkerFromShift,
  type ShiftPool,
  type WorkerOption,
} from '../api/shifts';

import StaffDirectory from '../components/staff/StaffDirectory';
import SettlementsTab from '../components/settlements/SettlementsTab';
import { useNotification } from '../context/NotificationContext';

type Tab = 'changes' | 'workers' | 'settlements';
type ViewMode = 'grid' | 'list';

function isTab(value: string | null): value is Tab {
  return value === 'changes' || value === 'workers' || value === 'settlements';
}

const DEPARTMENTS = [
  'Produkcja',
  'Magazyn',
  'Pakowanie',
  'Kontrola jakości',
  'Utrzymanie ruchu',
];

const SHIFT_TEMPLATES = [
  { id: 'morning', name: 'Zmiana poranna', startTime: '06:00', endTime: '14:00' },
  { id: 'afternoon', name: 'Zmiana popołudniowa', startTime: '14:00', endTime: '22:00' },
  { id: 'night', name: 'Zmiana nocna', startTime: '22:00', endTime: '06:00' },
];

function padMonth(value: number) {
  return String(value).padStart(2, '0');
}

function formatShiftDate(iso: string) {
  return new Date(iso).toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
  });
}

function formatShiftTime(iso: string) {
  return new Date(iso).toLocaleTimeString('pl-PL', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isInSelectedMonth(iso: string, month: string, year: string) {
  const date = new Date(iso);

  return (
    !Number.isNaN(date.getTime()) &&
    padMonth(date.getMonth() + 1) === month &&
    String(date.getFullYear()) === year
  );
}

function toLocalDateValue(date: Date) {
  return `${date.getFullYear()}-${padMonth(date.getMonth() + 1)}-${padMonth(date.getDate())}`;
}

function combineLocalDateTime(date: string, time: string) {
  return new Date(`${date}T${time}:00`);
}

function buildShiftRange(date: string, startTime: string, endTime: string) {
  const start = combineLocalDateTime(date, startTime);
  let end = combineLocalDateTime(date, endTime);

  if (end.getTime() <= start.getTime()) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  }

  return { start, end };
}

export default function Coordinator() {
  const now = new Date();
  const { showSuccess, showError } = useNotification();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const tab = searchParams.get('tab');
    return isTab(tab) ? tab : 'changes';
  });
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [month, setMonth] = useState(padMonth(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));

  function selectTab(tab: Tab) {
    setActiveTab(tab);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'changes') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        return next;
      },
      { replace: true }
    );
  }

  // Dane zmian pobierane z API
  const [shifts, setShifts] = useState<ShiftPool[]>([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [shiftsError, setShiftsError] = useState('');

  // Formularze i szczegóły
  const [showPoolForm, setShowPoolForm] = useState(false);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [selectedShift, setSelectedShift] = useState<ShiftPool | null>(null);

  const [busyShiftId, setBusyShiftId] = useState<number | null>(null);

  // Formularz nowej puli
  const [poolDate, setPoolDate] = useState(toLocalDateValue(now));
  const [poolTemplate, setPoolTemplate] = useState(SHIFT_TEMPLATES[1].id);
  const [poolStartTime, setPoolStartTime] = useState(SHIFT_TEMPLATES[1].startTime);
  const [poolEndTime, setPoolEndTime] = useState(SHIFT_TEMPLATES[1].endTime);
  const [poolDepartment, setPoolDepartment] = useState(DEPARTMENTS[0]);
  const [poolSpots, setPoolSpots] = useState(3);
  const [savingPool, setSavingPool] = useState(false);

  // Formularz przypisywania pracownika
  const [assignShiftId, setAssignShiftId] = useState('');
  const [assignWorkerId, setAssignWorkerId] = useState('');
  const [workers, setWorkers] = useState<WorkerOption[]>([]);
  const [workersLoading, setWorkersLoading] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const months = [
    { value: '01', label: 'Styczeń' },
    { value: '02', label: 'Luty' },
    { value: '03', label: 'Marzec' },
    { value: '04', label: 'Kwiecień' },
    { value: '05', label: 'Maj' },
    { value: '06', label: 'Czerwiec' },
    { value: '07', label: 'Lipiec' },
    { value: '08', label: 'Sierpień' },
    { value: '09', label: 'Wrzesień' },
    { value: '10', label: 'Październik' },
    { value: '11', label: 'Listopad' },
    { value: '12', label: 'Grudzień' },
  ];

  // Pobieranie zmian z API
  const loadShifts = useCallback(async () => {
    setShiftsLoading(true);
    setShiftsError('');

    try {
      const data = await getAllShifts();
      setShifts(data);
    } catch (error) {
      setShiftsError(
        error instanceof Error
          ? error.message
          : 'Nie udało się pobrać grafiku zmian.'
      );
    } finally {
      setShiftsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShifts();
  }, [loadShifts]);

  // Filtrowanie zmian według wybranego miesiąca i roku
  const filteredShifts = useMemo(
    () =>
      shifts
        .filter((shift) => isInSelectedMonth(shift.startTime, month, year))
        .sort(
          (a, b) =>
            new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
        ),
    [shifts, month, year]
  );

  const assignTargetShift = shifts.find(
    (shift) => shift.shiftId === Number(assignShiftId)
  );

  function applyTemplate(templateId: string) {
    const template = SHIFT_TEMPLATES.find((item) => item.id === templateId);

    setPoolTemplate(templateId);

    if (!template) return;

    setPoolStartTime(template.startTime);
    setPoolEndTime(template.endTime);
  }

  function openPoolForm() {
    setPoolDate(toLocalDateValue(new Date()));
    applyTemplate(SHIFT_TEMPLATES[1].id);
    setPoolDepartment(DEPARTMENTS[0]);
    setPoolSpots(3);
    setShowPoolForm(true);
  }

  async function openAssignForm(shiftId?: number) {
    // Zamknij szczegóły zmiany przed otwarciem formularza
    setSelectedShift(null);

    setAssignShiftId(shiftId ? String(shiftId) : '');
    setAssignWorkerId('');
    setShowAssignForm(true);
    setWorkersLoading(true);

    try {
      const data = await getWorkersForAssignment();
      setWorkers(data);
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : 'Nie udało się pobrać listy pracowników.'
      );
    } finally {
      setWorkersLoading(false);
    }
  }

  async function handleCreatePool(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSavingPool(true);

    try {
      const { start, end } = buildShiftRange(
        poolDate,
        poolStartTime,
        poolEndTime
      );

      const message = await createShiftPool({
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        description: poolDepartment,
        spots: Number(poolSpots),
      });

      showSuccess(message || 'Pula zmian została utworzona pomyślnie.');
      setShowPoolForm(false);

      setMonth(poolDate.split('-')[1]);
      setYear(poolDate.split('-')[0]);

      await loadShifts();
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : 'Nie udało się utworzyć puli zmian.'
      );
    } finally {
      setSavingPool(false);
    }
  }

  async function handleAssignWorker(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!assignShiftId || !assignWorkerId) return;

    setAssigning(true);

    try {
      const shiftId = Number(assignShiftId);

      const message = await assignWorker(
        shiftId,
        Number(assignWorkerId)
      );

      showSuccess(message || 'Pracownik został przypisany do zmiany.');
      setShowAssignForm(false);

      const refreshed = await getAllShifts();
      setShifts(refreshed);
      setSelectedShift(null);
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : 'Nie udało się przypisać pracownika.'
      );
    } finally {
      setAssigning(false);
    }
  }

  async function handleDeleteShift(shiftId: number) {
    if (!window.confirm('Czy na pewno usunąć tę zmianę?')) return;

    setBusyShiftId(shiftId);

    try {
      const message = await deleteShift(shiftId);

      showSuccess(message || 'Zmiana została usunięta.');

      setSelectedShift((current) =>
        current?.shiftId === shiftId ? null : current
      );

      await loadShifts();
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : 'Nie udało się usunąć zmiany.'
      );
    } finally {
      setBusyShiftId(null);
    }
  }

  async function handleRemoveWorker(shiftId: number, workerId: number) {
    setBusyShiftId(shiftId);

    try {
      const message = await removeWorkerFromShift(shiftId, workerId);

      showSuccess(message || 'Pracownik został usunięty ze zmiany.');

      const refreshed = await getAllShifts();
      setShifts(refreshed);

      const updated = refreshed.find(
        (shift) => shift.shiftId === shiftId
      );

      setSelectedShift(updated ?? null);
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : 'Nie udało się usunąć pracownika ze zmiany.'
      );
    } finally {
      setBusyShiftId(null);
    }
  }

  return (
    <div className="min-h-screen w-full bg-transparent text-slate-800">
      <div className="w-full space-y-6 pt-3">

        {/* Nagłówek */}
        <header>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800 md:text-4xl">
            Centrum koordynatora
          </h1>
        </header>

        {/* Panel zakładek */}
        <section className="rounded-3xl border border-white/80 bg-white/85 p-5 shadow-sm backdrop-blur-sm">
          <div className="flex flex-wrap justify-center gap-x-8 gap-y-5">
            <button
              type="button"
              onClick={() => selectTab('changes')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold transition-all ${
                activeTab === 'changes'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500 hover:bg-slate-50/70 hover:text-slate-700'
              }`}
            >
              <CalendarDays size={18} strokeWidth={1.8} />
              Zmiany
            </button>

            <button
              type="button"
              onClick={() => selectTab('workers')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold transition-all ${
                activeTab === 'workers'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500 hover:bg-slate-50/70 hover:text-slate-700'
              }`}
            >
              <Users size={18} strokeWidth={1.8} />
              Pracownicy
            </button>

            <button
              type="button"
              onClick={() => selectTab('settlements')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold transition-all ${
                activeTab === 'settlements'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500 hover:bg-slate-50/70 hover:text-slate-700'
              }`}
            >
              <Wallet size={18} strokeWidth={1.8} />
              Rozliczenia
            </button>
          </div>

          {/* Filtry zakładki Zmiany */}
          {activeTab === 'changes' && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <div className="flex rounded-xl bg-slate-100/80 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`rounded-lg px-3 py-2.5 ${
                    viewMode === 'grid'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:bg-slate-50/70 hover:text-slate-700'
                  }`}
                  title="Widok kafelkowy"
                  aria-label="Widok kafelkowy"
                >
                  <LayoutGrid size={18} />
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-lg px-3 py-2.5 ${
                    viewMode === 'list'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:bg-slate-50/70 hover:text-slate-700'
                  }`}
                  title="Widok listy"
                  aria-label="Widok listy"
                >
                  <List size={18} />
                </button>
              </div>

              <select
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-3"
                aria-label="Wybierz miesiąc"
              >
                {months.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <select
                value={year}
                onChange={(event) => setYear(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-3"
                aria-label="Wybierz rok"
              >
                <option value="2025">2025</option>
                <option value="2026">2026</option>
                <option value="2027">2027</option>
                <option value="2028">2028</option>
              </select>
            </div>
          )}
        </section>

        {/* Akcje nad listą zmian — układ SS-21 */}
        {activeTab === 'changes' && (
          <div className="flex flex-wrap justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => void openAssignForm()}
              className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-5 py-3 font-semibold text-slate-700 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <UserPlus size={18} strokeWidth={1.8} />
              Przypisz ręcznie
            </button>

            <button
              type="button"
              onClick={openPoolForm}
              className="flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-slate-700 hover:shadow-md"
            >
              <Plus size={18} strokeWidth={2} />
              Nowa pula
            </button>
          </div>
        )}

        {/* ZAKŁADKA ZMIANY */}
        {activeTab === 'changes' && (
          <section
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3'
                : 'flex flex-col gap-3'
            }
          >
            {shiftsLoading && (
              <div className="rounded-3xl border border-white/80 bg-white p-8 text-center shadow-sm">
                <p className="text-slate-500">Ładowanie grafiku zmian...</p>
              </div>
            )}

            {!shiftsLoading && shiftsError && (
              <div className="rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm">
                <p className="text-red-600">{shiftsError}</p>
              </div>
            )}

            {!shiftsLoading &&
              !shiftsError &&
              filteredShifts.map((shift) => {
                const assignedCount = shift.assignedWorkers.length;
                const isFull = assignedCount >= shift.requiredWorkers;

                return (
                  <article
                    key={shift.shiftId}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault();
                        setSelectedShift(shift);
                      }
                    }}
                    className={
                      viewMode === 'grid'
                        ? `relative cursor-pointer rounded-3xl border p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                            isFull
                              ? 'border-emerald-200 bg-emerald-50/70'
                              : 'border-white/80 bg-white'
                          }`
                        : `flex cursor-pointer flex-col gap-4 rounded-2xl border p-4 shadow-sm transition hover:shadow-md md:flex-row md:items-center md:justify-between ${
                            isFull
                              ? 'border-emerald-200 bg-emerald-50/70'
                              : 'border-white/80 bg-white'
                          }`
                    }
                    onClick={() => setSelectedShift(shift)}
                  >
                    {viewMode === 'grid' ? (
                      <>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDeleteShift(shift.shiftId);
                          }}
                          disabled={busyShiftId === shift.shiftId}
                          className="absolute right-4 top-4 rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-500 disabled:opacity-50"
                          title="Usuń zmianę"
                          aria-label={`Usuń zmianę ${formatShiftDate(shift.startTime)}`}
                        >
                          <Trash2 size={19} strokeWidth={1.8} />
                        </button>

                        <div className="flex items-center gap-2 text-sm font-semibold text-blue-600">
                          <CalendarDays size={17} strokeWidth={1.8} />
                          {formatShiftDate(shift.startTime)}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xl font-bold sm:text-2xl">
                          <Clock3
                            size={21}
                            className="shrink-0 text-slate-400"
                            strokeWidth={1.8}
                          />
                          {formatShiftTime(shift.startTime)} –{' '}
                          {formatShiftTime(shift.endTime)}
                        </div>

                        <div className="my-5 border-t border-slate-100" />

                        <div className="flex items-center justify-between gap-3">
                          <span className="font-semibold text-slate-500">
                            {shift.description || 'Bez działu'}
                          </span>

                          <span
                            className={`rounded-xl px-3 py-1.5 text-sm font-bold ${
                              isFull
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {assignedCount} / {shift.requiredWorkers} osób
                          </span>
                        </div>

                        <p className="mt-3 text-sm text-slate-500">
                          {shift.requiredWorkers - assignedCount > 0
                            ? `Wolne miejsca: ${shift.requiredWorkers - assignedCount}`
                            : 'Wszystkie miejsca obsadzone'}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="flex flex-1 flex-wrap items-center gap-x-8 gap-y-3">
                          <div className="min-w-[90px]">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Data
                            </p>
                            <p className="font-semibold text-slate-800">
                              {formatShiftDate(shift.startTime)}
                            </p>
                          </div>

                          <div className="min-w-[125px]">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Godziny
                            </p>
                            <p className="font-semibold text-slate-800">
                              {formatShiftTime(shift.startTime)} –{' '}
                              {formatShiftTime(shift.endTime)}
                            </p>
                          </div>

                          <div className="min-w-[130px]">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Dział
                            </p>
                            <p className="font-semibold text-slate-800">
                              {shift.description || 'Bez działu'}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Obsada
                            </p>
                            <p
                              className={`font-semibold ${
                                isFull ? 'text-emerald-800' : 'text-blue-700'
                              }`}
                            >
                              {assignedCount} / {shift.requiredWorkers} osób
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDeleteShift(shift.shiftId);
                          }}
                          disabled={busyShiftId === shift.shiftId}
                          className="self-end rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-500 disabled:opacity-50 md:self-center"
                          title="Usuń zmianę"
                          aria-label={`Usuń zmianę ${formatShiftDate(shift.startTime)}`}
                        >
                          <Trash2 size={19} strokeWidth={1.8} />
                        </button>
                      </>
                    )}
                  </article>
                );
              })}

            {!shiftsLoading &&
              !shiftsError &&
              filteredShifts.length === 0 && (
                <div className="rounded-3xl border border-white/80 bg-white p-8 text-center shadow-sm md:col-span-2 xl:col-span-3">
                  <p className="text-slate-500">
                    Brak zmian do wyświetlenia.
                  </p>
                </div>
              )}
          </section>
        )}

        {/* ZAKŁADKA PRACOWNICY — prawdziwa baza SS-25 */}
        {activeTab === 'workers' && (
          <StaffDirectory
            month={month}
            year={year}
            onMonthChange={setMonth}
            onYearChange={setYear}
            showHeader={false}
          />
        )}

        {/* ZAKŁADKA ROZLICZENIA */}
        {activeTab === 'settlements' && <SettlementsTab />}
      </div>

      {/* FORMULARZ NOWEJ PULI */}
      {showPoolForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl shadow-slate-900/10">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold">Nowa pula zmian</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Utwórz zmianę i określ liczbę dostępnych miejsc.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowPoolForm(false)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Zamknij formularz"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreatePool} className="space-y-4">
              <div>
                <label className="mb-1 block font-medium">Data</label>
                <input
                  type="date"
                  required
                  value={poolDate}
                  onChange={(event) => setPoolDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium">
                  Szablon zmiany
                </label>
                <select
                  value={poolTemplate}
                  onChange={(event) => applyTemplate(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                >
                  {SHIFT_TEMPLATES.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name} ({template.startTime}–{template.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium">Od</label>
                  <input
                    type="time"
                    required
                    value={poolStartTime}
                    onChange={(event) => setPoolStartTime(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium">Do</label>
                  <input
                    type="time"
                    required
                    value={poolEndTime}
                    onChange={(event) => setPoolEndTime(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium">Dział</label>
                <select
                  value={poolDepartment}
                  onChange={(event) => setPoolDepartment(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                >
                  {DEPARTMENTS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-medium">
                  Liczba miejsc
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={poolSpots}
                  onChange={(event) => setPoolSpots(Number(event.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowPoolForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 font-semibold text-slate-600 transition hover:bg-slate-50/70"
                >
                  Anuluj
                </button>

                <button
                  type="submit"
                  disabled={savingPool}
                  className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-slate-700 hover:shadow-md disabled:opacity-50"
                >
                  {savingPool ? 'Zapisywanie...' : 'Utwórz pulę'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FORMULARZ RĘCZNEGO PRZYPISANIA */}
      {showAssignForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl shadow-slate-900/10">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold">Przypisz pracownika</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Wybierz zmianę i dostępnego pracownika.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAssignForm(false)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Zamknij formularz"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAssignWorker} className="space-y-4">
              {assignShiftId ? (
                <div>
                  <label className="mb-1 block font-medium">
                    Wybrana zmiana
                  </label>

                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3">
                    {assignTargetShift ? (
                      <>
                        <p className="font-semibold text-slate-800">
                          {formatShiftDate(assignTargetShift.startTime)}{' '}
                          {formatShiftTime(assignTargetShift.startTime)} –{' '}
                          {formatShiftTime(assignTargetShift.endTime)}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          {assignTargetShift.description || 'Bez działu'}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">
                        Ładowanie danych zmiany...
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block font-medium">Zmiana</label>

                  <select
                    required
                    value={assignShiftId}
                    onChange={(event) => setAssignShiftId(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                  >
                    <option value="">Wybierz zmianę</option>

                    {filteredShifts
                      .filter(
                        (shift) =>
                          shift.assignedWorkers.length < shift.requiredWorkers
                      )
                      .map((shift) => (
                        <option key={shift.shiftId} value={shift.shiftId}>
                          {formatShiftDate(shift.startTime)}{' '}
                          {formatShiftTime(shift.startTime)}–
                          {formatShiftTime(shift.endTime)} (
                          {shift.description || 'Bez działu'})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block font-medium">Pracownik</label>
                <select
                  required
                  value={assignWorkerId}
                  onChange={(event) => setAssignWorkerId(event.target.value)}
                  disabled={workersLoading}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50 disabled:opacity-60"
                >
                  <option value="">
                    {workersLoading ? 'Ładowanie...' : 'Wybierz pracownika'}
                  </option>

                  {workers
                    .filter(
                      (worker) =>
                        !assignTargetShift?.assignedWorkers.some(
                          (assigned) => assigned.workerId === worker.id
                        )
                    )
                    .map((worker) => (
                      <option key={worker.id} value={worker.id}>
                        {worker.fullName}
                      </option>
                    ))}
                </select>
              </div>

              {!workersLoading && workers.length === 0 && (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                  Brak dostępnych pracowników.
                </p>
              )}

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAssignForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 font-semibold text-slate-600 transition hover:bg-slate-50/70"
                >
                  Anuluj
                </button>

                <button
                  type="submit"
                  disabled={
                    assigning ||
                    workersLoading ||
                    !assignShiftId ||
                    !assignWorkerId
                  }
                  className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-slate-700 hover:shadow-md disabled:opacity-50"
                >
                  {assigning ? 'Przypisywanie...' : 'Przypisz'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SZCZEGÓŁY ZMIANY */}
      {selectedShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/80 bg-white p-6 shadow-2xl shadow-slate-900/10">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-2xl font-bold">Szczegóły zmiany</h2>

              <button
                type="button"
                onClick={() => setSelectedShift(null)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Zamknij szczegóły zmiany"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <p className="text-sm text-slate-500">Termin</p>
                <p className="font-semibold">
                  {formatShiftDate(selectedShift.startTime)}{' '}
                  {formatShiftTime(selectedShift.startTime)} –{' '}
                  {formatShiftTime(selectedShift.endTime)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-4">
                <p className="text-sm text-slate-500">Dział</p>
                <p className="font-semibold">
                  {selectedShift.description || 'Bez działu'}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-4">
                <p className="text-sm text-slate-500">Obsada</p>
                <p className="text-2xl font-bold text-blue-600">
                  {selectedShift.assignedWorkers.length} /{' '}
                  {selectedShift.requiredWorkers}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="mb-3 font-semibold">
                Przypisani pracownicy
              </h3>

              {selectedShift.assignedWorkers.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Nikt nie jest jeszcze przypisany.
                </p>
              ) : (
                <ul className="space-y-2">
                  {selectedShift.assignedWorkers.map((worker) => (
                    <li
                      key={worker.workerId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3"
                    >
                      <span className="font-medium">{worker.fullName}</span>

                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveWorker(
                            selectedShift.shiftId,
                            worker.workerId
                          )
                        }
                        disabled={busyShiftId === selectedShift.shiftId}
                        className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                      >
                        Usuń
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => void openAssignForm(selectedShift.shiftId)}
                disabled={
                  selectedShift.assignedWorkers.length >= selectedShift.requiredWorkers
                }
                className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-slate-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
              >
                {selectedShift.assignedWorkers.length >= selectedShift.requiredWorkers
                  ? 'Brak wolnych miejsc'
                  : 'Przypisz pracownika'}
              </button>

              <button
                type="button"
                onClick={() => setSelectedShift(null)}
                className="rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-600 transition hover:bg-slate-50/70"
              >
                Zamknij
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
