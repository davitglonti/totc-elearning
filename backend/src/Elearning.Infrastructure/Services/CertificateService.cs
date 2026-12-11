using System.Security.Cryptography;
using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements certificate issuance, retrieval, and public verification for accredited course completion.
/// </summary>
public class CertificateService : ICertificateService
{
    private readonly ElearningDbContext _context;
    private readonly ICourseAccessService _courseAccessService;
    private readonly INotificationService _notificationService;

    public CertificateService(
        ElearningDbContext context,
        ICourseAccessService? courseAccessService = null,
        INotificationService? notificationService = null)
    {
        _context = context;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<List<CertificateDto>> GetUserCertificatesAsync(Guid userId)
    {
        var certificates = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .Where(c => c.UserId == userId)
            .OrderByDescending(c => c.IssuedAt)
            .ToListAsync();

        return certificates.Select(MapToDto).ToList();
    }

    public async Task<CertificateDto?> GetCertificateByIdAsync(Guid certificateId, Guid userId)
    {
        var certificate = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.Id == certificateId && c.UserId == userId);

        return certificate != null ? MapToDto(certificate) : null;
    }

    public async Task<CertificateDto?> GetCertificateByCourseIdAsync(Guid userId, Guid courseId)
    {
        var certificate = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.UserId == userId && c.CourseId == courseId);

