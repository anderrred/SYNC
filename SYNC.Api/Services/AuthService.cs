using Microsoft.EntityFrameworkCore;
using SYNC.Api.Data;
using SYNC.Api.DTOs;
using SYNC.Api.Entities;
using SYNC.Api.Interfaces;

namespace SYNC.Api.Services;

public class AuthService : IAuthService
{
    private readonly AppDbContext _db;
    private readonly ITokenService _tokenService;

    public AuthService(AppDbContext db, ITokenService tokenService)
    {
        _db = db;
        _tokenService = tokenService;
    }

    public async Task<AuthResult> RegisterAsync(RegisterDto dto)
    {
        if (await _db.Users.AnyAsync(u => u.Email == dto.Email))
        {
            return new AuthResult(false, "Użytkownik z tym adresem email już istnieje.");
        }

        if (!Enum.IsDefined(typeof(UserRole), dto.Role))
        {
            return new AuthResult(false, "Nieprawidłowa rola użytkownika.");
        }

        if (string.IsNullOrWhiteSpace(dto.Password) || dto.Password.Length < 8 || dto.Password.Length > 72)
        {
            return new AuthResult(false, "Hasło musi mieć od 8 do 72 znaków.");
        }

        var user = new User
        {
            FullName = dto.FullName,
            Email = dto.Email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            Role = (UserRole)dto.Role
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        return new AuthResult(true, "Rejestracja zakończona sukcesem.");
    }

    public async Task<AuthResponseDto?> LoginAsync(LoginDto dto)
    {
        var email = (dto.Email ?? "").Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u =>
            u.Email != null && u.Email.ToLower() == email);

        if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
        {
            return null;
        }

        var token = _tokenService.GenerateToken(user);

        return new AuthResponseDto(
            token,
            user.Email ?? string.Empty,
            user.Role.ToString(),
            user.FullName
        );
    }
    
    public async Task<AuthResult> ChangePasswordAsync(int userId, ChangePasswordDto dto)
    {
        var user = await _db.Users.FindAsync(userId);
        if (user == null) return new AuthResult(false, "Użytkownik nie został znaleziony.");

        if (!BCrypt.Net.BCrypt.Verify(dto.CurrentPassword, user.PasswordHash))
        {
            return new AuthResult(false, "Obecne hasło jest nieprawidłowe.");
        }

        if (string.IsNullOrWhiteSpace(dto.NewPassword) || dto.NewPassword.Length < 8)
        {
            return new AuthResult(false, "Nowe hasło musi mieć co najmniej 8 znaków.");
        }

        if (dto.NewPassword.Length > 72)
        {
            return new AuthResult(false, "Nowe hasło może mieć najwyżej 72 znaki.");
        }

        if (dto.NewPassword == dto.CurrentPassword)
        {
            return new AuthResult(false, "Nowe hasło musi różnić się od obecnego.");
        }

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
        await _db.SaveChangesAsync();

        return new AuthResult(true, "Hasło zostało pomyślnie zmienione.");
    }
}