using SYNC.Api.Entities;

namespace SYNC.Api.DTOs;

public enum OperationErrorKind
{
    None,
    BadRequest,
    NotFound,
    Conflict
}

public record OperationResult(
    bool Success,
    string Message,
    OperationErrorKind ErrorKind = OperationErrorKind.None
);
public record CreateShiftPoolDto(DateTime StartTime, DateTime EndTime, string Description, int Spots);
public record CrmWorkerDto(int WorkerId, string FullName);
public record CrmShiftDto(
    int ShiftId, 
    DateTime StartTime, 
    DateTime EndTime, 
    string Description, 
    int RequiredWorkers, 
    List<CrmWorkerDto> AssignedWorkers
);

public record WorkerListDto(int Id, string FullName, string Email, string PhoneNumber);
public record WorkerHrDto(int Id, string FullName, string Email, string PhoneNumber, int ShiftsThisMonth);
public record CreateWorkerDto(string FullName, string Email, string PhoneNumber, string Password);
public record WorkerStatsDto(int TotalWorkers, int ActiveWorkersToday);
public record UpdateWorkerDto(string FullName, string PhoneNumber, string Email);
public record ImportWorkerDto(string FullName, string PhoneNumber, string Email, string Password);
public record WorkerIndividualStatsDto(
    int WorkerId, 
    string FullName, 
    int TotalShifts, 
    int DayShifts, 
    int NightShifts
);

public record ImportResultDto(int Successful, int Failed, List<string> Errors);

public record MyShiftDto(
    int AssignmentId,
    int ShiftId,
    DateTime StartTime,
    DateTime EndTime,
    string Description,
    bool IsReplacementRequested
);

public record MarketplaceOfferDto(
    int AssignmentId,
    int ShiftId,
    int OwnerId,
    string OwnerFullName,
    DateTime StartTime,
    DateTime EndTime,
    string Description
);

public record WorkerPayrollDto(
    int WorkerId,
    string FullName,
    int ConfirmedShiftsCount,
    decimal TotalHours,
    decimal HourlyRate,
    TaxStatus TaxStatus,
    decimal GrossAmount,
    decimal NetAmount
);

public record PayrollCalculationResultDto(
    bool Success,
    string Message,
    WorkerPayrollDto? Payroll
);

public record MonthlyPayrollReportDto(
    int Month,
    int Year,
    decimal DefaultHourlyRate,
    List<WorkerPayrollDto> Workers
);

public record SettlementShiftDto(
    int AssignmentId,
    int ShiftId,
    int WorkerId,
    string WorkerFullName,
    DateTime StartTime,
    DateTime EndTime,
    string Description,
    bool IsPresent,
    decimal? ActualHoursWorked,
    bool ExportedToFakturownia
);

public record ConfirmAttendanceDto(
    bool? IsPresent,
    decimal? ActualHoursWorked
);

public record ExportPayrollResultDto(
    bool Success,
    string Message,
    int DocumentsCreated
);