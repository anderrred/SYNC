using SYNC.Api.DTOs;

namespace SYNC.Api.Interfaces;

public interface IEntryTokenService
{
    EntryQrTokenDto GenerateEntryToken(int userId);
    bool TryValidateAndExtractUserId(string token, out int userId);
}