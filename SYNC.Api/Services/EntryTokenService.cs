using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using SYNC.Api.DTOs;
using SYNC.Api.Interfaces;

namespace SYNC.Api.Services;

public class EntryTokenService : IEntryTokenService
{
    private readonly byte[] _signingKey;

    public EntryTokenService(IConfiguration configuration)
    {
        var secret = configuration["Jwt:Key"]
            ?? throw new InvalidOperationException("Jwt:Key is not configured.");
        _signingKey = Encoding.UTF8.GetBytes(secret);
    }

    public EntryQrTokenDto GenerateEntryToken(int userId)
    {
        var issuedAtUtc = DateTime.UtcNow;
        var issuedAtUnix = new DateTimeOffset(issuedAtUtc).ToUnixTimeSeconds();
        var nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));

        var payload = new EntryTokenPayload(userId, nonce, issuedAtUnix);
        var payloadJson = JsonSerializer.SerializeToUtf8Bytes(payload);
        var payloadB64 = Base64UrlEncode(payloadJson);

        var signature = ComputeHmac(payloadB64);
        var token = $"{payloadB64}.{Base64UrlEncode(signature)}";

        return new EntryQrTokenDto(token, userId, issuedAtUtc);
    }

    public bool TryValidateAndExtractUserId(string token, out int userId)
    {
        return ValidateToken(token, out userId) == EntryTokenValidationStatus.Valid;
    }

    private byte[] ComputeHmac(string payloadB64)
    {
        using var hmac = new HMACSHA256(_signingKey);
        return hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }

    private sealed record EntryTokenPayload(int Uid, string Nonce, long Iat, long? Exp = null);
    
    public EntryTokenValidationStatus ValidateToken(string token, out int userId)
    {
        userId = 0;
        if (string.IsNullOrWhiteSpace(token))
            return EntryTokenValidationStatus.Invalid;

        var parts = token.Split('.');
        if (parts.Length != 2)
            return EntryTokenValidationStatus.Invalid;

        var expectedSig = ComputeHmac(parts[0]);
        byte[] actualSig;
        try
        {
            actualSig = Base64UrlDecode(parts[1]);
        }
        catch
        {
            return EntryTokenValidationStatus.Invalid;
        }

        if (!CryptographicOperations.FixedTimeEquals(expectedSig, actualSig))
            return EntryTokenValidationStatus.Invalid;

        try
        {
            var payloadBytes = Base64UrlDecode(parts[0]);
            var payload = JsonSerializer.Deserialize<EntryTokenPayload>(payloadBytes);
            if (payload is null || payload.Uid <= 0)
                return EntryTokenValidationStatus.Invalid;

            if (payload.Exp.HasValue && DateTimeOffset.UtcNow.ToUnixTimeSeconds() > payload.Exp.Value)
                return EntryTokenValidationStatus.Expired;

            userId = payload.Uid;
            return EntryTokenValidationStatus.Valid;
        }
        catch
        {
            return EntryTokenValidationStatus.Invalid;
        }
    }
}