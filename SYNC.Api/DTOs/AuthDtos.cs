namespace SYNC.Api.DTOs;

public record LoginDto(string Email, string Password);

public record RegisterDto(
    string FullName, 
    string Email, 
    string Password,
    int Role
);

public record AuthResponseDto(
    string Token, 
    string Email, 
    string Role,
    string FullName
);

public record ChangePasswordDto(string CurrentPassword, string NewPassword);

public record EntryQrTokenDto(
    string Token,
    int UserId,
    DateTime IssuedAtUtc
);

public record ScanQrTokenDto(string Token);

public enum ScanAttendanceErrorKind
{
    None,
    InvalidToken,
    ExpiredToken,
    UserNotFound,
    NoActiveShift,
    AlreadyPresent,
    ExportedToFakturownia
}

public record ScanAttendanceResultDto(
    bool Success,
    string Message,
    ScanAttendanceErrorKind ErrorKind,
    int? UserId,
    string? WorkerFullName,
    int? ShiftId,
    string? ShiftDescription
);