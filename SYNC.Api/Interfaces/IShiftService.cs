using SYNC.Api.DTOs;

namespace SYNC.Api.Interfaces;

public interface IShiftService
{
    Task<OperationResult> CreateShiftPoolAsync(CreateShiftPoolDto dto, int coordinatorId);
    Task<List<CrmShiftDto>> GetAllShiftsAsync();
    Task<CrmShiftDto?> GetShiftByIdAsync(int shiftId);
    Task<OperationResult> AssignWorkerManuallyAsync(int shiftId, int workerId);
    Task<OperationResult> RemoveWorkerFromShiftAsync(int shiftId, int workerId);
    Task<OperationResult> DeleteShiftAsync(int shiftId);
    
    Task<List<WorkerListDto>> GetAllWorkersAsync();
    Task<List<WorkerHrDto>> GetStaffAsync(int month, int year);
    Task<WorkerHrDto?> GetStaffMemberAsync(int workerId, int month, int year);
    Task<OperationResult> CreateWorkerAsync(CreateWorkerDto dto);
    Task<List<WorkerIndividualStatsDto>> GetWorkersStatsAsync();
    Task<ImportResultDto> ImportWorkersFromExcelAsync(Stream excelStream);
    Task<OperationResult> UpdateWorkerAsync(int workerId, UpdateWorkerDto dto);
    Task<OperationResult> DeleteWorkerAsync(int workerId);
    Task<List<MyShiftDto>> GetMyShiftsAsync(int userId, DateTime? from = null, DateTime? to = null);
    Task<List<MarketplaceOfferDto>> GetMarketplaceOffersAsync(int currentWorkerId);
    Task<OperationResult> RequestReplacementAsync(int shiftId, int workerId);
    Task<OperationResult> TakeReplacementShiftAsync(int shiftId, int takingWorkerId);
    Task<OperationResult> ConfirmAttendanceAsync(int shiftId, int workerId, bool? isPresent, decimal? actualHoursWorked = null);
    Task<PayrollCalculationResultDto> CalculateWorkerPayrollAsync(int workerId, int month, int year);
    Task<MonthlyPayrollReportDto> GetMonthlyPayrollReportAsync(int month, int year);
    Task<List<SettlementShiftDto>> GetSettlementShiftsAsync(int month, int year);
    Task<ExportPayrollResultDto> ExportPayrollToFakturowniaAsync(int month, int year);
    decimal GetDefaultHourlyRate();
    Task<ScanAttendanceResultDto> ScanEntryQrAsync(string token);
}