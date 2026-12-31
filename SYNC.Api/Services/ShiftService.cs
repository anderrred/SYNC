using System.Net.Mail;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using SYNC.Api.Data;
using SYNC.Api.DTOs;
using SYNC.Api.Entities;
using SYNC.Api.Interfaces;

namespace SYNC.Api.Services;

public class ShiftService : IShiftService
{
    private readonly AppDbContext _db;
    private readonly IFakturowniaService _fakturowniaService;
    private readonly IEntryTokenService _entryTokenService;

    public ShiftService(AppDbContext db, IFakturowniaService fakturowniaService, IEntryTokenService entryTokenService)
    {
        _db = db;
        _fakturowniaService = fakturowniaService;
        _entryTokenService = entryTokenService;
    }

    public decimal GetDefaultHourlyRate() => PolishPayroll.GetMinimumHourlyRate(DateTime.Now.Year);

    public async Task<OperationResult> CreateShiftPoolAsync(CreateShiftPoolDto dto, int coordinatorId)
    {
        if (dto.Spots is < 1 or > 100)
            return new OperationResult(false, "Liczba miejsc musi być od 1 do 100.");

        var description = (dto.Description ?? "").Trim();
        if (string.IsNullOrWhiteSpace(description))
            return new OperationResult(false, "Dział zmiany jest wymagany.");

        if (description.Length > 80)
            return new OperationResult(false, "Nazwa działu jest za długa.");

        var start = dto.StartTime.ToUniversalTime();
        var end = dto.EndTime.ToUniversalTime();

        if (end <= start)
            return new OperationResult(false, "Godzina zakończenia musi być późniejsza niż godzina rozpoczęcia.");

        var shift = new Shift
        {
            StartTime = start,
            EndTime = end,
            RequiredWorkers = dto.Spots,
            Description = description,
            CoordinatorId = coordinatorId
        };

        _db.Shifts.Add(shift);
        await _db.SaveChangesAsync();

        return new OperationResult(true, $"Utworzono pulę na {dto.Spots} miejsc pomyślnie!");
    }

    public async Task<List<CrmShiftDto>> GetAllShiftsAsync()
    {
        return await _db.Shifts
            .AsNoTracking()
            .OrderBy(s => s.StartTime)
            .Select(s => new CrmShiftDto(
                s.Id,
                s.StartTime,
                s.EndTime,
                s.Description ?? "",
                s.RequiredWorkers,
                s.Assignments.Select(sa => new CrmWorkerDto(sa.Worker.Id, sa.Worker.FullName)).ToList()
            ))
            .ToListAsync();
    }

    public async Task<CrmShiftDto?> GetShiftByIdAsync(int shiftId)
    {
        return await _db.Shifts
            .AsNoTracking()
            .Where(s => s.Id == shiftId)
            .Select(s => new CrmShiftDto(
                s.Id,
                s.StartTime,
                s.EndTime,
                s.Description ?? "",
                s.RequiredWorkers,
                s.Assignments.Select(sa => new CrmWorkerDto(sa.Worker.Id, sa.Worker.FullName)).ToList()
            ))
            .FirstOrDefaultAsync();
    }

    public async Task<OperationResult> AssignWorkerManuallyAsync(int shiftId, int workerId)
    {
        var shift = await _db.Shifts
            .Include(s => s.Assignments)
            .FirstOrDefaultAsync(s => s.Id == shiftId);

        if (shift == null)
            return new OperationResult(false, "Nie znaleziono takiej zmiany.");

        var worker = await _db.Users.FirstOrDefaultAsync(u => u.Id == workerId);
        if (worker == null || worker.Role != UserRole.Worker)
            return new OperationResult(false, "Nie znaleziono pracownika do przypisania.");

        if (shift.Assignments.Count >= shift.RequiredWorkers)
            return new OperationResult(false, "Brak wolnych miejsc na tej zmianie.");

        if (shift.Assignments.Any(sa => sa.WorkerId == workerId))
            return new OperationResult(false, "Ten pracownik jest już przypisany do tej zmiany!");

        _db.ShiftAssignments.Add(new ShiftAssignment
        {
            ShiftId = shiftId,
            WorkerId = workerId,
            IsReplacementRequested = false
        });

        await _db.SaveChangesAsync();

        return new OperationResult(true, "Pracownik został pomyślnie przypisany ręcznie!");
    }

