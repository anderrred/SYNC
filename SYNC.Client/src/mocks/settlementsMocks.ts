
export type AttendanceStatus = 'Present' | 'Absent' | 'Pending';

export type SettlementStatus = 'Pending' | 'Approved' | 'Exported';

export interface SettlementShift {
    id: number;
    employeeId: number;
    employeeName: string;
    date: string;
    plannedStart: string;
    plannedEnd: string;
    actualStart: string;
    actualEnd: string;
    attendance: AttendanceStatus;
    settlementStatus: SettlementStatus;
}

export const mockSettlementShifts: SettlementShift[] = [
    {
        id: 1,
        employeeId: 1,
        employeeName: 'Jan Kowalski',
        date: '2026-12-01',
        plannedStart: '06:00',
        plannedEnd: '14:00',
        actualStart: '06:00',
        actualEnd: '14:00',
        attendance: 'Present',
        settlementStatus: 'Approved',
    },
    {
        id: 2,
        employeeId: 1,
        employeeName: 'Jan Kowalski',
        date: '2026-12-03',
        plannedStart: '14:00',
        plannedEnd: '22:00',
        actualStart: '14:15',
        actualEnd: '22:00',
        attendance: 'Present',
        settlementStatus: 'Approved',
    },
    {
        id: 3,
        employeeId: 2,
        employeeName: 'Anna Nowak',
        date: '2026-12-02',
        plannedStart: '06:00',
        plannedEnd: '14:00',
        actualStart: '06:00',
        actualEnd: '14:00',
        attendance: 'Present',
        settlementStatus: 'Approved',
    },
    {
        id: 4,
        employeeId: 2,
        employeeName: 'Anna Nowak',
        date: '2026-12-05',
        plannedStart: '14:00',
        plannedEnd: '22:00',
        actualStart: '14:00',
        actualEnd: '22:00',
        attendance: 'Pending',
        settlementStatus: 'Pending',
    },
    {
        id: 5,
        employeeId: 3,
        employeeName: 'Piotr Wiśniewski',
        date: '2026-12-04',
        plannedStart: '06:00',
        plannedEnd: '14:00',
        actualStart: '06:00',
        actualEnd: '13:30',
        attendance: 'Present',
        settlementStatus: 'Approved',
    },
    {
        id: 6,
        employeeId: 3,
        employeeName: 'Piotr Wiśniewski',
        date: '2026-12-06',
        plannedStart: '14:00',
        plannedEnd: '22:00',
        actualStart: '',
        actualEnd: '',
        attendance: 'Absent',
        settlementStatus: 'Pending',
    },
];
