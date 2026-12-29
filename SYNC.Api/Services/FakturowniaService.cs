using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using SYNC.Api.Entities;
using SYNC.Api.Interfaces;

namespace SYNC.Api.Services;

public class FakturowniaService : IFakturowniaService
{
    private readonly HttpClient _httpClient;
    private readonly string _apiToken;
    private readonly string _subdomain;

    public FakturowniaService(IConfiguration config, HttpClient httpClient)
    {
        _httpClient = httpClient;
        _apiToken = (config["Fakturownia:ApiToken"] ?? string.Empty).Trim();
        _subdomain = (config["Fakturownia:Subdomain"] ?? string.Empty).Trim();

        if (!string.IsNullOrWhiteSpace(_subdomain))
            _httpClient.BaseAddress = new Uri($"https://{_subdomain}.fakturownia.pl/");

        _httpClient.Timeout = TimeSpan.FromSeconds(30);
        _httpClient.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        if (!string.IsNullOrWhiteSpace(_apiToken))
            _httpClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _apiToken);
    }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(_apiToken) && !string.IsNullOrWhiteSpace(_subdomain);

    public async Task<FakturowniaCallResult> CreateClientAsync(User user)
    {
        if (!IsConfigured)
            return new FakturowniaCallResult(false, "Brak konfiguracji Fakturowni. Uzupełnij subdomenę i token API.");

        var payload = new
        {
            client = new
            {
                name = user.FullName,
                email = user.Email,
                phone = user.PhoneNumber
            }
        };

        return await PostAsync("clients.json", payload, "Nie udało się utworzyć klienta w Fakturowni.");
    }

    public async Task<FakturowniaCallResult> CreateBillAsync(
        int clientId,
        string buyerName,
        string? buyerEmail,
        string? buyerPhone,
        string positionName,
        decimal netAmount,
        DateTime issueDate)
    {
        if (!IsConfigured)
            return new FakturowniaCallResult(false, "Brak konfiguracji Fakturowni. Uzupełnij subdomenę i token API.");

        var date = issueDate.ToString("yyyy-MM-dd");
        var payload = new
        {
            invoice = new
            {
                kind = "bill",
                client_id = clientId,
                buyer_name = buyerName,
                buyer_email = buyerEmail,
                buyer_phone = buyerPhone,
                sell_date = date,
                issue_date = date,
                positions = new[]
                {
                    new
                    {
                        name = positionName,
                        quantity = 1,
                        total_price_gross = netAmount,
                        tax = "zw"
                    }
                }
            }
        };

        return await PostAsync("invoices.json", payload, "Nie udało się utworzyć rachunku w Fakturowni.");
    }

    private async Task<FakturowniaCallResult> PostAsync(string path, object payload, string fallback)
    {
        try
        {
            var json = JsonSerializer.Serialize(payload);
            using var content = new StringContent(json, Encoding.UTF8, "application/json");
            using var response = await _httpClient.PostAsync(path, content);
            var body = await response.Content.ReadAsStringAsync();

            if (!response.IsSuccessStatusCode)
            {
                var status = (int)response.StatusCode;
                if (status is 401 or 403)
                    return new FakturowniaCallResult(false, "Nieprawidłowy lub unieważniony token API Fakturowni.");

                var remote = ExtractError(body);
                if (LooksLikeAuthFailure(remote) || LooksLikeAuthFailure(body))
                    return new FakturowniaCallResult(false, "Nieprawidłowy lub unieważniony token API Fakturowni.");

                var message = string.IsNullOrWhiteSpace(remote)
                    ? $"{fallback} Kod HTTP {status}."
                    : $"{fallback} {remote}";
                return new FakturowniaCallResult(false, message);
            }

            var id = ExtractId(body);
            if (id == null)
                return new FakturowniaCallResult(false, $"{fallback} Brak identyfikatora w odpowiedzi.");

            return new FakturowniaCallResult(true, "OK", id);
        }
        catch (TaskCanceledException)
        {
            return new FakturowniaCallResult(false, "Przekroczono czas oczekiwania na odpowiedź Fakturowni.");
        }
        catch (HttpRequestException ex)
        {
            return new FakturowniaCallResult(false, $"Nie udało się połączyć z Fakturownią. {ex.Message}");
        }
    }

    private static int? ExtractId(string body)
    {
        if (string.IsNullOrWhiteSpace(body))
            return null;

        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("id", out var id) && id.TryGetInt32(out var value))
                return value;
        }
        catch (JsonException)
        {
            return null;
        }

        return null;
    }

    private static string ExtractError(string body)
    {
        if (string.IsNullOrWhiteSpace(body))
            return string.Empty;

        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            if (root.ValueKind == JsonValueKind.String)
                return root.GetString() ?? string.Empty;

            if (root.TryGetProperty("message", out var message) && message.ValueKind == JsonValueKind.String)
                return message.GetString() ?? string.Empty;

            if (root.TryGetProperty("error", out var error))
            {
                if (error.ValueKind == JsonValueKind.String)
                    return error.GetString() ?? string.Empty;
                return error.ToString();
            }

            if (root.TryGetProperty("errors", out var errors))
                return errors.ToString();
        }
        catch (JsonException)
        {
            if (LooksLikeHtml(body))
                return string.Empty;
            return body.Length > 400 ? body[..400] : body;
        }

        if (LooksLikeHtml(body))
            return string.Empty;

        return body.Length > 400 ? body[..400] : body;
    }

    private static bool LooksLikeHtml(string body) =>
        body.Contains("<html", StringComparison.OrdinalIgnoreCase)
        || body.Contains("<!DOCTYPE", StringComparison.OrdinalIgnoreCase);

    private static bool LooksLikeAuthFailure(string text) =>
        text.Contains("token", StringComparison.OrdinalIgnoreCase)
        && (text.Contains("unieważnion", StringComparison.OrdinalIgnoreCase)
            || text.Contains("nieprawidłow", StringComparison.OrdinalIgnoreCase)
            || text.Contains("unauthorized", StringComparison.OrdinalIgnoreCase)
            || text.Contains("zalogowany", StringComparison.OrdinalIgnoreCase));
}
