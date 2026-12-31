using SYNC.Api.DTOs;

namespace SYNC.Api.Interfaces;

public enum EntryTokenValidationStatus
{
    Valid,
    Invalid,
    Expired
}

public interface IEntryTokenService
{
    EntryQrTokenDto GenerateEntryToken(int userId);
    bool TryValidateAndExtractUserId(string token, out int userId);
    EntryTokenValidationStatus ValidateToken(string token, out int userId);
}