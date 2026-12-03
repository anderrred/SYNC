
import { Fragment, useMemo, useState } from 'react';
import {
    CalendarDays,
    Clock3,
    Users,
    ChevronDown,
    ChevronUp,
    Save,
    FileSpreadsheet,
} from 'lucide-react';

import {
    mockSettlementShifts,
    type SettlementShift,
    type AttendanceStatus,
} from '../../mocks/settlementsMocks';

import { exportSettlementStatistics } from '../../api/settlements';
import { useNotification } from '../../context/NotificationContext';

const months = [
    'Styczeń', 'Luty', 'Marzec', 'Kwiecień',
    'Maj', 'Czerwiec', 'Lipiec', 'Sierpień',
    'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];

const years = ['2025', '2026', '2027'];

function calculateHours(start: string, end: string): number {
    if (!start || !end) return 0;

    const [startHour, startMinute] = start.split(':').map(Number);
    const [endHour, endMinute] = end.split(':').map(Number);

    let minutes = endHour * 60 + endMinute - (startHour * 60 + startMinute);

    if (minutes < 0) minutes += 24 * 60;

    return minutes / 60;
}

function formatHours(hours: number): string {
    return `${hours.toFixed(2).replace('.', ',')} godz.`;
}

export default function SettlementsTab() {
    const now = new Date();
    const { showSuccess, showError } = useNotification();

    const [month, setMonth] = useState(String(now.getMonth()));
    const [year, setYear] = useState(String(now.getFullYear()));

    const [shifts, setShifts] = useState<SettlementShift[]>(
        mockSettlementShifts
    );

    const [expandedEmployee, setExpandedEmployee] = useState<number | null>(null);
    const [selectedShift, setSelectedShift] = useState<number | null>(null);
    const [editedShift, setEditedShift] = useState<SettlementShift | null>(null);

    const filteredShifts = useMemo(
        () =>
            shifts.filter((shift) => {
                const date = new Date(`${shift.date}T12:00:00`);

                return (
                    date.getMonth() === Number(month) &&
                    date.getFullYear() === Number(year)
                );
            }),
        [shifts, month, year]
    );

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
                        ? sum + calculateHours(shift.actualStart, shift.actualEnd)
                        : sum,
                0
            );

            return {
                id,
                name: employeeShifts[0].employeeName,
                shifts: employeeShifts.length,
                plannedHours,
                actualHours,
                employeeShifts,
            };
        });
    }, [filteredShifts]);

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
            console.error('Błąd eksportu Excel:', error);
            showError('Nie udało się wygenerować pliku Excel.');
        }
    }

    function openShift(shift: SettlementShift) {
        setSelectedShift(shift.id);
        setEditedShift({ ...shift });
    }

    function saveShift() {
        if (!editedShift) return;

        setShifts((previous) =>
            previous.map((shift) =>
                shift.id === editedShift.id ? editedShift : shift
            )
        );

        setSelectedShift(null);
        setEditedShift(null);

        showSuccess('Korekta godzin została zapisana.');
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
                        <table className="w-full min-w-[700px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-blue-100 text-slate-500">
                                    <th className="px-4 py-3 font-medium">Pracownik</th>
                                    <th className="px-4 py-3 font-medium">Liczba zmian</th>
                                    <th className="px-4 py-3 font-medium">Planowane godziny</th>
                                    <th className="px-4 py-3 font-medium">Rzeczywiste godziny</th>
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
                                                <td colSpan={5} className="bg-blue-50/40 p-4">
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
                                    onClick={saveShift}
                                    className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                                >
                                    <Save size={16} />
                                    Zapisz zmiany
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
