using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SYNC.Api.DTOs;
using SYNC.Api.Interfaces;

namespace SYNC.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ShiftsController : ControllerBase
{
    private readonly IShiftService _shiftService;

    public ShiftsController(IShiftService shiftService)
    {
        _shiftService = shiftService;
    }

    private int GetUserId()
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(claim, out int userId) ? userId : 0;
    }

    [HttpPost("create-pool")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateShiftPool([FromBody] CreateShiftPoolDto dto)
    {
        var result = await _shiftService.CreateShiftPoolAsync(dto, GetUserId());
        if (!result.Success) return BadRequest(new { title = result.Message });
        
        return Ok(new { message = result.Message });
    }

    [HttpGet("all")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetAllShifts()
    {
        var shifts = await _shiftService.GetAllShiftsAsync();
        return Ok(shifts);
    }

    [HttpGet("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetShiftById(int id)
    {
        var shift = await _shiftService.GetShiftByIdAsync(id);
        if (shift == null)
            return NotFound(new { title = "Nie znaleziono takiej zmiany." });

        return Ok(shift);
    }

    [HttpPost("{shiftId}/assign/{workerId}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> AssignWorkerManually(int shiftId, int workerId)
    {
        var result = await _shiftService.AssignWorkerManuallyAsync(shiftId, workerId);
        if (!result.Success) return BadRequest(new { title = result.Message });

        return Ok(new { message = result.Message });
    }

    [HttpDelete("{shiftId}/remove/{workerId}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> RemoveWorkerFromShift(int shiftId, int workerId)
    {
        var result = await _shiftService.RemoveWorkerFromShiftAsync(shiftId, workerId);
        if (!result.Success) return BadRequest(new { title = result.Message });

        return Ok(new { message = result.Message });
    }

    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteShift(int id)
    {
        var result = await _shiftService.DeleteShiftAsync(id);
        if (!result.Success) return BadRequest(new { title = result.Message });
        
        return Ok(new { message = result.Message });
    }
    [HttpGet("workers")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetAllWorkers()
    {
        return Ok(await _shiftService.GetAllWorkersAsync());
    }

    [HttpGet("workers/staff")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetStaff([FromQuery] int month, [FromQuery] int year)
    {
        if (month is < 1 or > 12 || year < 2000)
            return BadRequest(new { title = "Podaj poprawny miesiąc i rok." });

        return Ok(await _shiftService.GetStaffAsync(month, year));
    }

    [HttpGet("workers/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetStaffMember(int id, [FromQuery] int month, [FromQuery] int year)
    {
        if (month is < 1 or > 12 || year < 2000)
        {
            month = DateTime.Now.Month;
            year = DateTime.Now.Year;
        }

        var worker = await _shiftService.GetStaffMemberAsync(id, month, year);
        if (worker == null)
            return NotFound(new { title = "Pracownik nie został znaleziony." });

        return Ok(worker);
    }

    [HttpPost("workers")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateWorker([FromBody] CreateWorkerDto dto)
    {
        var result = await _shiftService.CreateWorkerAsync(dto);
        if (!result.Success) return BadRequest(new { title = result.Message });

        return Ok(new { message = result.Message });
    }

    [HttpGet("workers/stats")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetWorkersStats()
    {
        return Ok(await _shiftService.GetWorkersStatsAsync());
    }

    [HttpPut("workers/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateWorker(int id, [FromBody] UpdateWorkerDto dto)
    {
        var result = await _shiftService.UpdateWorkerAsync(id, dto);
        if (!result.Success) return BadRequest(new { title = result.Message });
        
        return Ok(new { message = result.Message });
    }

    [HttpDelete("workers/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteWorker(int id)
    {
        var result = await _shiftService.DeleteWorkerAsync(id);
        if (!result.Success) return BadRequest(new { title = result.Message });
        
        return Ok(new { message = result.Message });
    }

    [HttpPost("workers/import")]
    [Authorize(Roles = "Admin")]
    [RequestSizeLimit(2 * 1024 * 1024)]
    public async Task<IActionResult> ImportWorkers(IFormFile file)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { title = "Plik jest pusty lub nie został przesłany." });

        if (file.Length > 2 * 1024 * 1024)
            return BadRequest(new { title = "Plik jest za duży. Maksymalny rozmiar to 2 MB." });

        if (!file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { title = "Obsługiwany jest tylko format .xlsx." });

        using var stream = file.OpenReadStream();
        var result = await _shiftService.ImportWorkersFromExcelAsync(stream);

        if (result.Successful == 0 && result.Failed > 0)
            return BadRequest(new
            {
                title = result.Errors.FirstOrDefault() ?? "Import nie powiódł się.",
                successful = result.Successful,
                failed = result.Failed,
                errors = result.Errors
            });
        
        return Ok(result);
    }
    [HttpGet("/api/Users/me/shifts")]
    [Authorize]
    public async Task<IActionResult> GetMyShifts([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                          ?? User.FindFirst("sub")?.Value
                          ?? User.FindFirst("userId")?.Value;

        if (!int.TryParse(userIdClaim, out var userId))
            return Unauthorized();

        var shifts = await _shiftService.GetMyShiftsAsync(userId, from, to);
        return Ok(shifts);
    }

    [HttpGet("/api/Users/me/payroll")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> GetMyPayroll([FromQuery] int? month, [FromQuery] int? year)
    {
        var userId = GetUserId();
        if (userId == 0)
            return Unauthorized();

        var selectedMonth = month ?? DateTime.Now.Month;
        var selectedYear = year ?? DateTime.Now.Year;

        var result = await _shiftService.CalculateWorkerPayrollAsync(userId, selectedMonth, selectedYear);
        if (!result.Success)
            return BadRequest(new { title = result.Message });

        return Ok(result.Payroll);
    }

    [HttpGet("payroll")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetMonthlyPayroll([FromQuery] int month, [FromQuery] int year)
    {
        if (month is < 1 or > 12 || year < 2000)
            return BadRequest(new { title = "Podaj poprawny miesiąc i rok." });

        return Ok(await _shiftService.GetMonthlyPayrollReportAsync(month, year));
    }

    [HttpGet("settlements")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetSettlementShifts([FromQuery] int month, [FromQuery] int year)
    {
        if (month is < 1 or > 12 || year < 2000)
            return BadRequest(new { title = "Podaj poprawny miesiąc i rok." });

        return Ok(await _shiftService.GetSettlementShiftsAsync(month, year));
    }

    [HttpPost("export-payroll")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ExportPayroll([FromQuery] int month, [FromQuery] int year)
    {
        if (month is < 1 or > 12 || year < 2000)
            return BadRequest(new { title = "Podaj poprawny miesiąc i rok." });

        var result = await _shiftService.ExportPayrollToFakturowniaAsync(month, year);
        if (!result.Success)
            return BadRequest(new { title = result.Message, documentsCreated = result.DocumentsCreated });

        return Ok(new { message = result.Message, documentsCreated = result.DocumentsCreated });
    }

    [HttpPut("{shiftId:int}/attendance/{workerId:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ConfirmAttendance(int shiftId, int workerId, [FromBody] ConfirmAttendanceDto? dto)
    {
        if (dto == null)
            return BadRequest(new { title = "Brak danych obecności." });

        var result = await _shiftService.ConfirmAttendanceAsync(
            shiftId,
            workerId,
            dto.IsPresent,
            dto.ActualHoursWorked);

        return FromOperationResult(result);
    }

    [HttpGet("marketplace")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> GetMarketplaceOffers()
    {
        var userId = GetUserId();
        if (userId == 0)
            return Unauthorized();

        var offers = await _shiftService.GetMarketplaceOffersAsync(userId);
        return Ok(offers);
    }

    [HttpPost("{shiftId:int}/request-replacement")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> RequestReplacement(int shiftId)
    {
        var userId = GetUserId();
        if (userId == 0)
            return Unauthorized();

        var result = await _shiftService.RequestReplacementAsync(shiftId, userId);
        return FromOperationResult(result);
    }

    [HttpPost("{shiftId:int}/take-replacement")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> TakeReplacement(int shiftId)
    {
        var userId = GetUserId();
        if (userId == 0)
            return Unauthorized();

        var result = await _shiftService.TakeReplacementShiftAsync(shiftId, userId);
        return FromOperationResult(result);
    }

    private IActionResult FromOperationResult(OperationResult result)
    {
        if (result.Success)
            return Ok(new { message = result.Message });

        return result.ErrorKind switch
        {
            OperationErrorKind.NotFound => NotFound(new { title = result.Message }),
            OperationErrorKind.Conflict => Conflict(new { title = result.Message }),
            _ => BadRequest(new { title = result.Message })
        };
    }
    [HttpPost("scan-qr")]
    [Authorize(Roles = "Admin,Leader")]
    public async Task<IActionResult> ScanQr([FromBody] ScanQrTokenDto? dto)
    {
        if (dto == null || string.IsNullOrWhiteSpace(dto.Token))
            return BadRequest(new ScanAttendanceResultDto(
                false,
                "Brak tokenu QR.",
                ScanAttendanceErrorKind.InvalidToken,
                null,
                null,
                null,
                null));

        var result = await _shiftService.ScanEntryQrAsync(dto.Token);

        if (result.Success)
            return Ok(result);

        return result.ErrorKind switch
        {
            ScanAttendanceErrorKind.AlreadyPresent => Conflict(result),
            ScanAttendanceErrorKind.ExportedToFakturownia => Conflict(result),
            ScanAttendanceErrorKind.UserNotFound => NotFound(result),
            _ => BadRequest(result)
        };
    }
}