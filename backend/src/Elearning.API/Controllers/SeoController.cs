using System.Text;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Serves dynamic SEO sitemap.xml directly from published courses, instructors, blog posts, and public pages.
/// </summary>
[AllowAnonymous]
[ApiController]
[Route("api/seo")]
public class SeoController : ControllerBase
{
    private readonly ISitemapService _sitemapService;

    public SeoController(ISitemapService sitemapService)
    {
        _sitemapService = sitemapService;
    }

    [HttpGet("sitemap.xml")]
    [Produces("application/xml")]
    public async Task<IActionResult> GetSitemap(CancellationToken cancellationToken)
    {
        var baseUrl = ResolveBaseUrl();
        var xml = await _sitemapService.GenerateSitemapXmlAsync(baseUrl, cancellationToken);
        return Content(xml, "application/xml", Encoding.UTF8);
    }

    private string ResolveBaseUrl()
    {
        var proto = Request.Headers["X-Forwarded-Proto"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(proto)) proto = Request.Scheme;
        var host = Request.Headers["X-Forwarded-Host"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(host)) host = Request.Host.Value;
        return $"{proto}://{host}".TrimEnd('/');
    }
}
