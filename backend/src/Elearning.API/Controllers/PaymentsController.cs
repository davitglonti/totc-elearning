using System.Security.Cryptography;
using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints for checkout session initialization, payment methods, orders, and payment gateway webhooks.
/// </summary>
public class PaymentsController : BaseApiController
{
    private readonly IPaymentService _paymentService;
    private readonly IPaymentMethodService _paymentMethodService;
    private readonly IConfiguration _configuration;
    private readonly IRefundService _refundService;

    public PaymentsController(
        IPaymentService paymentService,
        IPaymentMethodService paymentMethodService,
        IConfiguration configuration,
        IRefundService refundService)
    {
        _paymentService = paymentService;
        _paymentMethodService = paymentMethodService;
        _configuration = configuration;
        _refundService = refundService;
    }

    /// <summary>
    /// Retrieve the authenticated user's saved payment methods (masked brand/last4 metadata only).
    /// </summary>
    [Authorize]
    [HttpGet("methods")]
    [ProducesResponseType(typeof(List<PaymentMethodDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPaymentMethods()
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        var methods = await _paymentMethodService.GetUserPaymentMethodsAsync(CurrentUserId.Value);
        return Ok(methods);
    }

    /// <summary>
    /// Add a new masked payment card to the user's account.
    /// </summary>
    [Authorize]
    [HttpPost("methods")]
    [ProducesResponseType(typeof(PaymentMethodDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> AddPaymentMethod([FromBody] AddPaymentMethodDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        try
        {
            var created = await _paymentMethodService.AddPaymentMethodAsync(CurrentUserId.Value, dto);
            return Ok(created);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Set one of the user's saved payment methods as default.
    /// </summary>
    [Authorize]
    [HttpPut("methods/{paymentMethodId:guid}/default")]
    [ProducesResponseType(typeof(List<PaymentMethodDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetDefaultPaymentMethod(Guid paymentMethodId)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        try
        {
            var updated = await _paymentMethodService.SetDefaultPaymentMethodAsync(CurrentUserId.Value, paymentMethodId);
            return Ok(updated);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Remove a saved payment method from the user's account.
    /// </summary>
    [Authorize]
    [HttpDelete("methods/{paymentMethodId:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeletePaymentMethod(Guid paymentMethodId)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        try
        {
            await _paymentMethodService.DeletePaymentMethodAsync(CurrentUserId.Value, paymentMethodId);
            return Ok(new { success = true });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Initialize a checkout session for purchasing a course.
    /// </summary>
    [Authorize]
    [EnableRateLimiting("payment-policy")]
    [HttpPost("checkout")]
    [ProducesResponseType(typeof(CheckoutResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CreateCheckout([FromBody] CheckoutRequestDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            var clientIp = HttpContext?.Connection.RemoteIpAddress?.ToString();
            var session = await _paymentService.CreateCheckoutSessionAsync(CurrentUserId.Value, dto, clientIp);
            return Ok(session);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve the authenticated student's paid and refunded orders with real-time 14-day refund eligibility.
    /// </summary>
    [Authorize]
    [HttpGet("my-orders")]
    [ProducesResponseType(typeof(List<StudentOrderRefundDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMyOrders()
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        var orders = await _refundService.GetStudentOrdersAsync(CurrentUserId.Value);
        return Ok(orders);
    }

    /// <summary>
    /// Submit a student refund request for an eligible paid order within the 14-day / &lt;20% consumption window.
    /// </summary>
    [Authorize]
    [EnableRateLimiting("payment-policy")]
    [HttpPost("orders/{orderId:guid}/refund-request")]
    [ProducesResponseType(typeof(StudentOrderRefundDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RequestRefund(Guid orderId, [FromBody] RequestRefundDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            var updated = await _refundService.RequestRefundAsync(
                CurrentUserId.Value,
                orderId,
                dto?.Reason ?? string.Empty);
            return Ok(updated);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Webhook callback invoked by payment processor (Stripe/PayPal/BOG/TBC) to confirm payment and grant course enrollment.
    /// Secured via cryptographic webhook secret / signature verification header.
    /// </summary>
    [EnableRateLimiting("payment-policy")]
    [HttpPost("webhook")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> PaymentWebhook([FromBody] PaymentWebhookDto dto)
    {
        // 1. Enforce Webhook Signature / Secret Verification Header
        var configuredSecret = _configuration["Payment:WebhookSecret"] 
            ?? _configuration["Stripe:WebhookSecret"];

        if (string.IsNullOrWhiteSpace(configuredSecret))
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                error = "ConfigurationError",
                message = "Payment gateway webhook secret is not configured on the server."
            });
        }

        var signatureHeader = Request.Headers["Stripe-Signature"].FirstOrDefault()
            ?? Request.Headers["X-Webhook-Signature"].FirstOrDefault()
            ?? Request.Headers["X-Signature"].FirstOrDefault();

        if (string.IsNullOrWhiteSpace(signatureHeader))
        {
            return StatusCode(StatusCodes.Status401Unauthorized, new 
            { 
                error = "Unauthorized", 
                message = "Missing required payment gateway webhook signature header ('Stripe-Signature' or 'X-Webhook-Signature'). Request quarantined." 
            });
        }

        // 2. Validate secret / signature against configured secret
        var isValid = VerifyWebhookSignature(signatureHeader, configuredSecret, dto);
        if (!isValid)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new 
            { 
                error = "Forbidden", 
                message = "Invalid payment gateway webhook signature. Request quarantined." 
            });
        }

        var success = await _paymentService.HandlePaymentWebhookAsync(dto);
        if (!success)
            return BadRequest(new { message = "Payment webhook processing failed or invalid transaction." });

        return Ok(new { success = true, message = "Payment successfully confirmed and course enrollment granted." });
    }

    private static bool VerifyWebhookSignature(string signatureHeader, string configuredSecret, PaymentWebhookDto dto)
    {
        if (string.IsNullOrWhiteSpace(signatureHeader) || string.IsNullOrWhiteSpace(configuredSecret))
            return false;

        var headerTrimmed = signatureHeader.Trim();
        var secretTrimmed = configuredSecret.Trim();
        var secretBytes = Encoding.UTF8.GetBytes(secretTrimmed);

        // 1. Direct secret token comparison (constant-time evaluation)
        if (headerTrimmed.Length == secretTrimmed.Length && 
            CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(headerTrimmed), 
                secretBytes))
        {
            return true;
        }

        // 2. Bearer token format
        if (headerTrimmed.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            var bearerToken = headerTrimmed["Bearer ".Length..].Trim();
            if (bearerToken.Length == secretTrimmed.Length &&
                CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(bearerToken),
                    secretBytes))
            {
                return true;
            }
        }

        // 3. Cryptographic HMAC-SHA256 evaluation
        // Supported signature header formats:
        // - Stripe: t=1612345678,v1=hex_hmac
        // - Standard: sha256=hex_hmac or v1=hex_hmac
        string? timestampStr = null;
        string? signatureHex = null;

        if (headerTrimmed.Contains('='))
        {
            var parts = headerTrimmed.Split(',');
            foreach (var part in parts)
            {
                var kv = part.Trim().Split('=', 2);
                if (kv.Length == 2)
                {
                    var k = kv[0].ToLowerInvariant();
                    var v = kv[1].Trim();
                    if (k is "t" or "timestamp") timestampStr = v;
                    else if (k is "v1" or "sha256" or "signature") signatureHex = v;
                }
            }
        }
        else
        {
            signatureHex = headerTrimmed;
        }

        if (string.IsNullOrWhiteSpace(signatureHex))
            return false;

        // Prevent replay attacks if timestamp header is provided (5-minute tolerance)
        if (!string.IsNullOrWhiteSpace(timestampStr) && long.TryParse(timestampStr, out var timestamp))
        {
            var currentEpoch = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            if (Math.Abs(currentEpoch - timestamp) > 300)
            {
                return false; // Expired / Replay attack
            }
        }

        // Compute HMAC over canonical payloads:
        var candidatePayloads = new List<string>();
        if (!string.IsNullOrWhiteSpace(timestampStr))
        {
            candidatePayloads.Add($"{timestampStr}.{dto.TransactionId}");
            candidatePayloads.Add($"{timestampStr}.{dto.TransactionId}:{dto.Status}");
            candidatePayloads.Add($"{timestampStr}.{dto.TransactionId}:{dto.Status}:{dto.EventType}");
        }
        candidatePayloads.Add(dto.TransactionId);
        candidatePayloads.Add($"{dto.TransactionId}:{dto.Status}");
        candidatePayloads.Add($"{dto.TransactionId}:{dto.Status}:{dto.EventType}");

        using var hmac = new HMACSHA256(secretBytes);
        foreach (var payload in candidatePayloads)
        {
            var computedHashHex = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(payload))).ToLowerInvariant();
            var sigToCompare = signatureHex.ToLowerInvariant();

            if (computedHashHex.Length == sigToCompare.Length &&
                CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(computedHashHex),
                    Encoding.UTF8.GetBytes(sigToCompare)))
            {
                return true;
            }
        }

        // Direct comparison fallback if header passed secret itself in v1=
        if (signatureHex.Length == secretTrimmed.Length &&
            CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(signatureHex),
                secretBytes))
        {
            return true;
        }

        return false;
    }
}
