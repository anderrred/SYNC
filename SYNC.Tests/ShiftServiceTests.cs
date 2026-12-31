using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using SYNC.Api.Data;
using SYNC.Api.DTOs;
using SYNC.Api.Entities;
using SYNC.Api.Interfaces;
using SYNC.Api.Services;
using Xunit;

namespace SYNC.Tests;

public class ShiftServiceTests
{
    private const string TestJwtKey = "super-secret-test-key-at-least-32-bytes-long!";

    private static AppDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new AppDbContext(options);
    }

    private static EntryTokenService CreateTokenService()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = TestJwtKey
            })
            .Build();

        return new EntryTokenService(config);
    }

    private static string CreateExpiredToken(int userId)
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var payload = new
        {
            Uid = userId,
            Nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)),
            Iat = now - 600,
            Exp = now - 60
        };

        var payloadJson = JsonSerializer.SerializeToUtf8Bytes(payload);
        var payloadB64 = Base64UrlEncode(payloadJson);

        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(TestJwtKey));
        var signature = hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));

        return $"{payloadB64}.{Base64UrlEncode(signature)}";
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private sealed class FakeFakturowniaService : IFakturowniaService
    {
        public bool IsConfigured { get; init; } = true;
        public List<(int ClientId, string BuyerName, decimal NetAmount, string PositionName)> CreatedBills { get; } = new();
        private int _nextClientId = 100;

        public Task<FakturowniaCallResult> CreateClientAsync(User user) =>
            Task.FromResult(new FakturowniaCallResult(true, "OK", _nextClientId++));

        public Task<FakturowniaCallResult> CreateBillAsync(
            int clientId,
            string buyerName,
            string? buyerEmail,
            string? buyerPhone,
            string positionName,
            decimal netAmount,
            DateTime issueDate)
        {
            CreatedBills.Add((clientId, buyerName, netAmount, positionName));
            return Task.FromResult(new FakturowniaCallResult(true, "OK", 1000 + CreatedBills.Count));
        }
    }

    [Fact]
    public async Task ScanEntryQrAsync_ValidTokenAndActiveShift_MarksWorkerPresent()
    {
        await using var db = CreateInMemoryDb();
        var tokenService = CreateTokenService();
        var fakturownia = new FakeFakturowniaService();
        var service = new ShiftService(db, fakturownia, tokenService);

        var worker = new User { Id = 1, FullName = "Jan Kowalski", Role = UserRole.Worker };
        var coordinator = new User { Id = 2, FullName = "Anna Nowak", Role = UserRole.Admin };
        var now = DateTime.UtcNow;
        var shift = new Shift
        {
            Id = 10,
            StartTime = now.AddHours(-1),
            EndTime = now.AddHours(7),
            RequiredWorkers = 5,
            Description = "Produkcja",
            CoordinatorId = coordinator.Id
        };
        var assignment = new ShiftAssignment
        {
            ShiftId = shift.Id,
            WorkerId = worker.Id,
            IsPresent = false
        };

        db.Users.AddRange(worker, coordinator);
        db.Shifts.Add(shift);
        db.ShiftAssignments.Add(assignment);
        await db.SaveChangesAsync();

        var qr = tokenService.GenerateEntryToken(worker.Id);

        var result = await service.ScanEntryQrAsync(qr.Token);

        Assert.True(result.Success);
        Assert.Equal(ScanAttendanceErrorKind.None, result.ErrorKind);
        Assert.Equal(worker.Id, result.UserId);
        Assert.Equal(shift.Id, result.ShiftId);

        var updated = await db.ShiftAssignments.SingleAsync(sa => sa.ShiftId == shift.Id && sa.WorkerId == worker.Id);
        Assert.True(updated.IsPresent);
    }

    [Fact]
    public async Task ScanEntryQrAsync_InvalidToken_ReturnsInvalidAndDoesNotMarkPresent()
    {
        await using var db = CreateInMemoryDb();
        var tokenService = CreateTokenService();
        var fakturownia = new FakeFakturowniaService();
        var service = new ShiftService(db, fakturownia, tokenService);

        var worker = new User { Id = 1, FullName = "Jan Kowalski", Role = UserRole.Worker };
        var now = DateTime.UtcNow;
        var shift = new Shift
        {
            Id = 10,
            StartTime = now.AddHours(-1),
            EndTime = now.AddHours(7),
            RequiredWorkers = 5,
            Description = "Produkcja",
            CoordinatorId = 2
        };
        var assignment = new ShiftAssignment
        {
            ShiftId = shift.Id,
            WorkerId = worker.Id,
            IsPresent = false
        };

        db.Users.Add(worker);
        db.Shifts.Add(shift);
        db.ShiftAssignments.Add(assignment);
        await db.SaveChangesAsync();

        var result = await service.ScanEntryQrAsync("not-a-valid.token");

        Assert.False(result.Success);
        Assert.Equal(ScanAttendanceErrorKind.InvalidToken, result.ErrorKind);

        var updated = await db.ShiftAssignments.SingleAsync();
        Assert.False(updated.IsPresent);
    }

    [Fact]
    public async Task ScanEntryQrAsync_ExpiredToken_ReturnsExpiredAndDoesNotMarkPresent()
    {
        await using var db = CreateInMemoryDb();
        var tokenService = CreateTokenService();
        var fakturownia = new FakeFakturowniaService();
        var service = new ShiftService(db, fakturownia, tokenService);

        var worker = new User { Id = 1, FullName = "Jan Kowalski", Role = UserRole.Worker };
        var now = DateTime.UtcNow;
        var shift = new Shift
        {
            Id = 10,
            StartTime = now.AddHours(-1),
            EndTime = now.AddHours(7),
            RequiredWorkers = 5,
            Description = "Produkcja",
            CoordinatorId = 2
        };
        var assignment = new ShiftAssignment
        {
            ShiftId = shift.Id,
            WorkerId = worker.Id,
            IsPresent = false
        };

        db.Users.Add(worker);
        db.Shifts.Add(shift);
        db.ShiftAssignments.Add(assignment);
        await db.SaveChangesAsync();

        var expiredToken = CreateExpiredToken(worker.Id);

        var result = await service.ScanEntryQrAsync(expiredToken);

        Assert.False(result.Success);
        Assert.Equal(ScanAttendanceErrorKind.ExpiredToken, result.ErrorKind);

        var updated = await db.ShiftAssignments.SingleAsync();
        Assert.False(updated.IsPresent);
    }

    [Fact]
    public async Task ScanEntryQrAsync_AlreadyPresent_ReturnsConflict()
    {
        await using var db = CreateInMemoryDb();
        var tokenService = CreateTokenService();
        var fakturownia = new FakeFakturowniaService();
        var service = new ShiftService(db, fakturownia, tokenService);

        var worker = new User { Id = 1, FullName = "Jan Kowalski", Role = UserRole.Worker };
        var now = DateTime.UtcNow;
        var shift = new Shift
        {
            Id = 10,
            StartTime = now.AddHours(-1),
            EndTime = now.AddHours(7),
            RequiredWorkers = 5,
            Description = "Produkcja",
            CoordinatorId = 2
        };
        db.Users.Add(worker);
        db.Shifts.Add(shift);
        db.ShiftAssignments.Add(new ShiftAssignment
        {
            ShiftId = shift.Id,
            WorkerId = worker.Id,
            IsPresent = true
        });
        await db.SaveChangesAsync();

        var qr = tokenService.GenerateEntryToken(worker.Id);

        var result = await service.ScanEntryQrAsync(qr.Token);

        Assert.False(result.Success);
        Assert.Equal(ScanAttendanceErrorKind.AlreadyPresent, result.ErrorKind);
    }

    [Fact]
    public async Task ExportPayrollToFakturowniaAsync_SameGrossDifferentTaxStatus_ExportsDifferentNetAmounts()
    {
        await using var db = CreateInMemoryDb();
        var tokenService = CreateTokenService();
        var fakturownia = new FakeFakturowniaService();
        var service = new ShiftService(db, fakturownia, tokenService);

        var year = 2026;
        var month = 6;
        var rate = 40.00m;
        var hours = 10.00m;
        var gross = hours * rate; // 400.00

        var student = new User
        {
            Id = 1,
            FullName = "Anna Student",
            Email = "student@test.pl",
            PhoneNumber = "111222333",
            Role = UserRole.Worker,
            HourlyRate = rate,
            TaxStatus = TaxStatus.Student
        };
        var pensioner = new User
        {
            Id = 2,
            FullName = "Marek Pensioner",
            Email = "pensioner@test.pl",
            PhoneNumber = "222333444",
            Role = UserRole.Worker,
            HourlyRate = rate,
            TaxStatus = TaxStatus.Pensioner
        };
        var standard = new User
        {
            Id = 3,
            FullName = "Piotr Standard",
            Email = "standard@test.pl",
            PhoneNumber = "333444555",
            Role = UserRole.Worker,
            HourlyRate = rate,
            TaxStatus = TaxStatus.Standard
        };

        var shift = new Shift
        {
            Id = 100,
            StartTime = new DateTime(year, month, 10, 8, 0, 0, DateTimeKind.Utc),
            EndTime = new DateTime(year, month, 10, 18, 0, 0, DateTimeKind.Utc),
            RequiredWorkers = 5,
            Description = "Zmiana testowa",
            CoordinatorId = 99
        };

        db.Users.AddRange(student, pensioner, standard);
        db.Shifts.Add(shift);
        db.ShiftAssignments.AddRange(
            new ShiftAssignment { ShiftId = shift.Id, WorkerId = student.Id, IsPresent = true, ActualHoursWorked = hours },
            new ShiftAssignment { ShiftId = shift.Id, WorkerId = pensioner.Id, IsPresent = true, ActualHoursWorked = hours },
            new ShiftAssignment { ShiftId = shift.Id, WorkerId = standard.Id, IsPresent = true, ActualHoursWorked = hours }
        );
        await db.SaveChangesAsync();

        var exportResult = await service.ExportPayrollToFakturowniaAsync(month, year);

        Assert.True(exportResult.Success);
        Assert.Equal(3, exportResult.DocumentsCreated);
        Assert.Equal(3, fakturownia.CreatedBills.Count);

        var studentBill = Assert.Single(fakturownia.CreatedBills, b => b.BuyerName == student.FullName);
        var pensionerBill = Assert.Single(fakturownia.CreatedBills, b => b.BuyerName == pensioner.FullName);
        var standardBill = Assert.Single(fakturownia.CreatedBills, b => b.BuyerName == standard.FullName);

        Assert.Equal(PolishPayroll.CalculateNet(gross, TaxStatus.Student), studentBill.NetAmount);
        Assert.Equal(PolishPayroll.CalculateNet(gross, TaxStatus.Pensioner), pensionerBill.NetAmount);
        Assert.Equal(PolishPayroll.CalculateNet(gross, TaxStatus.Standard), standardBill.NetAmount);

        Assert.True(studentBill.NetAmount > pensionerBill.NetAmount);
        Assert.True(pensionerBill.NetAmount > standardBill.NetAmount);
    }
}