    public async Task<OperationResult> RemoveWorkerFromShiftAsync(int shiftId, int workerId)
    {
        var assignment = await _db.ShiftAssignments
            .FirstOrDefaultAsync(sa => sa.ShiftId == shiftId && sa.WorkerId == workerId);

        if (assignment == null)
            return new OperationResult(false, "Nie znaleziono pracownika na tej zmianie.");

        _db.ShiftAssignments.Remove(assignment);
        await _db.SaveChangesAsync();

        return new OperationResult(true, "Pracownik został usunięty ze zmiany.");
    }

    public async Task<OperationResult> DeleteShiftAsync(int shiftId)
    {
        var shift = await _db.Shifts.FindAsync(shiftId);
        if (shift == null)
            return new OperationResult(false, "Nie znaleziono takiej zmiany.");

        _db.Shifts.Remove(shift);
        await _db.SaveChangesAsync();

        return new OperationResult(true, "Zmiana została pomyślnie usunięta!");
    }

    public async Task<List<WorkerListDto>> GetAllWorkersAsync()
    {
        return await _db.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Worker)
            .Select(u => new WorkerListDto(u.Id, u.FullName, u.Email ?? "", u.PhoneNumber ?? ""))
            .ToListAsync();
    }

    public async Task<List<WorkerHrDto>> GetStaffAsync(int month, int year)
    {
        var workers = await _db.Users
            .AsNoTracking()
            .Include(u => u.Assignments)
            .ThenInclude(a => a.Shift)
            .Where(u => u.Role == UserRole.Worker)
            .OrderBy(u => u.FullName)
            .ToListAsync();

        return workers
            .Select(worker => ToWorkerHrDto(worker, month, year))
            .ToList();
    }

    public async Task<WorkerHrDto?> GetStaffMemberAsync(int workerId, int month, int year)
    {
        var worker = await _db.Users
            .AsNoTracking()
            .Include(u => u.Assignments)
            .ThenInclude(a => a.Shift)
            .FirstOrDefaultAsync(u => u.Id == workerId && u.Role == UserRole.Worker);

        return worker == null ? null : ToWorkerHrDto(worker, month, year);
    }

    public async Task<OperationResult> CreateWorkerAsync(CreateWorkerDto dto)
    {
        var fullName = (dto.FullName ?? "").Trim();
        var email = NormalizeEmail(dto.Email);
        var phone = (dto.PhoneNumber ?? "").Trim();
        var password = dto.Password ?? "";

        if (!IsValidPerson(fullName, email, phone, out var validationError))
            return new OperationResult(false, validationError);

        if (password.Length < 8 || password.Length > 72)
            return new OperationResult(false, "Hasło musi mieć od 8 do 72 znaków.");

        if (await EmailExistsAsync(email))
            return new OperationResult(false, "Użytkownik z tym adresem e-mail już istnieje.");

        _db.Users.Add(new User
        {
            FullName = fullName,
            Email = email,
            PhoneNumber = phone,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
            Role = UserRole.Worker
        });

        await _db.SaveChangesAsync();
        return new OperationResult(true, "Konto pracownika zostało utworzone.");
    }

    public async Task<List<WorkerIndividualStatsDto>> GetWorkersStatsAsync()
    {
        var workers = await _db.Users
            .Include(u => u.Assignments)
            .ThenInclude(a => a.Shift)
            .Where(u => u.Role == UserRole.Worker)
            .ToListAsync();

        var stats = new List<WorkerIndividualStatsDto>();

        foreach (var w in workers)
        {
            var assignments = w.Assignments.ToList();

            int dayShifts = assignments.Count(a =>
                a.Shift.StartTime.ToLocalTime().Hour >= 6 &&
                a.Shift.StartTime.ToLocalTime().Hour < 22);

            int nightShifts = assignments.Count - dayShifts;

            stats.Add(new WorkerIndividualStatsDto(w.Id, w.FullName, assignments.Count, dayShifts, nightShifts));
        }

        return stats;
    }

    public async Task<OperationResult> UpdateWorkerAsync(int workerId, UpdateWorkerDto dto)
    {
        var worker = await _db.Users.FindAsync(workerId);
        if (worker == null || worker.Role != UserRole.Worker)
            return new OperationResult(false, "Pracownik nie został znaleziony.");

        var fullName = (dto.FullName ?? "").Trim();
        var email = NormalizeEmail(dto.Email);
        var phone = (dto.PhoneNumber ?? "").Trim();

        if (!IsValidPerson(fullName, email, phone, out var validationError))
            return new OperationResult(false, validationError);

        if (await EmailExistsAsync(email, workerId))
            return new OperationResult(false, "Użytkownik z tym adresem e-mail już istnieje.");

        worker.FullName = fullName;
        worker.PhoneNumber = phone;
        worker.Email = email;

        await _db.SaveChangesAsync();
        return new OperationResult(true, "Dane pracownika zostały zaktualizowane.");
    }

    public async Task<OperationResult> DeleteWorkerAsync(int workerId)
    {
        var worker = await _db.Users
            .Include(u => u.Assignments)
            .FirstOrDefaultAsync(u => u.Id == workerId);

        if (worker == null || worker.Role != UserRole.Worker)
            return new OperationResult(false, "Pracownik nie został znaleziony.");

        if (worker.Assignments != null && worker.Assignments.Any())
        {
            _db.ShiftAssignments.RemoveRange(worker.Assignments);
        }

        _db.Users.Remove(worker);
        await _db.SaveChangesAsync();

        return new OperationResult(true, "Konto pracownika zostało usunięte.");
    }

    public async Task<ImportResultDto> ImportWorkersFromExcelAsync(Stream excelStream)
    {
        int successful = 0;
        int failed = 0;
        var errors = new List<string>();
        var emailsInFile = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        XLWorkbook workbook;
        try
        {
            workbook = new XLWorkbook(excelStream);
        }
        catch
        {
            return new ImportResultDto(0, 1, ["Nie udało się odczytać pliku. Wymagany jest poprawny arkusz .xlsx."]);
        }

        using (workbook)
        {
            var worksheet = workbook.Worksheets.FirstOrDefault();
            var usedRange = worksheet?.RangeUsed();
            if (worksheet == null || usedRange == null)
                return new ImportResultDto(0, 1, ["Arkusz jest pusty. Oczekiwane kolumny: Imię i nazwisko, Telefon, Email, Hasło."]);

            var headerRow = usedRange.FirstRow();
            if (!HasExpectedImportHeaders(headerRow))
            {
                return new ImportResultDto(0, 1, [
                    "Nieprawidłowy wiersz nagłówka. Wymagane kolumny: Imię i nazwisko, Telefon, Email, Hasło."
                ]);
            }

            var dataRows = usedRange.RowsUsed().Skip(1).ToList();
            if (dataRows.Count > 300)
                return new ImportResultDto(0, 1, ["Plik ma za dużo wierszy. Maksymalnie 300 pracowników na import."]);

            foreach (var row in dataRows)
            {
                try
                {
                    var fullName = CellText(row.Cell(1));
                    var phone = CellText(row.Cell(2));
                    var email = NormalizeEmail(CellText(row.Cell(3)));
                    var password = CellText(row.Cell(4));

                    if (string.IsNullOrWhiteSpace(fullName) &&
                        string.IsNullOrWhiteSpace(phone) &&
                        string.IsNullOrWhiteSpace(email) &&
                        string.IsNullOrWhiteSpace(password))
                    {
                        continue;
                    }

                    if (string.IsNullOrWhiteSpace(fullName) ||
                        string.IsNullOrWhiteSpace(phone) ||
                        string.IsNullOrWhiteSpace(email) ||
                        string.IsNullOrWhiteSpace(password))
                    {
                        failed++;
                        errors.Add($"Wiersz {row.RowNumber()}: wszystkie kolumny są wymagane.");
                        continue;
                    }

                    if (!IsValidEmail(email))
                    {
                        failed++;
                        errors.Add($"Wiersz {row.RowNumber()}: niepoprawny e-mail ({email}).");
                        continue;
                    }

                    if (password.Length < 8 || password.Length > 72)
                    {
                        failed++;
                        errors.Add($"Wiersz {row.RowNumber()}: hasło musi mieć od 8 do 72 znaków ({email}).");
                        continue;
                    }

                    if (!emailsInFile.Add(email))
                    {
                        failed++;
                        errors.Add($"Wiersz {row.RowNumber()}: e-mail {email} powtarza się w pliku.");
                        continue;
                    }

                    if (await EmailExistsAsync(email))
                    {
                        failed++;
                        errors.Add($"Wiersz {row.RowNumber()}: e-mail {email} już istnieje.");
                        continue;
                    }

                    if (!IsValidPerson(fullName, email, phone, out var personError))
                    {
                        failed++;
                        errors.Add($"Wiersz {row.RowNumber()}: {personError}");
                        continue;
                    }

                    _db.Users.Add(new User
                    {
                        FullName = fullName,
                        PhoneNumber = phone,
                        Email = email,
                        PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
                        Role = UserRole.Worker
                    });
                    successful++;
                }
                catch (Exception)
                {
                    failed++;
                    errors.Add($"Wiersz {row.RowNumber()}: nie udało się odczytać danych. Sprawdź, czy kolumny są tekstem.");
                }
            }
        }

        if (successful > 0)
            await _db.SaveChangesAsync();

        if (successful == 0 && failed == 0)
            errors.Add("Plik nie zawiera żadnych wierszy z danymi pracowników.");

        return new ImportResultDto(successful, failed, errors.Take(30).ToList());
    }

    private async Task<bool> EmailExistsAsync(string email, int exceptUserId = 0)
    {
        return await _db.Users.AnyAsync(u =>
            u.Id != exceptUserId &&
            u.Email != null &&
            u.Email.ToLower() == email);
    }

    private static string NormalizeEmail(string? email)
    {
        return (email ?? "").Trim().ToLowerInvariant();
    }

    private static bool IsValidPerson(string fullName, string email, string phone, out string error)
    {
        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 80)
        {
            error = "Imię i nazwisko są wymagane (maksymalnie 80 znaków).";
            return false;
        }

        if (!IsValidEmail(email) || email.Length > 120)
        {
            error = "Podaj poprawny adres e-mail.";
            return false;
        }

        if (string.IsNullOrWhiteSpace(phone) || phone.Length > 30)
        {
            error = "Numer telefonu jest wymagany (maksymalnie 30 znaków).";
            return false;
        }

        error = "";
        return true;
    }

    private static string CellText(IXLCell cell)
    {
        if (cell.IsEmpty())
            return "";

        if (cell.DataType == XLDataType.Number)
            return cell.GetDouble().ToString("0", System.Globalization.CultureInfo.InvariantCulture);

        return cell.GetFormattedString().Trim();
    }

    public async Task<OperationResult> RequestReplacementAsync(int shiftId, int workerId)
    {
        var assignment = await _db.ShiftAssignments
            .FirstOrDefaultAsync(sa => sa.ShiftId == shiftId && sa.WorkerId == workerId);

        if (assignment == null)
            return new OperationResult(false, "Nie jesteś przypisany do tej zmiany.", OperationErrorKind.BadRequest);

        if (assignment.IsReplacementRequested)
            return new OperationResult(false, "Ta zmiana jest już wystawiona na giełdzie.", OperationErrorKind.Conflict);

        assignment.IsReplacementRequested = true;
        await _db.SaveChangesAsync();

        return new OperationResult(true, "Zmiana została wystawiona na giełdę.");
    }

    public async Task<OperationResult> TakeReplacementShiftAsync(int shiftId, int takingWorkerId)
    {
        var assignment = await _db.ShiftAssignments
            .Include(sa => sa.Shift)
            .FirstOrDefaultAsync(sa => sa.ShiftId == shiftId && sa.IsReplacementRequested);

        if (assignment == null)
            return new OperationResult(false, "Nie znaleziono dostępnej zmiany na giełdzie.", OperationErrorKind.NotFound);

        if (assignment.WorkerId == takingWorkerId)
            return new OperationResult(false, "Nie możesz przejąć własnej oferty zmiany.", OperationErrorKind.Conflict);

        var workerExists = await _db.Users.AnyAsync(u => u.Id == takingWorkerId && u.Role == UserRole.Worker);
        if (!workerExists)
            return new OperationResult(false, "Nie znaleziono pracownika.", OperationErrorKind.BadRequest);

        var alreadyAssigned = await _db.ShiftAssignments
            .AnyAsync(sa => sa.ShiftId == shiftId && sa.WorkerId == takingWorkerId);
        if (alreadyAssigned)
            return new OperationResult(false, "Jesteś już przypisany do tej zmiany.", OperationErrorKind.Conflict);

        var targetStart = assignment.Shift.StartTime;
        var targetEnd = assignment.Shift.EndTime;

        var hasTimeConflict = await _db.ShiftAssignments
            .Include(sa => sa.Shift)
            .AnyAsync(sa =>
                sa.WorkerId == takingWorkerId &&
                sa.ShiftId != shiftId &&
                sa.Shift.StartTime < targetEnd &&
                sa.Shift.EndTime > targetStart);

        if (hasTimeConflict)
            return new OperationResult(false, "Masz już inną zmianę w kolidujących godzinach.", OperationErrorKind.Conflict);

        assignment.WorkerId = takingWorkerId;
        assignment.IsReplacementRequested = false;

        await _db.SaveChangesAsync();

        return new OperationResult(true, "Zmiana została przejęta.");
    }

    private static WorkerHrDto ToWorkerHrDto(User worker, int month, int year)
    {
        var shiftsThisMonth = worker.Assignments.Count(assignment =>
        {
            var start = assignment.Shift.StartTime.ToLocalTime();
            return start.Month == month && start.Year == year;
        });

        return new WorkerHrDto(
            worker.Id,
            worker.FullName,
            worker.Email ?? "",
            worker.PhoneNumber ?? "",
            shiftsThisMonth
        );
    }

    private static bool IsValidEmail(string email)
    {
        if (string.IsNullOrWhiteSpace(email))
            return false;

        try
        {
            _ = new MailAddress(email);
            return email.Contains('@');
        }
        catch
        {
            return false;
        }
    }

    private static bool HasExpectedImportHeaders(IXLRangeRow headerRow)
    {
        var name = NormalizeHeader(headerRow.Cell(1).GetValue<string>());
        var phone = NormalizeHeader(headerRow.Cell(2).GetValue<string>());
        var email = NormalizeHeader(headerRow.Cell(3).GetValue<string>());
        var password = NormalizeHeader(headerRow.Cell(4).GetValue<string>());

        var nameOk = name.Contains("imie") || name.Contains("nazwisko") || name.Contains("name");
        var phoneOk = phone.Contains("telefon") || phone.Contains("phone");
        var emailOk = email.Contains("email") || email.Contains("mail");
        var passwordOk = password.Contains("haslo") || password.Contains("password");

        return nameOk && phoneOk && emailOk && passwordOk;
    }

    private static string NormalizeHeader(string value)
    {
        return (value ?? "")
            .Trim()
            .ToLowerInvariant()
            .Replace("ą", "a")
            .Replace("ć", "c")
            .Replace("ę", "e")
            .Replace("ł", "l")
            .Replace("ń", "n")
            .Replace("ó", "o")
            .Replace("ś", "s")
            .Replace("ź", "z")
            .Replace("ż", "z");

    }

    public async Task<List<MyShiftDto>> GetMyShiftsAsync(int userId, DateTime? from = null, DateTime? to = null)
    {
        var query = _db.ShiftAssignments
            .AsNoTracking()
            .Include(a => a.Shift)
            .Where(a => a.WorkerId == userId);

        if (from.HasValue)
            query = query.Where(a => a.Shift.EndTime >= from.Value.ToUniversalTime());

        if (to.HasValue)
            query = query.Where(a => a.Shift.StartTime <= to.Value.ToUniversalTime());

        return await query
            .OrderBy(a => a.Shift.StartTime)
            .Select(a => new MyShiftDto(
                a.Id,
                a.ShiftId,
                a.Shift.StartTime,
                a.Shift.EndTime,
                a.Shift.Description ?? "Zmiana",
                a.IsReplacementRequested
            ))
            .ToListAsync();
    }

    public async Task<List<MarketplaceOfferDto>> GetMarketplaceOffersAsync(int currentWorkerId)
    {
        return await _db.ShiftAssignments
            .AsNoTracking()
            .Where(sa => sa.IsReplacementRequested && sa.WorkerId != currentWorkerId)
            .OrderBy(sa => sa.Shift.StartTime)
            .Select(sa => new MarketplaceOfferDto(
                sa.Id,
                sa.ShiftId,
                sa.WorkerId,
                sa.Worker.FullName,
                sa.Shift.StartTime,
                sa.Shift.EndTime,
                sa.Shift.Description ?? "Zmiana"
            ))
            .ToListAsync();
    }
    
    public async Task<OperationResult> ConfirmAttendanceAsync(
        int shiftId,
        int workerId,
        bool? isPresent,
        decimal? actualHoursWorked = null)
    {
        if (actualHoursWorked.HasValue && (actualHoursWorked.Value < 0 || actualHoursWorked.Value > 24))
            return new OperationResult(false, "Liczba przepracowanych godzin musi być w przedziale od 0 do 24.", OperationErrorKind.BadRequest);

        var assignment = await _db.ShiftAssignments
            .FirstOrDefaultAsync(sa => sa.ShiftId == shiftId && sa.WorkerId == workerId);

        if (assignment == null)
            return new OperationResult(false, "Nie znaleziono przypisania pracownika do tej zmiany.", OperationErrorKind.NotFound);

        if (assignment.ExportedToFakturownia)
            return new OperationResult(false, "Nie można zmieniać obecności po eksporcie rozliczenia do Fakturowni.", OperationErrorKind.Conflict);

        if (!isPresent.HasValue)
        {
            assignment.IsPresent = false;
            assignment.ActualHoursWorked = null;
        }
        else if (!isPresent.Value)
        {
            assignment.IsPresent = false;
            assignment.ActualHoursWorked = 0m;
        }
        else
        {
            assignment.IsPresent = true;
            assignment.ActualHoursWorked = actualHoursWorked;
        }

        await _db.SaveChangesAsync();
        return new OperationResult(true, "Obecność oraz liczba godzin zostały zaktualizowane.");
    }

    public async Task<PayrollCalculationResultDto> CalculateWorkerPayrollAsync(int workerId, int month, int year)
    {
        if (month is < 1 or > 12 || year < 2000)
            return new PayrollCalculationResultDto(false, "Podaj poprawny miesiąc i rok.", null);

        var worker = await _db.Users
            .AsNoTracking()
            .Include(u => u.Assignments)
                .ThenInclude(a => a.Shift)
            .FirstOrDefaultAsync(u => u.Id == workerId && u.Role == UserRole.Worker);

        if (worker == null)
            return new PayrollCalculationResultDto(false, "Nie znaleziono pracownika.", null);

        var hourlyRate = PolishPayroll.ResolveHourlyRate(worker.HourlyRate, year);

        var confirmedAssignments = worker.Assignments
            .Where(a => a.IsPresent)
            .Where(a =>
            {
                var startLocal = a.Shift.StartTime.ToLocalTime();
                return startLocal.Month == month && startLocal.Year == year;
            })
            .ToList();

        decimal totalHours = confirmedAssignments.Sum(a =>
            a.ActualHoursWorked ?? (decimal)(a.Shift.EndTime - a.Shift.StartTime).TotalHours);

        totalHours = Math.Round(totalHours, 2, MidpointRounding.AwayFromZero);

        var status = worker.TaxStatus.HasValue && Enum.IsDefined(typeof(TaxStatus), worker.TaxStatus.Value)
            ? worker.TaxStatus.Value
            : TaxStatus.Standard;

        decimal gross = Math.Round(totalHours * hourlyRate, 2, MidpointRounding.AwayFromZero);
        decimal net = PolishPayroll.CalculateNet(gross, status);

        var summary = new WorkerPayrollDto(
            worker.Id,
            worker.FullName,
            confirmedAssignments.Count,
            totalHours,
            hourlyRate,
            status,
            gross,
            net
        );

        return new PayrollCalculationResultDto(true, "Wyliczenie wynagrodzenia zakończone pomyślnie.", summary);
    }

    public async Task<MonthlyPayrollReportDto> GetMonthlyPayrollReportAsync(int month, int year)
    {
        var workerIds = await _db.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Worker)
            .OrderBy(u => u.FullName)
            .Select(u => u.Id)
            .ToListAsync();

        var workers = new List<WorkerPayrollDto>();

        foreach (var workerId in workerIds)
        {
            var result = await CalculateWorkerPayrollAsync(workerId, month, year);
            if (result.Success && result.Payroll != null)
                workers.Add(result.Payroll);
        }

        return new MonthlyPayrollReportDto(month, year, PolishPayroll.GetMinimumHourlyRate(year), workers);
    }

    public async Task<List<SettlementShiftDto>> GetSettlementShiftsAsync(int month, int year)
    {
        var assignments = await _db.ShiftAssignments
            .AsNoTracking()
            .Include(a => a.Shift)
            .Include(a => a.Worker)
            .ToListAsync();

        return assignments
            .Where(a =>
            {
                var startLocal = a.Shift.StartTime.ToLocalTime();
                return startLocal.Month == month && startLocal.Year == year;
            })
            .OrderBy(a => a.Worker.FullName)
            .ThenBy(a => a.Shift.StartTime)
            .Select(a => new SettlementShiftDto(
                a.Id,
                a.ShiftId,
                a.WorkerId,
                a.Worker.FullName,
                a.Shift.StartTime,
                a.Shift.EndTime,
                a.Shift.Description ?? "Zmiana",
                a.IsPresent,
                a.ActualHoursWorked,
                a.ExportedToFakturownia
            ))
            .ToList();
    }

    public async Task<ExportPayrollResultDto> ExportPayrollToFakturowniaAsync(int month, int year)
    {
        if (month is < 1 or > 12 || year < 2000)
            return new ExportPayrollResultDto(false, "Podaj poprawny miesiąc i rok.", 0);

        if (!_fakturowniaService.IsConfigured)
            return new ExportPayrollResultDto(false, "Brak konfiguracji Fakturowni. Uzupełnij subdomenę i token API.", 0);

        var assignments = await _db.ShiftAssignments
            .Include(a => a.Shift)
            .Include(a => a.Worker)
            .Where(a => a.IsPresent)
            .ToListAsync();

        var monthAssignments = assignments
            .Where(a =>
            {
                var startLocal = a.Shift.StartTime.ToLocalTime();
                return startLocal.Month == month && startLocal.Year == year;
            })
            .ToList();

        if (monthAssignments.Count == 0)
            return new ExportPayrollResultDto(false, "Brak zatwierdzonych godzin do eksportu za ten okres.", 0);

        var pending = monthAssignments
            .Where(a => !a.ExportedToFakturownia)
            .ToList();

        if (pending.Count == 0)
            return new ExportPayrollResultDto(false, "Zatwierdzone rozliczenia za ten miesiąc zostały już wyeksportowane do Fakturowni.", 0);

        var documentsCreated = 0;
        var errors = new List<string>();
        var issueDate = DateTime.Today;

        foreach (var group in pending.GroupBy(a => a.Worker).OrderBy(g => g.Key.FullName))
        {
            var worker = group.Key;
            var workerAssignments = group.ToList();
            var payroll = CalculateExportPayroll(worker, workerAssignments, year);

            if (payroll.NetAmount <= 0)
            {
                errors.Add($"{worker.FullName}: brak kwoty netto do eksportu.");
                continue;
            }

            if (worker.FakturowniaClientId == null)
            {
                var clientResult = await _fakturowniaService.CreateClientAsync(worker);
                if (!clientResult.Success || clientResult.Id == null)
                {
                    errors.Add($"{worker.FullName}: {clientResult.Message}");
                    continue;
                }

                worker.FakturowniaClientId = clientResult.Id.Value;
                await _db.SaveChangesAsync();
            }

            var positionName =
                $"Wynagrodzenie {month:00}/{year}: {payroll.TotalHours:0.00} h × {payroll.HourlyRate:0.00} zł, " +
                $"brutto {payroll.GrossAmount:0.00} zł, netto {payroll.NetAmount:0.00} zł, status {payroll.TaxStatus}";

            var billResult = await _fakturowniaService.CreateBillAsync(
                worker.FakturowniaClientId.Value,
                worker.FullName,
                worker.Email,
                worker.PhoneNumber,
                positionName,
                payroll.NetAmount,
                issueDate);

            if (!billResult.Success)
            {
                errors.Add($"{worker.FullName}: {billResult.Message}");
                continue;
            }

            foreach (var assignment in workerAssignments)
                assignment.ExportedToFakturownia = true;

            await _db.SaveChangesAsync();
            documentsCreated++;
        }

        if (errors.Count > 0)
        {
            var prefix = documentsCreated > 0
                ? $"Wyeksportowano {documentsCreated} rachunków, ale część pozycji nie została wysłana. "
                : "Eksport do Fakturowni nie powiódł się. ";
            return new ExportPayrollResultDto(false, prefix + string.Join(" ", errors), documentsCreated);
        }

        return new ExportPayrollResultDto(
            true,
            $"Pomyślnie wyeksportowano {documentsCreated} rachunków do Fakturowni.",
            documentsCreated);
    }

    private static WorkerPayrollDto CalculateExportPayroll(User worker, List<ShiftAssignment> assignments, int year)
    {
        var hourlyRate = PolishPayroll.ResolveHourlyRate(worker.HourlyRate, year);
        decimal totalHours = assignments.Sum(a =>
            a.ActualHoursWorked ?? (decimal)(a.Shift.EndTime - a.Shift.StartTime).TotalHours);
        totalHours = Math.Round(totalHours, 2, MidpointRounding.AwayFromZero);

        var status = worker.TaxStatus.HasValue && Enum.IsDefined(typeof(TaxStatus), worker.TaxStatus.Value)
            ? worker.TaxStatus.Value
            : TaxStatus.Standard;

        decimal gross = Math.Round(totalHours * hourlyRate, 2, MidpointRounding.AwayFromZero);
        decimal net = PolishPayroll.CalculateNet(gross, status);

        return new WorkerPayrollDto(
            worker.Id,
            worker.FullName,
            assignments.Count,
            totalHours,
            hourlyRate,
            status,
            gross,
            net);
    }
    public async Task<ScanAttendanceResultDto> ScanEntryQrAsync(string token)
    {
        var tokenStatus = _entryTokenService.ValidateToken(token, out var userId);
        if (tokenStatus == EntryTokenValidationStatus.Expired)
        {
            return new ScanAttendanceResultDto(
                false,
                "Token QR wygasł. Wygeneruj nowy kod.",
                ScanAttendanceErrorKind.ExpiredToken,
                null,
                null,
                null,
                null);
        }

        if (tokenStatus != EntryTokenValidationStatus.Valid || userId <= 0)
        {
            return new ScanAttendanceResultDto(
                false,
                "Nieprawidłowy token QR.",
                ScanAttendanceErrorKind.InvalidToken,
                null,
                null,
                null,
                null);
        }

        var worker = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (worker == null)
        {
            return new ScanAttendanceResultDto(
                false,
                "Nie znaleziono użytkownika powiązanego z tokenem.",
                ScanAttendanceErrorKind.UserNotFound,
                userId,
                null,
                null,
                null);
        }

        var nowUtc = DateTime.UtcNow;

        var activeAssignment = await _db.ShiftAssignments
            .Include(sa => sa.Shift)
            .FirstOrDefaultAsync(sa =>
                sa.WorkerId == userId &&
                sa.Shift.StartTime <= nowUtc &&
                sa.Shift.EndTime >= nowUtc);

        if (activeAssignment == null)
        {
            return new ScanAttendanceResultDto(
                false,
                "Brak aktywnej zmiany, do której pracownik jest przypisany.",
                ScanAttendanceErrorKind.NoActiveShift,
                worker.Id,
                worker.FullName,
                null,
                null);
        }

        if (activeAssignment.ExportedToFakturownia)
        {
            return new ScanAttendanceResultDto(
                false,
                "Rozliczenie tej zmiany zostało już wyeksportowane do Fakturowni.",
                ScanAttendanceErrorKind.ExportedToFakturownia,
                worker.Id,
                worker.FullName,
                activeAssignment.ShiftId,
                activeAssignment.Shift.Description ?? "Zmiana");
        }

        if (activeAssignment.IsPresent)
        {
            return new ScanAttendanceResultDto(
                false,
                "Obecność na tej zmianie została już potwierdzona.",
                ScanAttendanceErrorKind.AlreadyPresent,
                worker.Id,
                worker.FullName,
                activeAssignment.ShiftId,
                activeAssignment.Shift.Description ?? "Zmiana");
        }

        activeAssignment.IsPresent = true;
        await _db.SaveChangesAsync();

        return new ScanAttendanceResultDto(
            true,
            "Obecność została zarejestrowana.",
            ScanAttendanceErrorKind.None,
            worker.Id,
            worker.FullName,
            activeAssignment.ShiftId,
            activeAssignment.Shift.Description ?? "Zmiana");
    }
}