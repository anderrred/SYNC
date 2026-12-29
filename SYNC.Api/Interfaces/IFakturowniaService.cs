using SYNC.Api.Entities;

namespace SYNC.Api.Interfaces;

public record FakturowniaCallResult(bool Success, string Message, int? Id = null);

public interface IFakturowniaService
{
    bool IsConfigured { get; }
    Task<FakturowniaCallResult> CreateClientAsync(User user);
    Task<FakturowniaCallResult> CreateBillAsync(
        int clientId,
        string buyerName,
        string? buyerEmail,
        string? buyerPhone,
        string positionName,
        decimal netAmount,
        DateTime issueDate);
}
