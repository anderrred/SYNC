using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SYNC.Api.Interfaces;

namespace SYNC.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class UsersController : ControllerBase
{
    private readonly IEntryTokenService _entryTokenService;

    public UsersController(IEntryTokenService entryTokenService)
    {
        _entryTokenService = entryTokenService;
    }

    [HttpGet("me/qr-token")]
    public IActionResult GetMyQrToken()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var userId))
            return Unauthorized("Nie udało się zidentyfikować użytkownika.");

        var result = _entryTokenService.GenerateEntryToken(userId);
        return Ok(result);
    }
}