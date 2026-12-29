
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
    CalendarDays,
    Clock3,
    Users,
    ChevronDown,
    ChevronUp,
    Save,
    FileSpreadsheet,
    Upload,
    LoaderCircle,
} from 'lucide-react';

import {
    calculateHours,
    confirmAttendance,
    exportPayrollToFakturownia,
    exportSettlementStatistics,
    getMonthlyPayroll,
    getSettlementShifts,
    type AttendanceStatus,
    type SettlementShift,
    type WorkerPayroll,
} from '../../api/settlements';
import { useNotification } from '../../context/NotificationContext';

const months = [
    'Styczeń', 'Luty', 'Marzec', 'Kwiecień',
    'Maj', 'Czerwiec', 'Lipiec', 'Sierpień',
    'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];

const years = ['2025', '2026', '2027'];

function formatHours(hours: number): string {
    return `${hours.toFixed(2).replace('.', ',')} godz.`;
}

function formatMoney(value: number): string {
    return new Intl.NumberFormat('pl-PL', {
        style: 'currency',
        currency: 'PLN',
    }).format(value);
}

export default function SettlementsTab() {
    const now = new Date();
    const { showSuccess, showError } = useNotification();

    const [month, setMonth] = useState(String(now.getMonth()));
    const [year, setYear] = useState(String(now.getFullYear()));

    const [shifts, setShifts] = useState<SettlementShift[]>([]);
    const [payrollByWorker, setPayrollByWorker] = useState<Record<number, WorkerPayroll>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [exporting, setExporting] = useState(false);

    const [expandedEmployee, setExpandedEmployee] = useState<number | null>(null);
    const [selectedShift, setSelectedShift] = useState<number | null>(null);
    const [editedShift, setEditedShift] = useState<SettlementShift | null>(null);

    async function loadSettlements() {
        const apiMonth = Number(month) + 1;
        const apiYear = Number(year);

        setLoading(true);
        setError('');

        try {
            const [settlementShifts, payrollReport] = await Promise.all([
                getSettlementShifts(apiMonth, apiYear),
                getMonthlyPayroll(apiMonth, apiYear),
            ]);

            setShifts(settlementShifts);
            setPayrollByWorker(
                Object.fromEntries(
                    payrollReport.workers.map((worker) => [worker.workerId, worker])
                )
            );
        } catch (err: unknown) {
            setShifts([]);
            setPayrollByWorker({});
            setError(
                err instanceof Error
                    ? err.message
                    : 'Nie udało się pobrać rozliczeń.'
            );
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void loadSettlements();
    }, [month, year]);

    const filteredShifts = shifts;

    const employees = useMemo(() => {
        const grouped = new Map<number, SettlementShift[]>();

        filteredShifts.forEach((shift) => {
            const current = grouped.get(shift.employeeId) ?? [];
            current.push(shift);
            grouped.set(shift.employeeId, current);
        });

        return Array.from(grouped.entries()).map(([id, employeeShifts]) => {
            const plannedHours = employeeShifts.reduce(
                (sum, shift) =>
                    sum + calculateHours(shift.plannedStart, shift.plannedEnd),
                0
            );

            const actualHours = employeeShifts.reduce(
                (sum, shift) =>
                    shift.attendance === 'Present'
                        ? sum + (shift.actualHoursWorked ?? calculateHours(shift.actualStart, shift.actualEnd))
                        : sum,
                0
            );

            const payroll = payrollByWorker[id];

            return {
                id,
                name: employeeShifts[0].employeeName,
                shifts: employeeShifts.length,
                plannedHours,
                actualHours,
                grossAmount: payroll?.grossAmount ?? 0,
                netAmount: payroll?.netAmount ?? 0,
                employeeShifts,
            };
        });
    }, [filteredShifts, payrollByWorker]);

    const totalEmployees = employees.length;
    const totalShifts = filteredShifts.length;

    const totalHours = employees.reduce(
        (sum, employee) => sum + employee.actualHours,
        0
    );

    async function handleExcelExport() {
        try {
            await exportSettlementStatistics(filteredShifts, month, year);

            showSuccess('Plik Excel został wygenerowany i pobrany.');
        } catch (error) {
            showError(
                error instanceof Error && error.message
                    ? error.message
                    : 'Nie udało się wygenerować pliku Excel.',
            );
        }
    }

    async function handleFakturowniaExport() {
        setExporting(true);

        try {
            const message = await exportPayrollToFakturownia(
                Number(month) + 1,
                Number(year),
            );
            showSuccess(message);
            await loadSettlements();
        } catch (error) {
            showError(
                error instanceof Error
                    ? error.message
                    : 'Nie udało się wyeksportować rozliczeń do Fakturowni.',
            );
        } finally {
            setExporting(false);
        }
    }

    function openShift(shift: SettlementShift) {
        setSelectedShift(shift.id);
        setEditedShift({ ...shift });
    }

    async function saveShift() {
        if (!editedShift) return;

        const actualHours =
            editedShift.attendance === 'Present'
                ? calculateHours(editedShift.actualStart, editedShift.actualEnd)
                : editedShift.attendance === 'Absent'
                    ? 0
                    : null;

        setSaving(true);

        try {
            const message = await confirmAttendance(
                editedShift.shiftId,
                editedShift.employeeId,
                editedShift.attendance,
                actualHours,
            );

            setSelectedShift(null);
            setEditedShift(null);
            showSuccess(message || 'Korekta godzin została zapisana.');
            await loadSettlements();
        } catch (err: unknown) {
            showError(
                err instanceof Error
                    ? err.message
                    : 'Nie udało się zapisać obecności.'
            );
        } finally {
            setSaving(false);
        }
    }

    function updateAttendance(value: AttendanceStatus) {
        if (!editedShift) return;

        setEditedShift({
            ...editedShift,
            attendance: value,
        });
    }

    function updateTime(field: 'actualStart' | 'actualEnd', value: string) {
        if (!editedShift) return;

        setEditedShift({
            ...editedShift,
            [field]: value,
        });
    }

    const statistics = [
        {
            label: 'Pracownicy',
            value: totalEmployees,
            description: 'Pracownicy objęci rozliczeniem',
            icon: Users,
        },
        {
            label: 'Liczba zmian',
            value: totalShifts,
            description: 'Zmiany w wybranym miesiącu',
            icon: CalendarDays,
        },
        {
            label: 'Rzeczywiste godziny',
            value: formatHours(totalHours),
            description: 'Łączny czas przepracowany',
            icon: Clock3,
        },
    ];

    return (
        <div className="space-y-6">
            {/* Filtry i eksport */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <select
                        value={month}
                        onChange={(event) => setMonth(event.target.value)}
                        className="rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition-colors hover:border-blue-300 focus:border-blue-400"
                    >
                        {months.map((item, index) => (
                            <option key={item} value={String(index)}>
                                {item}
                            </option>
                        ))}
                    </select>

                    <select
                        value={year}
                        onChange={(event) => setYear(event.target.value)}
                        className="rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition-colors hover:border-blue-300 focus:border-blue-400"
                    >
                        {years.map((item) => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={handleFakturowniaExport}
                        disabled={exporting || loading}
                        className="flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-orange-600 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {exporting ? <LoaderCircle size={18} className="animate-spin" /> : <Upload size={18} />}
                        {exporting ? 'Eksportowanie...' : 'Eksport do Fakturowni'}
                    </button>
                    <button
                        type="button"
                        onClick={handleExcelExport}
                        disabled={filteredShifts.length === 0}
                        className="flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-slate-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <FileSpreadsheet size={18} />
                        Pobierz Excel
                    </button>
                </div>
            </div>

            {loading && (
                <p className="rounded-2xl border border-blue-100 bg-white p-6 text-center text-sm text-slate-500">
                    Ładowanie rozliczeń...
                </p>
            )}

            {!loading && error && (
                <p className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
                    {error}
                </p>
            )}

            {!loading && !error && (
            <>
            {/* Statystyki */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {statistics.map((item) => {
                    const Icon = item.icon;

                    return (
                        <div
                            key={item.label}
                            className="group relative overflow-hidden rounded-2xl border border-blue-100/80 bg-blue-50/60 p-5 shadow-sm transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-blue-300 hover:bg-blue-100/70 hover:shadow-xl"
                        >
                            <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-blue-200/20 transition-transform duration-500 group-hover:scale-150" />

                            <div className="relative flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-sm font-medium text-slate-500 transition-colors duration-300 group-hover:text-blue-700">
                                        {item.label}
                                    </p>

                                    <p className="mt-4 text-3xl font-bold tracking-tight text-slate-800 transition-all duration-300 group-hover:scale-105 group-hover:text-blue-700">
                                        {item.value}
                                    </p>
                                </div>

                                <div className="rounded-xl bg-white p-3 text-blue-600 shadow-sm transition-all duration-300 group-hover:scale-110 group-hover:bg-blue-600 group-hover:text-white group-hover:shadow-md">
                                    <Icon size={21} strokeWidth={1.8} />
                                </div>
                            </div>

                            <p className="relative mt-4 text-xs text-slate-400 transition-colors duration-300 group-hover:text-blue-600">
                                {item.description}
                            </p>
                        </div>
                    );
                })}
            </div>

            {/* Tabela pracowników */}
            <section className="rounded-3xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-5 flex items-center gap-3">
                    <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                        <Users size={21} />
                    </div>
                    <h2 className="text-lg font-semibold text-slate-800">
                        Zestawienie pracowników
                    </h2>
                </div>

                {employees.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                        Brak rozliczeń w wybranym miesiącu.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-blue-100 text-slate-500">
                                    <th className="px-4 py-3 font-medium">Pracownik</th>
                                    <th className="px-4 py-3 font-medium">Liczba zmian</th>
                                    <th className="px-4 py-3 font-medium">Planowane godziny</th>
                                    <th className="px-4 py-3 font-medium">Rzeczywiste godziny</th>
                                    <th className="px-4 py-3 font-medium">Brutto</th>
                                    <th className="px-4 py-3 font-medium">Netto</th>
                                    <th className="px-4 py-3 font-medium">Szczegóły</th>
                                </tr>
                            </thead>

                            <tbody>
                                {employees.map((employee) => (
                                    <Fragment key={employee.id}>
                                        <tr className="border-b border-slate-100 transition-colors hover:bg-blue-50/50">
                                            <td className="px-4 py-4 font-semibold text-slate-800">
                                                {employee.name}
                                            </td>
                                            <td className="px-4 py-4 text-slate-600">
                                                {employee.shifts}
                                            </td>
                                            <td className="px-4 py-4 text-slate-600">
                                                {formatHours(employee.plannedHours)}
                                            </td>
                                            <td className="px-4 py-4 font-semibold text-blue-700">
                                                {formatHours(employee.actualHours)}
                                            </td>
                                            <td className="px-4 py-4 text-slate-600">
                                                {formatMoney(employee.grossAmount)}
                                            </td>
                                            <td className="px-4 py-4 font-semibold text-slate-800">
                                                {formatMoney(employee.netAmount)}
                                            </td>
                                            <td className="px-4 py-4">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedEmployee(
                                                            expandedEmployee === employee.id
                                                                ? null
                                                                : employee.id
                                                        )
                                                    }
                                                    className="flex items-center gap-2 rounded-lg px-3 py-2 font-medium text-blue-600 transition-colors hover:bg-blue-50"
                                                >
                                                    {expandedEmployee === employee.id
                                                        ? 'Ukryj'
                                                        : 'Pokaż'}
                                                    {expandedEmployee === employee.id
                                                        ? <ChevronUp size={16} />
                                                        : <ChevronDown size={16} />}
                                                </button>
                                            </td>
                                        </tr>

                                        {expandedEmployee === employee.id && (
                                            <tr>
                                                <td colSpan={7} className="bg-blue-50/40 p-4">
                                                    <div className="space-y-3">
                                                        {employee.employeeShifts.map((shift) => (
                                                            <div
                                                                key={shift.id}
                                                                className="flex flex-col justify-between gap-3 rounded-xl border border-blue-100 bg-white p-4 sm:flex-row sm:items-center"
                                                            >
                                                                <div>
                                                                    <p className="font-semibold text-slate-800">
                                                                        {new Date(`${shift.date}T12:00:00`).toLocaleDateString('pl-PL')}
                                                                    </p>
                                                                    <p className="mt-1 text-sm text-slate-500">
                                                                        Plan: {shift.plannedStart} – {shift.plannedEnd}
                                                                    </p>
                                                                    <p className="text-sm text-slate-500">
                                                                        Rzeczywiście: {shift.actualStart || '—'} – {shift.actualEnd || '—'}
                                                                    </p>
                                                                </div>

                                                                <div className="flex flex-wrap items-center gap-3">
                                                                    <span
                                                                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                                                            shift.attendance === 'Present'
                                                                                ? 'bg-green-50 text-green-700'
                                                                                : shift.attendance === 'Absent'
                                                                                    ? 'bg-red-50 text-red-700'
                                                                                    : 'bg-amber-50 text-amber-700'
                                                                        }`}
                                                                    >
                                                                        {shift.attendance === 'Present'
                                                                            ? 'Obecny'
                                                                            : shift.attendance === 'Absent'
                                                                                ? 'Nieobecny'
                                                                                : 'Oczekuje'}
                                                                    </span>

                                                                    {shift.settlementStatus === 'Exported' && (
                                                                        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
                                                                            Wysłane
                                                                        </span>
                                                                    )}

                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openShift(shift)}
                                                                        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                                                                    >
                                                                        Edytuj
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
            </>
            )}

            {/* Modal edycji zmiany */}
            {selectedShift !== null && editedShift && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                    <div className="w-full max-w-lg rounded-3xl border border-blue-100 bg-white p-6 shadow-2xl">
                        <div className="mb-6 flex items-start justify-between gap-4">
                            <div>
                                <h2 className="text-xl font-semibold text-slate-800">
                                    Szczegóły zmiany
                                </h2>
                                <p className="mt-1 text-sm text-slate-500">
                                    {editedShift.employeeName} · {editedShift.date}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedShift(null);
                                    setEditedShift(null);
                                }}
                                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="Zamknij"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="space-y-5">
                            <div>
                                <label className="mb-2 block text-sm font-medium text-slate-700">
                                    Obecność
                                </label>
                                <select
                                    value={editedShift.attendance}
                                    onChange={(event) =>
                                        updateAttendance(event.target.value as AttendanceStatus)
                                    }
                                    className="w-full rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-3 text-sm outline-none focus:border-blue-400"
                                >
                                    <option value="Pending">Oczekuje</option>
                                    <option value="Present">Obecny</option>
                                    <option value="Absent">Nieobecny</option>
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="mb-2 block text-sm font-medium text-slate-700">
                                        Godzina rozpoczęcia
                                    </label>
                                    <input
                                        type="time"
                                        value={editedShift.actualStart}
                                        onChange={(event) =>
                                            updateTime('actualStart', event.target.value)
                                        }
                                        disabled={editedShift.attendance !== 'Present'}
                                        className="w-full rounded-xl border border-blue-100 bg-blue-50/40 px-3 py-3 text-sm outline-none focus:border-blue-400 disabled:opacity-50"
                                    />
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium text-slate-700">
                                        Godzina zakończenia
                                    </label>
                                    <input
                                        type="time"
                                        value={editedShift.actualEnd}
                                        onChange={(event) =>
                                            updateTime('actualEnd', event.target.value)
                                        }
                                        disabled={editedShift.attendance !== 'Present'}
                                        className="w-full rounded-xl border border-blue-100 bg-blue-50/40 px-3 py-3 text-sm outline-none focus:border-blue-400 disabled:opacity-50"
                                    />
                                </div>
                            </div>

                            <div className="rounded-xl bg-blue-50 p-4">
                                <p className="text-sm text-slate-500">
                                    Planowany czas: {formatHours(calculateHours(
                                        editedShift.plannedStart,
                                        editedShift.plannedEnd
                                    ))}
                                </p>
                                <p className="mt-1 font-semibold text-blue-700">
                                    Rzeczywisty czas: {editedShift.attendance === 'Present'
                                        ? formatHours(calculateHours(
                                            editedShift.actualStart,
                                            editedShift.actualEnd
                                        ))
                                        : '0,00 godz.'}
                                </p>
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedShift(null);
                                        setEditedShift(null);
                                    }}
                                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                                >
                                    Anuluj
                                </button>

                                <button
                                    type="button"
                                    onClick={() => void saveShift()}
                                    disabled={saving}
                                    className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                                >
                                    <Save size={16} />
                                    {saving ? 'Zapisywanie...' : 'Zapisz zmiany'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
