import type { SettlementShift } from '../mocks/settlementsMocks';

function calculateHours(start: string, end: string): number {
    if (!start || !end) return 0;

    const [startHour, startMinute] = start.split(':').map(Number);
    const [endHour, endMinute] = end.split(':').map(Number);

    let minutes = endHour * 60 + endMinute - (startHour * 60 + startMinute);

    if (minutes < 0) minutes += 24 * 60;

    return minutes / 60;
}

export async function exportSettlementStatistics(
    shifts: SettlementShift[],
    month: string,
    year: string
): Promise<void> {
    const XLSX = await import('xlsx');
    const rows = shifts.map((shift) => ({
        Pracownik: shift.employeeName,
        Data: shift.date,
        'Planowany start': shift.plannedStart,
        'Planowany koniec': shift.plannedEnd,
        'Rzeczywisty start': shift.actualStart || '—',
        'Rzeczywisty koniec': shift.actualEnd || '—',
        'Planowane godziny': calculateHours(
            shift.plannedStart,
            shift.plannedEnd
        ),
        'Rzeczywiste godziny': shift.attendance === 'Present'
            ? calculateHours(shift.actualStart, shift.actualEnd)
            : 0,
        Obecność: shift.attendance === 'Present'
            ? 'Obecny'
            : shift.attendance === 'Absent'
                ? 'Nieobecny'
                : 'Oczekuje',
        Rozliczenie: shift.settlementStatus === 'Approved'
            ? 'Zatwierdzone'
            : shift.settlementStatus === 'Exported'
                ? 'Wyeksportowane'
                : 'Oczekujące',
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Statystyki zmian');

    XLSX.writeFile(
        workbook,
        `statystyki-zmian-${year}-${String(Number(month) + 1).padStart(2, '0')}.xlsx`
    );
}
