import axios from 'axios';
import axiosClient from './axiosClient';

export type AttendanceStatus = 'Present' | 'Absent' | 'Pending';
export type SettlementStatus = 'Pending' | 'Approved' | 'Exported';

export interface SettlementShift {
    id: number;
    shiftId: number;
    employeeId: number;
    employeeName: string;
    date: string;
    plannedStart: string;
    plannedEnd: string;
    actualStart: string;
    actualEnd: string;
    attendance: AttendanceStatus;
    settlementStatus: SettlementStatus;
    actualHoursWorked: number | null;
}

export interface WorkerPayroll {
    workerId: number;
    fullName: string;
    confirmedShiftsCount: number;
    totalHours: number;
    hourlyRate: number;
    taxStatus: string;
    grossAmount: number;
    netAmount: number;
}

export interface MonthlyPayrollReport {
    month: number;
    year: number;
    defaultHourlyRate: number;
    workers: WorkerPayroll[];
}

interface SettlementShiftDto {
    assignmentId: number;
    shiftId: number;
    workerId: number;
    workerFullName: string;
    startTime: string;
    endTime: string;
    description: string;
    isPresent: boolean;
    actualHoursWorked: number | null;
    exportedToFakturownia?: boolean;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
    if (axios.isAxiosError(error)) {
        if (error.response?.status === 403) {
            return 'Brak uprawnień do tej operacji.';
        }

        if (error.code === 'ECONNABORTED' || error.message === 'Network Error') {
            return 'Przekroczono czas oczekiwania na odpowiedź serwera.';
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

function pad(value: number) {
    return String(value).padStart(2, '0');
}

function formatLocalTime(date: Date) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatLocalDate(date: Date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function calculateHours(start: string, end: string): number {
    if (!start || !end) return 0;

    const [startHour, startMinute] = start.split(':').map(Number);
    const [endHour, endMinute] = end.split(':').map(Number);

    let minutes = endHour * 60 + endMinute - (startHour * 60 + startMinute);
    if (minutes < 0) minutes += 24 * 60;

    return minutes / 60;
}

function mapAttendance(dto: SettlementShiftDto): AttendanceStatus {
    if (dto.isPresent) return 'Present';
    if (dto.actualHoursWorked === 0) return 'Absent';
    return 'Pending';
}

export function mapSettlementShift(dto: SettlementShiftDto): SettlementShift {
    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);
    const attendance = mapAttendance(dto);
    const plannedStart = formatLocalTime(start);
    const plannedEnd = formatLocalTime(end);

    let actualStart = '';
    let actualEnd = '';

    if (attendance === 'Present') {
        actualStart = plannedStart;
        if (dto.actualHoursWorked != null) {
            const actualEndDate = new Date(start.getTime() + dto.actualHoursWorked * 36e5);
            actualEnd = formatLocalTime(actualEndDate);
        } else {
            actualEnd = plannedEnd;
        }
    }

    return {
        id: dto.assignmentId,
        shiftId: dto.shiftId,
        employeeId: dto.workerId,
        employeeName: dto.workerFullName,
        date: formatLocalDate(start),
        plannedStart,
        plannedEnd,
        actualStart,
        actualEnd,
        attendance,
        settlementStatus: dto.exportedToFakturownia
            ? 'Exported'
            : attendance === 'Present'
                ? 'Approved'
                : 'Pending',
        actualHoursWorked: dto.actualHoursWorked,
    };
}

export async function getMyPayroll(month: number, year: number): Promise<WorkerPayroll> {
    try {
        const { data } = await axiosClient.get<WorkerPayroll>('/Users/me/payroll', {
            params: { month, year },
        });
        return data;
    } catch (error) {
        throw new Error(getApiErrorMessage(error, 'Nie udało się pobrać rozliczenia.'));
    }
}

export async function getMonthlyPayroll(month: number, year: number): Promise<MonthlyPayrollReport> {
    try {
        const { data } = await axiosClient.get<MonthlyPayrollReport>('/Shifts/payroll', {
            params: { month, year },
        });
        return data;
    } catch (error) {
        throw new Error(getApiErrorMessage(error, 'Nie udało się pobrać raportu płacowego.'));
    }
}

export async function getSettlementShifts(month: number, year: number): Promise<SettlementShift[]> {
    try {
        const { data } = await axiosClient.get<SettlementShiftDto[]>('/Shifts/settlements', {
            params: { month, year },
        });
        return Array.isArray(data) ? data.map(mapSettlementShift) : [];
    } catch (error) {
        throw new Error(getApiErrorMessage(error, 'Nie udało się pobrać rozliczeń zmian.'));
    }
}

export async function confirmAttendance(
    shiftId: number,
    workerId: number,
    attendance: AttendanceStatus,
    actualHoursWorked: number | null,
): Promise<string> {
    const payload =
        attendance === 'Pending'
            ? { isPresent: null, actualHoursWorked: null }
            : attendance === 'Absent'
                ? { isPresent: false, actualHoursWorked: 0 }
                : { isPresent: true, actualHoursWorked };

    try {
        const { data } = await axiosClient.put<{ message?: string }>(
            `/Shifts/${shiftId}/attendance/${workerId}`,
            payload,
        );
        return data?.message ?? 'Obecność oraz liczba godzin zostały zaktualizowane.';
    } catch (error) {
        throw new Error(getApiErrorMessage(error, 'Nie udało się zapisać obecności.'));
    }
}

export async function exportPayrollToFakturownia(
    month: number,
    year: number,
): Promise<string> {
    try {
        const { data } = await axiosClient.post<{ message?: string }>(
            '/Shifts/export-payroll',
            null,
            {
                params: { month, year },
                timeout: 35000,
            },
        );
        return data?.message ?? 'Eksport do Fakturowni zakończony pomyślnie.';
    } catch (error) {
        throw new Error(getApiErrorMessage(error, 'Nie udało się wyeksportować rozliczeń do Fakturowni.'));
    }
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
            ? (shift.actualHoursWorked ?? calculateHours(shift.actualStart, shift.actualEnd))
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