        return certificate != null ? MapToDto(certificate) : null;
    }

    public async Task<CertificateDto?> GetCertificateByNumberAsync(string certificateNumber)
    {
        if (string.IsNullOrWhiteSpace(certificateNumber)) return null;
        var clean = certificateNumber.Trim().ToLowerInvariant();

        var certificate = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.CertificateNumber.ToLower() == clean || c.VerificationHash.ToLower() == clean);

        return certificate != null ? MapToDto(certificate) : null;
    }

    public async Task<CertificateVerificationDto> VerifyCertificateAsync(string verificationHash)
    {
        if (string.IsNullOrWhiteSpace(verificationHash))
        {
            return new CertificateVerificationDto
            {
                IsValid = false,
                Message = "Verification hash is required."
            };
        }

        var cleanHash = verificationHash.Trim().ToLowerInvariant();

        var certificate = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.VerificationHash.ToLower() == cleanHash || c.CertificateNumber.ToLower() == cleanHash);

        if (certificate == null)
        {
            return new CertificateVerificationDto
            {
                IsValid = false,
                VerificationHash = verificationHash,
                Message = "Certificate not found. The verification hash is invalid or revoked."
            };
        }

        if (!certificate.IsPublic)
        {
            return new CertificateVerificationDto
            {
                IsValid = false,
                VerificationHash = verificationHash,
                Message = "ეს სერტიფიკატი პირადია და საჯარო ვერიფიკაცია გამორთულია მფლობელის მიერ."
            };
        }

        return new CertificateVerificationDto
        {
            IsValid = true,
            CertificateNumber = certificate.CertificateNumber,
            StudentName = certificate.User?.FullName ?? "Verified Student",
            CourseTitle = certificate.Course?.Title ?? "Verified Course",
            InstructorName = certificate.Course?.Instructor?.FullName ?? "UnarAi Faculty",
            IssuedAt = certificate.IssuedAt,
            VerificationHash = certificate.VerificationHash,
            Message = "Certificate authenticity verified successfully by UnarAi Education Authority."
        };
    }

    public async Task<CertificateDto> IssueCertificateAsync(Guid userId, Guid courseId)
    {
        // 1. Check if certificate already issued
        var existing = await _context.Certificates
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.UserId == userId && c.CourseId == courseId);

        if (existing != null)
        {
            return MapToDto(existing);
        }

        // 2. Validate course and user existence
        var user = await _context.Users.FindAsync(userId);
        if (user == null) throw new KeyNotFoundException("User not found.");

        var course = await _context.Courses
            .Include(c => c.Instructor)
            .Include(c => c.Sections).ThenInclude(s => s.Lessons)
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null) throw new KeyNotFoundException("Course not found.");

        var hasAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        if (!hasAccess)
        {
            throw new UnauthorizedAccessException("Active course enrollment is required to issue a certificate.");
        }

        var enrollment = await _context.Enrollments.FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);

        // 3. Gather course curriculum and verify it is non-empty
        var allLessonIds = course.Sections.SelectMany(s => s.Lessons).Select(l => l.Id).ToList();
        var sectionIds = course.Sections.Select(s => s.Id).ToList();
        var allCourseQuizzes = await _context.Quizzes
            .Where(q => (q.LessonId != null && allLessonIds.Contains(q.LessonId.Value)) ||
                        (q.SectionId != null && sectionIds.Contains(q.SectionId.Value)))
            .ToListAsync();

        if (allLessonIds.Count == 0 && allCourseQuizzes.Count == 0)
        {
            throw new InvalidOperationException("Cannot issue certificate: course has no lessons or assessments to complete.");
        }

        // 3b. Verify course completion
        if (allLessonIds.Count > 0)
        {
            var completedCount = await _context.LessonProgresses
                .CountAsync(lp => lp.UserId == userId && lp.IsCompleted && allLessonIds.Contains(lp.LessonId));

            if (completedCount < allLessonIds.Count)
            {
                throw new InvalidOperationException($"Cannot issue certificate: only {completedCount} of {allLessonIds.Count} lessons completed.");
            }
        }

        // 3c. Verify all course assessments / quizzes / final exams are passed
        if (allCourseQuizzes.Count > 0)
        {
            var quizIds = allCourseQuizzes.Select(q => q.Id).ToList();
            var passedQuizIds = await _context.QuizAttempts
                .Where(qa => qa.UserId == userId && qa.Passed && quizIds.Contains(qa.QuizId))
                .Select(qa => qa.QuizId)
                .Distinct()
                .ToListAsync();

            var unpassedQuiz = allCourseQuizzes.FirstOrDefault(q => !passedQuizIds.Contains(q.Id));
            if (unpassedQuiz != null)
            {
                throw new InvalidOperationException($"Cannot issue certificate: Course requires passing all assessments. Quiz '{unpassedQuiz.Title}' has not been passed.");
            }
        }

        // 4. Generate unique serial number and cryptographic verification hash
        var certificate = CreateCertificateEntity(userId, courseId);

        _context.Certificates.Add(certificate);

        // 5. Ensure enrollment record is marked completed if one exists
        if (enrollment != null && !enrollment.IsCompleted)
        {
            enrollment.IsCompleted = true;
            enrollment.CompletedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();

        await _notificationService.NotifyUserAsync(
            userId,
            NotificationType.CertificateIssued,
            "🎓 სერტიფიკატი გაცემულია!",
            $"გილოცავთ! კურსის «{course.Title}» სერტიფიკატი ({certificate.CertificateNumber}) მზადაა.",
            courseId: courseId,
            targetPage: "dashboard");

        certificate.User = user;
        certificate.Course = course;

        return MapToDto(certificate);
    }

    public Certificate CreateCertificateEntity(Guid userId, Guid courseId)
        => BuildCertificateEntity(userId, courseId);

    public static Certificate BuildCertificateEntity(Guid userId, Guid courseId)
    {
        var issuedAt = DateTime.UtcNow;
        var serialNumber = $"UNARAI-{issuedAt.Year}-{Guid.NewGuid():N}"[..19].ToUpperInvariant();
        var rawHashPayload = $"{userId:N}:{courseId:N}:{serialNumber}:{issuedAt:O}";
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawHashPayload));
        var verificationHash = Convert.ToHexString(hashBytes).ToLowerInvariant()[..32];

        return new Certificate
        {
            UserId = userId,
            CourseId = courseId,
            CertificateNumber = serialNumber,
            VerificationHash = verificationHash,
            IssuedAt = issuedAt,
            PdfUrl = $"/api/certificates/{serialNumber}/download"
        };
    }

    public async Task<CertificateDto?> SetCertificateVisibilityAsync(Guid certificateId, Guid userId, bool isPublic)
    {
        var certificate = await _context.Certificates
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.Id == certificateId && c.UserId == userId);

        if (certificate == null) return null;

        certificate.IsPublic = isPublic;
        await _context.SaveChangesAsync();

        return MapToDto(certificate);
    }

    public async Task<string?> GenerateCertificateHtmlAsync(string certificateNumber)
    {
        var cert = await GetCertificateByNumberAsync(certificateNumber);
        if (cert == null) return null;

        return GenerateCertificateHtml(cert);
    }

    private static string GenerateCertificateHtml(CertificateDto cert)
    {
        var issuedUtc = cert.IssuedAt == default ? DateTime.UtcNow : DateTime.SpecifyKind(cert.IssuedAt, DateTimeKind.Utc);
        var issuedDate = System.Net.WebUtility.HtmlEncode(issuedUtc.AddHours(4).ToString("dd.MM.yyyy"));
        var studentName = System.Net.WebUtility.HtmlEncode(cert.StudentName ?? "სტუდენტი");
        var courseTitle = System.Net.WebUtility.HtmlEncode(cert.CourseTitle ?? "სასწავლო პროგრამა");
        var instructorName = System.Net.WebUtility.HtmlEncode(cert.InstructorName ?? "UnarAi");
        var certNumber = System.Net.WebUtility.HtmlEncode(cert.CertificateNumber ?? "");
        var verifyHash = System.Net.WebUtility.HtmlEncode(cert.VerificationHash ?? "");
        var verificationUrl = System.Net.WebUtility.HtmlEncode(cert.VerificationUrl ?? "");

        return $@"<!DOCTYPE html>
<html lang=""ka"">
<head>
    <meta charset=""utf-8"" />
    <meta name=""viewport"" content=""width=device-width, initial-scale=1.0"" />
    <meta name=""certificate-number"" content=""{certNumber}"" />
    <meta name=""certificate-verification-hash"" content=""{verifyHash}"" />
    <meta name=""certificate-verification-url"" content=""{verificationUrl}"" />
    <title>UnarAi სერტიფიკატი - {certNumber}</title>
    <link rel=""preconnect"" href=""https://fonts.googleapis.com"">
    <link rel=""preconnect"" href=""https://fonts.gstatic.com"" crossorigin>
    <link href=""https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Georgian:wght@400;500;600;700;800;900&display=swap"" rel=""stylesheet"">
    <style>
        * {{
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
        }}
        body {{
            background-color: #f4f4f6;
            font-family: 'Noto Sans Georgian', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            color: #111111;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            padding: 28px 20px;
        }}
        .no-print-bar {{
            width: 100%;
            max-width: 1080px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 20px;
            gap: 12px;
        }}
        .btn {{
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 11px 22px;
            border-radius: 9999px;
            font-family: inherit;
            font-weight: 700;
            font-size: 13px;
            cursor: pointer;
            text-decoration: none;
            transition: all 0.2s ease;
            border: none;
        }}
        .btn-primary {{
            background: #6c2bff;
            color: #ffffff;
            box-shadow: 0 8px 20px rgba(108, 43, 255, 0.25);
        }}
        .btn-primary:hover {{
            background: #5b1df0;
            transform: translateY(-1px);
        }}
        .btn-back {{
            background: #ffffff;
            color: #27272a;
            border: 1px solid #e4e4e7;
        }}
        .btn-back:hover {{
            background: #f4f4f5;
            color: #09090b;
        }}
        .cert-sheet {{
            width: 100%;
            max-width: 1080px;
            aspect-ratio: 1.414 / 1;
            background: #ffffff;
            position: relative;
            overflow: hidden;
            box-shadow: 0 24px 60px -15px rgba(17, 17, 26, 0.16), 0 0 0 1px rgba(17, 17, 26, 0.05);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
            padding: 5.5% 9% 6%;
            text-align: center;
        }}
        .cert-decor {{
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 1;
        }}
        .cert-content {{
            position: relative;
            z-index: 2;
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
        }}
        .brand-wrap {{
            display: flex;
            align-items: center;
            justify-content: center;
            padding-top: 2px;
        }}
        .brand-logo {{
            height: 46px;
            width: auto;
            object-fit: contain;
        }}
        .main-block {{
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            margin-top: -6px;
        }}
        .cert-heading {{
            font-size: clamp(38px, 5.4vw, 66px);
            font-weight: 900;
            color: #5d13f7;
            letter-spacing: -0.01em;
            line-height: 1.15;
            margin-bottom: 14px;
        }}
        .awarded-label {{
            font-size: clamp(15px, 1.75vw, 20px);
            font-weight: 500;
            color: #3f3f46;
            margin-bottom: 16px;
        }}
        .student-name-wrap {{
            display: inline-block;
            min-width: 44%;
            max-width: 82%;
            border-bottom: 1.5px solid #3f3f46;
            padding: 0 28px 10px;
            margin-bottom: 28px;
        }}
        .student-name {{
            font-size: clamp(24px, 3.1vw, 38px);
            font-weight: 800;
            color: #111111;
            line-height: 1.25;
            word-break: break-word;
        }}
        .completion-text {{
            font-size: clamp(14px, 1.75vw, 21px);
            font-weight: 500;
            color: #5d13f7;
            line-height: 1.5;
            margin-bottom: 6px;
        }}
        .course-title {{
            font-size: clamp(18px, 2.3vw, 27px);
            font-weight: 800;
            color: #5d13f7;
            line-height: 1.35;
            max-width: 82%;
            margin-bottom: 24px;
        }}
        .issued-date {{
            font-size: clamp(14px, 1.5vw, 18px);
            font-weight: 500;
            color: #52525b;
            letter-spacing: 0.03em;
        }}
        .instructor-block {{
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            padding-bottom: 4px;
        }}
        .instructor-label {{
            font-size: clamp(13px, 1.4vw, 17px);
            font-weight: 500;
            color: #3f3f46;
        }}
        .instructor-name {{
            font-size: clamp(14px, 1.55vw, 19px);
            font-weight: 800;
            color: #111111;
        }}
        @media print {{
            html, body {{
                width: 297mm;
                height: 210mm;
                background: #ffffff;
                padding: 0;
                margin: 0;
                overflow: hidden;
            }}
            .no-print-bar {{
                display: none !important;
            }}
            .cert-sheet {{
                max-width: none;
                width: 297mm;
                height: 210mm;
                box-shadow: none;
                page-break-inside: avoid;
                padding: 13mm 24mm 15mm;
            }}
            @page {{
                size: A4 landscape;
                margin: 0;
            }}
        }}
    </style>
</head>
<body>
    <div class=""no-print-bar"">
        <button onclick=""window.history.back()"" class=""btn btn-back"">
            ← უკან დაბრუნება
        </button>
        <button onclick=""window.print()"" class=""btn btn-primary"">
            სერტიფიკატის ჩამოტვირთვა / PDF შენახვა
        </button>
    </div>

    <div class=""cert-sheet"">
        <svg class=""cert-decor"" viewBox=""0 0 1414 1000"" preserveAspectRatio=""none"" aria-hidden=""true"">
            <!-- Top-left vivid purple corner triangle -->
            <polygon points=""0,0 232,0 0,232"" fill=""#5D13F7"" />
            <!-- Top-right bright violet corner triangle -->
            <polygon points=""1182,0 1414,0 1414,232"" fill=""#9D44FF"" />
            <!-- Bottom-left pastel lavender corner triangle -->
            <polygon points=""0,768 0,1000 232,1000"" fill=""#DFBCFF"" />
            <!-- Bottom-right deep indigo corner triangle -->
            <polygon points=""1414,768 1414,1000 1182,1000"" fill=""#38099C"" />

            <!-- Top-right subtle rotated diamond accents -->
            <rect x=""1112"" y=""128"" width=""40"" height=""40"" transform=""rotate(45 1132 148)"" fill=""#9D44FF"" fill-opacity=""0.14"" />
            <rect x=""1212"" y=""130"" width=""84"" height=""84"" transform=""rotate(45 1254 172)"" fill=""#9D44FF"" fill-opacity=""0.10"" />
            <rect x=""1164"" y=""244"" width=""42"" height=""42"" transform=""rotate(45 1185 265)"" fill=""#9D44FF"" fill-opacity=""0.09"" />
            <rect x=""1282"" y=""248"" width=""108"" height=""108"" transform=""rotate(45 1336 302)"" fill=""#9D44FF"" fill-opacity=""0.08"" />
            <rect x=""1272"" y=""392"" width=""46"" height=""46"" transform=""rotate(45 1295 415)"" fill=""#9D44FF"" fill-opacity=""0.12"" />

            <!-- Bottom-left subtle rotated diamond accents -->
            <rect x=""126"" y=""568"" width=""44"" height=""44"" transform=""rotate(45 148 590)"" fill=""#9D44FF"" fill-opacity=""0.09"" />
            <rect x=""4"" y=""630"" width=""96"" height=""96"" transform=""rotate(45 52 678)"" fill=""#9D44FF"" fill-opacity=""0.08"" />
            <rect x=""205"" y=""708"" width=""38"" height=""38"" transform=""rotate(45 224 727)"" fill=""#9D44FF"" fill-opacity=""0.10"" />
            <rect x=""92"" y=""746"" width=""98"" height=""98"" transform=""rotate(45 141 795)"" fill=""#9D44FF"" fill-opacity=""0.09"" />
            <rect x=""298"" y=""798"" width=""36"" height=""36"" transform=""rotate(45 316 816)"" fill=""#9D44FF"" fill-opacity=""0.13"" />
            <rect x=""188"" y=""868"" width=""54"" height=""54"" transform=""rotate(45 215 895)"" fill=""#9D44FF"" fill-opacity=""0.11"" />
        </svg>

        <div class=""cert-content"">
            <div class=""brand-wrap"">
                <img src=""/assets/unarai-logo-light.png"" alt=""UnarAi"" class=""brand-logo"" />
            </div>

            <div class=""main-block"">
                <h1 class=""cert-heading"">სერტიფიკატი</h1>
                <p class=""awarded-label"">გადაეცემა</p>
                <div class=""student-name-wrap"">
                    <h2 class=""student-name"">{studentName}</h2>
                </div>
                <p class=""completion-text"">მასზედ, რომ წარმატებით დაასრულა UnarAi-ს ტრენინგი</p>
                <h3 class=""course-title"">“{courseTitle}”</h3>
                <p class=""issued-date"">{issuedDate}</p>
            </div>

            <div class=""instructor-block"">
                <span class=""instructor-label"">ლექტორი</span>
                <span class=""instructor-name"">{instructorName}</span>
            </div>
        </div>
    </div>
</body>
</html>";
    }

    private static CertificateDto MapToDto(Certificate c)
    {
        return new CertificateDto
        {
            Id = c.Id,
            CourseId = c.CourseId,
            CourseTitle = c.Course?.Title ?? "Course Completion",
            UserId = c.UserId,
            StudentName = c.User?.FullName ?? "Student",
            InstructorName = c.Course?.Instructor?.FullName ?? "Instructor",
            CertificateNumber = c.CertificateNumber,
            VerificationHash = c.VerificationHash,
            IssuedAt = c.IssuedAt,
            PdfUrl = c.PdfUrl,
            VerificationUrl = $"/verify/certificate/{c.VerificationHash}",
            IsPublic = c.IsPublic
        };
    }
}
