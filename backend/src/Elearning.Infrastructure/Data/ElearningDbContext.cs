using System.Linq.Expressions;
using Elearning.Domain.Common;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Data;

/// <summary>
/// Entity Framework Core DbContext for the TOTC E-Learning system.
/// </summary>
public class ElearningDbContext : DbContext
{
    public ElearningDbContext(DbContextOptions<ElearningDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Section> Sections => Set<Section>();
    public DbSet<Lesson> Lessons => Set<Lesson>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    public DbSet<UserCourseStart> UserCourseStarts => Set<UserCourseStart>();
    public DbSet<LessonProgress> LessonProgresses => Set<LessonProgress>();
    public DbSet<LessonRating> LessonRatings => Set<LessonRating>();
    public DbSet<LessonNote> LessonNotes => Set<LessonNote>();
    public DbSet<LessonAiAnalysis> LessonAiAnalyses => Set<LessonAiAnalysis>();
    public DbSet<StudentCourseProject> StudentCourseProjects => Set<StudentCourseProject>();
    public DbSet<StudentLessonTask> StudentLessonTasks => Set<StudentLessonTask>();
    public DbSet<AiUsageLog> AiUsageLogs => Set<AiUsageLog>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<Quiz> Quizzes => Set<Quiz>();
    public DbSet<QuizQuestion> QuizQuestions => Set<QuizQuestion>();
    public DbSet<QuizOption> QuizOptions => Set<QuizOption>();
    public DbSet<Certificate> Certificates => Set<Certificate>();
    public DbSet<PromoCode> PromoCodes => Set<PromoCode>();
    public DbSet<QuizAttempt> QuizAttempts => Set<QuizAttempt>();
    public DbSet<QuizSession> QuizSessions => Set<QuizSession>();
    public DbSet<StudentFlashcard> StudentFlashcards => Set<StudentFlashcard>();
    public DbSet<StudentSkillSnapshot> StudentSkillSnapshots => Set<StudentSkillSnapshot>();
    public DbSet<SiteSetting> SiteSettings => Set<SiteSetting>();
    public DbSet<CorporateInquiry> CorporateInquiries => Set<CorporateInquiry>();
    public DbSet<WatchTimeRecord> WatchTimeRecords => Set<WatchTimeRecord>();
    public DbSet<UserDailyWatchTime> UserDailyWatchTimes => Set<UserDailyWatchTime>();
    public DbSet<Organization> Organizations => Set<Organization>();
    public DbSet<OrganizationCourse> OrganizationCourses => Set<OrganizationCourse>();
    public DbSet<OrganizationCategory> OrganizationCategories => Set<OrganizationCategory>();
    public DbSet<OrganizationMember> OrganizationMembers => Set<OrganizationMember>();
    public DbSet<OrganizationAuditLog> OrganizationAuditLogs => Set<OrganizationAuditLog>();
    public DbSet<OrganizationInvoice> OrganizationInvoices => Set<OrganizationInvoice>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<UserPaymentMethod> UserPaymentMethods => Set<UserPaymentMethod>();
    public DbSet<UserDevice> UserDevices => Set<UserDevice>();
    public DbSet<UserSecurityEvent> UserSecurityEvents => Set<UserSecurityEvent>();
    public DbSet<BlogPostLike> BlogPostLikes => Set<BlogPostLike>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Apply global soft-delete query filter for all entities implementing ISoftDeletable
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            if (typeof(ISoftDeletable).IsAssignableFrom(entityType.ClrType))
            {
                var parameter = Expression.Parameter(entityType.ClrType, "e");
                var property = Expression.Property(parameter, nameof(ISoftDeletable.IsDeleted));
                var falseConstant = Expression.Constant(false);
                var filter = Expression.Lambda(Expression.Equal(property, falseConstant), parameter);
                modelBuilder.Entity(entityType.ClrType).HasQueryFilter(filter);
            }
        }

        // User indexes and constraints
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(u => u.Email).IsUnique();
            entity.Property(u => u.Email).IsRequired().HasMaxLength(256);
            entity.Property(u => u.FullName).IsRequired().HasMaxLength(150);
            entity.Property(u => u.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);
            entity.Property(u => u.PasswordResetTokenHash).HasMaxLength(128);
            entity.HasIndex(u => u.PasswordResetTokenHash);
            entity.Property(u => u.EmailVerificationTokenHash).HasMaxLength(128);
            entity.HasIndex(u => u.EmailVerificationTokenHash);
            entity.Property(u => u.ReferralCode).HasMaxLength(32);
            entity.HasIndex(u => u.ReferralCode).IsUnique();
            entity.Property(u => u.ReferredByCode).HasMaxLength(32);
            entity.HasIndex(u => u.ReferredByUserId);
            entity.Property(u => u.WeeklyGoalMinutes).HasDefaultValue(300);
            entity.Property(u => u.TimezoneOffsetMinutes).HasDefaultValue(240);
            entity.Property(u => u.DefaultPlaybackSpeed).HasDefaultValue(1.0);
            entity.Property(u => u.AutoPlayNextLesson).HasDefaultValue(false);
            entity.Property(u => u.EmailNotificationsEnabled).HasDefaultValue(true);
            entity.Property(u => u.WeeklyGoalReminderEnabled).HasDefaultValue(true);
            entity.Property(u => u.CourseUpdatesEnabled).HasDefaultValue(true);
            entity.Property(u => u.IsSuspended).HasDefaultValue(false);
            entity.Property(u => u.SuspensionReason).HasMaxLength(500);
        });

        // Category
        modelBuilder.Entity<Category>(entity =>
        {
            entity.HasIndex(c => c.Slug).IsUnique();
            entity.Property(c => c.Name).IsRequired().HasMaxLength(100);
            entity.Property(c => c.Slug).IsRequired().HasMaxLength(120);
        });

        // Course relationships & indexes
        modelBuilder.Entity<Course>(entity =>
        {
            entity.Property(c => c.Title).IsRequired().HasMaxLength(250);
            entity.Property(c => c.Price).HasPrecision(18, 2);
            entity.Property(c => c.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);
            entity.Property(c => c.IsPopular).HasDefaultValue(false);
            entity.Property(c => c.IsOpenAccess).HasDefaultValue(false);

            entity.HasIndex(c => new { c.IsPublished, c.ApprovalStatus, c.CreatedAt });
            entity.HasIndex(c => c.IsPopular);

            entity.HasOne(c => c.Category)
                  .WithMany(cat => cat.Courses)
                  .HasForeignKey(c => c.CategoryId)
                  .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.Instructor)
                  .WithMany(u => u.AuthoredCourses)
                  .HasForeignKey(c => c.InstructorId)
                  .OnDelete(DeleteBehavior.Restrict);
        });

        // Section relationships
        modelBuilder.Entity<Section>(entity =>
        {
            entity.Property(s => s.Title).IsRequired().HasMaxLength(200);

            entity.HasOne(s => s.Course)
                  .WithMany(c => c.Sections)
                  .HasForeignKey(s => s.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Lesson relationships
        modelBuilder.Entity<Lesson>(entity =>
        {
            entity.Property(l => l.Title).IsRequired().HasMaxLength(200);

            entity.HasOne(l => l.Section)
                  .WithMany(s => s.Lessons)
                  .HasForeignKey(l => l.SectionId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Enrollment relationships
        modelBuilder.Entity<Enrollment>(entity =>
        {
            entity.HasIndex(e => new { e.UserId, e.CourseId }).IsUnique();

            entity.HasOne(e => e.User)
                  .WithMany(u => u.Enrollments)
                  .HasForeignKey(e => e.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.Course)
                  .WithMany(c => c.Enrollments)
                  .HasForeignKey(e => e.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // UserCourseStart relationships (tracks Pro/B2B explicitly started courses without granting permanent access)
        modelBuilder.Entity<UserCourseStart>(entity =>
        {
            entity.HasIndex(s => new { s.UserId, s.CourseId }).IsUnique();

            entity.HasOne(s => s.User)
                  .WithMany()
                  .HasForeignKey(s => s.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(s => s.Course)
                  .WithMany()
                  .HasForeignKey(s => s.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // LessonProgress relationships & composite indexes
        modelBuilder.Entity<LessonProgress>(entity =>
        {
            entity.HasIndex(lp => new { lp.UserId, lp.LessonId }).IsUnique();
            entity.HasIndex(lp => new { lp.UserId, lp.IsCompleted });

            entity.HasOne(lp => lp.User)
                  .WithMany(u => u.LessonProgresses)
                  .HasForeignKey(lp => lp.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(lp => lp.Lesson)
                  .WithMany(l => l.Progresses)
                  .HasForeignKey(lp => lp.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // LessonRating relationships & indexes
        modelBuilder.Entity<LessonRating>(entity =>
        {
            entity.Property(lr => lr.Comment).HasMaxLength(500);
            entity.HasIndex(lr => new { lr.UserId, lr.LessonId }).IsUnique();
            entity.HasIndex(lr => new { lr.CourseId, lr.LessonId });

            entity.HasOne(lr => lr.User)
                  .WithMany()
                  .HasForeignKey(lr => lr.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(lr => lr.Lesson)
                  .WithMany(l => l.Ratings)
                  .HasForeignKey(lr => lr.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // LessonNote relationships & indexes
        modelBuilder.Entity<LessonNote>(entity =>
        {
            entity.Property(ln => ln.Content).IsRequired().HasMaxLength(2000);
            entity.HasIndex(ln => new { ln.UserId, ln.LessonId, ln.CreatedAt });

            entity.HasOne(ln => ln.User)
                  .WithMany()
                  .HasForeignKey(ln => ln.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(ln => ln.Lesson)
                  .WithMany()
                  .HasForeignKey(ln => ln.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // AiUsageLog relationships & indexes
        modelBuilder.Entity<AiUsageLog>(entity =>
        {
            entity.Property(a => a.ActionType).IsRequired().HasMaxLength(50);
            entity.Property(a => a.Model).IsRequired().HasMaxLength(100);
            entity.HasIndex(a => new { a.UserId, a.CreatedAt });

            entity.HasOne(a => a.User)
                  .WithMany()
                  .HasForeignKey(a => a.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // LessonAiAnalysis (1-to-1 cached video analysis per lesson)
        modelBuilder.Entity<LessonAiAnalysis>(entity =>
        {
            entity.HasIndex(la => la.LessonId).IsUnique();
            entity.Property(la => la.SourceType).IsRequired().HasMaxLength(50);

            entity.HasOne(la => la.Lesson)
                  .WithMany()
                  .HasForeignKey(la => la.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // StudentCourseProject (1 personal project per student per course)
        modelBuilder.Entity<StudentCourseProject>(entity =>
        {
            entity.HasIndex(sp => new { sp.UserId, sp.CourseId }).IsUnique();
            entity.Property(sp => sp.ProjectTitle).IsRequired().HasMaxLength(200);
            entity.Property(sp => sp.ProjectDescription).HasMaxLength(2000);

            entity.HasOne(sp => sp.User)
                  .WithMany()
                  .HasForeignKey(sp => sp.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(sp => sp.Course)
                  .WithMany()
                  .HasForeignKey(sp => sp.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // StudentLessonTask (1 personalized task per student per lesson)
        modelBuilder.Entity<StudentLessonTask>(entity =>
        {
            entity.HasIndex(st => new { st.UserId, st.LessonId }).IsUnique();
            entity.Property(st => st.ProjectTitleSnapshot).HasMaxLength(200);
            entity.Property(st => st.TaskTitle).IsRequired().HasMaxLength(300);

            entity.HasOne(st => st.User)
                  .WithMany()
                  .HasForeignKey(st => st.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(st => st.Lesson)
                  .WithMany()
                  .HasForeignKey(st => st.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Review relationships & unique constraints
        modelBuilder.Entity<Review>(entity =>
        {
            entity.HasIndex(r => new { r.UserId, r.CourseId }).IsUnique();

            entity.HasOne(r => r.User)
                  .WithMany(u => u.Reviews)
                  .HasForeignKey(r => r.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(r => r.Course)
                  .WithMany(c => c.Reviews)
                  .HasForeignKey(r => r.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Order relationships, precision, concurrency & indexes
        modelBuilder.Entity<Order>(entity =>
        {
            entity.Property(o => o.Amount).HasPrecision(18, 2);
            entity.Property(o => o.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);
            entity.Property(o => o.TransactionId).HasMaxLength(128);
            entity.Property(o => o.RefundPolicyAccepted).HasDefaultValue(false);
            entity.Property(o => o.HasDownloadedResources).HasDefaultValue(false);
            entity.Property(o => o.RefundStatus)
                  .HasConversion<string>()
                  .HasMaxLength(32)
                  .HasDefaultValue(RefundRequestStatus.None);
            entity.Property(o => o.RefundPolicyVersion).HasMaxLength(64);
            entity.Property(o => o.RefundPolicyIpAddress).HasMaxLength(64);
            entity.Property(o => o.RefundReason).HasMaxLength(1000);
            entity.Property(o => o.RefundAdminNote).HasMaxLength(1000);

            entity.HasIndex(o => o.TransactionId).IsUnique();

            entity.HasOne(o => o.User)
                  .WithMany(u => u.Orders)
                  .HasForeignKey(o => o.UserId)
                  .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(o => o.Course)
                  .WithMany(c => c.Orders)
                  .HasForeignKey(o => o.CourseId)
                  .IsRequired(false)
                  .OnDelete(DeleteBehavior.Restrict);
        });

        // Quiz relationships (Lesson & Section)
        modelBuilder.Entity<Quiz>(entity =>
        {
            entity.HasOne(q => q.Lesson)
                  .WithOne(l => l.Quiz)
                  .HasForeignKey<Quiz>(q => q.LessonId)
                  .IsRequired(false)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(q => q.Section)
                  .WithOne(s => s.Quiz)
                  .HasForeignKey<Quiz>(q => q.SectionId)
                  .IsRequired(false)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuizQuestion>(entity =>
        {
            entity.HasOne(qq => qq.Quiz)
                  .WithMany(q => q.Questions)
                  .HasForeignKey(qq => qq.QuizId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuizOption>(entity =>
        {
            entity.HasOne(qo => qo.QuizQuestion)
                  .WithMany(qq => qq.Options)
                  .HasForeignKey(qo => qo.QuizQuestionId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Certificate entity configuration
        modelBuilder.Entity<Certificate>(entity =>
        {
            entity.Property(c => c.CertificateNumber).IsRequired().HasMaxLength(64);
            entity.Property(c => c.VerificationHash).IsRequired().HasMaxLength(128);

            entity.HasIndex(c => c.CertificateNumber).IsUnique();
            entity.HasIndex(c => c.VerificationHash).IsUnique();
            entity.HasIndex(c => new { c.UserId, c.CourseId }).IsUnique();

            entity.HasOne(c => c.User)
                  .WithMany(u => u.Certificates)
                  .HasForeignKey(c => c.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(c => c.Course)
                  .WithMany(co => co.Certificates)
                  .HasForeignKey(c => c.CourseId)
                  .OnDelete(DeleteBehavior.Restrict);
        });

        // PromoCode entity configuration
        modelBuilder.Entity<PromoCode>(entity =>
        {
            entity.Property(p => p.Code).IsRequired().HasMaxLength(50);
            entity.Property(p => p.DiscountPercentage).HasPrecision(5, 2);
            entity.Property(p => p.MaxDiscountAmount).HasPrecision(18, 2);

            entity.HasIndex(p => p.Code).IsUnique();
        });

        // QuizAttempt entity configuration
        modelBuilder.Entity<QuizAttempt>(entity =>
        {
            entity.HasIndex(qa => new { qa.UserId, qa.QuizId, qa.AttemptedAt });

            entity.HasOne(qa => qa.Quiz)
                  .WithMany(q => q.Attempts)
                  .HasForeignKey(qa => qa.QuizId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(qa => qa.User)
                  .WithMany(u => u.QuizAttempts)
                  .HasForeignKey(qa => qa.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // QuizSession entity configuration
        modelBuilder.Entity<QuizSession>(entity =>
        {
            entity.Property(qs => qs.Status).IsRequired().HasMaxLength(32);
            entity.HasIndex(qs => new { qs.UserId, qs.QuizId, qs.Status });

            entity.HasOne(qs => qs.Quiz)
                  .WithMany()
                  .HasForeignKey(qs => qs.QuizId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(qs => qs.User)
                  .WithMany()
                  .HasForeignKey(qs => qs.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // StudentFlashcard entity configuration
        modelBuilder.Entity<StudentFlashcard>(entity =>
        {
            entity.Property(f => f.Question).IsRequired().HasMaxLength(1000);
            entity.Property(f => f.Answer).IsRequired().HasMaxLength(2000);
            entity.Property(f => f.SourceType).IsRequired().HasMaxLength(32);
            entity.HasIndex(f => new { f.UserId, f.NextReviewAt });
            entity.HasIndex(f => new { f.UserId, f.LessonId });

            entity.HasOne(f => f.User)
                  .WithMany()
                  .HasForeignKey(f => f.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(f => f.Course)
                  .WithMany()
                  .HasForeignKey(f => f.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(f => f.Lesson)
                  .WithMany()
                  .HasForeignKey(f => f.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // StudentSkillSnapshot entity configuration
        modelBuilder.Entity<StudentSkillSnapshot>(entity =>
        {
            entity.Property(s => s.DataHash).IsRequired().HasMaxLength(128);
            entity.HasIndex(s => new { s.UserId, s.CourseId });

            entity.HasOne(s => s.User)
                  .WithMany()
                  .HasForeignKey(s => s.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(s => s.Course)
                  .WithMany()
                  .HasForeignKey(s => s.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // SiteSetting entity configuration
        modelBuilder.Entity<SiteSetting>(entity =>
        {
            entity.Property(s => s.Key).IsRequired().HasMaxLength(100);
            entity.Property(s => s.Value).IsRequired();
            entity.HasIndex(s => s.Key).IsUnique();
        });

        // WatchTimeRecord telemetry & index configuration
        modelBuilder.Entity<WatchTimeRecord>(entity =>
        {
            entity.HasIndex(w => new { w.UserId, w.CourseId });
            entity.HasIndex(w => w.CourseId);
            entity.HasIndex(w => new { w.InstructorId, w.CreatedAt });

            entity.HasOne(w => w.User)
                  .WithMany()
                  .HasForeignKey(w => w.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(w => w.Course)
                  .WithMany()
                  .HasForeignKey(w => w.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(w => w.Lesson)
                  .WithMany()
                  .HasForeignKey(w => w.LessonId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(w => w.Instructor)
                  .WithMany()
                  .HasForeignKey(w => w.InstructorId)
                  .OnDelete(DeleteBehavior.Restrict);
        });

        // UserDailyWatchTime per-day student learning telemetry
        modelBuilder.Entity<UserDailyWatchTime>(entity =>
        {
            entity.Property(d => d.DateKey).IsRequired().HasMaxLength(10);
            entity.HasIndex(d => new { d.UserId, d.DateKey }).IsUnique();

            entity.HasOne(d => d.User)
                  .WithMany()
                  .HasForeignKey(d => d.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Organization (B2B Corporate Licensing) configuration
        modelBuilder.Entity<Organization>(entity =>
        {
            entity.Property(o => o.Name).IsRequired().HasMaxLength(200);
            entity.Property(o => o.AllowedDomain).HasMaxLength(120);
            entity.Property(o => o.AccessType).HasConversion<string>().HasMaxLength(32);
            entity.Property(o => o.BillingModel).HasConversion<string>().HasMaxLength(32).HasDefaultValue(OrganizationBillingModel.PrepaidSeats);
            entity.Property(o => o.PricePerSeatMonthly).HasPrecision(18, 2);
            entity.Property(o => o.BillingCycle).IsRequired().HasMaxLength(16).HasDefaultValue("monthly");
            entity.Property(o => o.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);
        });

        // OrganizationInvoice (Active-Seat & Contract Billing) configuration
        modelBuilder.Entity<OrganizationInvoice>(entity =>
        {
            entity.Property(i => i.InvoiceNumber).IsRequired().HasMaxLength(64);
            entity.Property(i => i.BillingCycle).IsRequired().HasMaxLength(16);
            entity.Property(i => i.BillingModel).HasConversion<string>().HasMaxLength(32);
            entity.Property(i => i.UnitPricePerSeat).HasPrecision(18, 2);
            entity.Property(i => i.TotalAmount).HasPrecision(18, 2);
            entity.Property(i => i.Currency).IsRequired().HasMaxLength(16);
            entity.Property(i => i.Status).HasConversion<string>().HasMaxLength(32);
            entity.Property(i => i.PaymentReference).HasMaxLength(128);
            entity.Property(i => i.Notes).HasMaxLength(500);
            entity.Property(i => i.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(i => i.InvoiceNumber).IsUnique();
            entity.HasIndex(i => new { i.OrganizationId, i.CreatedAt });

            entity.HasOne(i => i.Organization)
                  .WithMany(o => o.Invoices)
                  .HasForeignKey(i => i.OrganizationId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasQueryFilter(i => !i.IsDeleted && i.Organization != null && !i.Organization.IsDeleted);
        });

        // OrganizationCourse join configuration
        modelBuilder.Entity<OrganizationCourse>(entity =>
        {
            entity.HasKey(oc => new { oc.OrganizationId, oc.CourseId });

            entity.HasOne(oc => oc.Organization)
                  .WithMany(o => o.OrganizationCourses)
                  .HasForeignKey(oc => oc.OrganizationId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(oc => oc.Course)
                  .WithMany()
                  .HasForeignKey(oc => oc.CourseId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasQueryFilter(oc => oc.Organization != null && !oc.Organization.IsDeleted && oc.Course != null && !oc.Course.IsDeleted);
        });

        // OrganizationCategory join configuration
        modelBuilder.Entity<OrganizationCategory>(entity =>
        {
            entity.HasKey(oc => new { oc.OrganizationId, oc.CategoryId });

            entity.HasOne(oc => oc.Organization)
                  .WithMany(o => o.OrganizationCategories)
                  .HasForeignKey(oc => oc.OrganizationId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(oc => oc.Category)
                  .WithMany()
                  .HasForeignKey(oc => oc.CategoryId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasQueryFilter(oc => oc.Organization != null && !oc.Organization.IsDeleted && oc.Category != null && !oc.Category.IsDeleted);
        });

        // OrganizationMember configuration & active/pending seat uniqueness
        modelBuilder.Entity<OrganizationMember>(entity =>
        {
            entity.Property(m => m.Email).IsRequired().HasMaxLength(256);
            entity.Property(m => m.OrgRole).HasConversion<string>().HasMaxLength(32);
            entity.Property(m => m.Status).HasConversion<string>().HasMaxLength(32);
            entity.Property(m => m.InviteToken).HasMaxLength(128);
            entity.Property(m => m.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(m => m.InviteToken);
            entity.HasIndex(m => new { m.OrganizationId, m.Email })
                  .IsUnique()
                  .HasFilter("\"Status\" IN ('PendingInvite', 'Active') AND \"IsDeleted\" = false");

            entity.HasOne(m => m.Organization)
                  .WithMany(o => o.Members)
                  .HasForeignKey(m => m.OrganizationId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(m => m.User)
                  .WithMany()
                  .HasForeignKey(m => m.UserId)
                  .IsRequired(false)
                  .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(m => m.AssignedByUser)
                  .WithMany()
                  .HasForeignKey(m => m.AssignedByUserId)
                  .OnDelete(DeleteBehavior.Restrict);
        });

        // OrganizationAuditLog configuration
        modelBuilder.Entity<OrganizationAuditLog>(entity =>
        {
            entity.Property(a => a.TargetEmail).IsRequired().HasMaxLength(256);
            entity.Property(a => a.Action).HasConversion<string>().HasMaxLength(64);
            entity.Property(a => a.Details).HasMaxLength(2000);

            entity.HasIndex(a => new { a.OrganizationId, a.CreatedAt });

            entity.HasOne(a => a.Organization)
                  .WithMany(o => o.AuditLogs)
                  .HasForeignKey(a => a.OrganizationId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(a => a.ActorUser)
                  .WithMany()
                  .HasForeignKey(a => a.ActorUserId)
                  .OnDelete(DeleteBehavior.Restrict);

            entity.HasQueryFilter(a => a.Organization != null && !a.Organization.IsDeleted);
        });

        // Notifications
        modelBuilder.Entity<Notification>(entity =>
        {
            entity.Property(n => n.Title).IsRequired().HasMaxLength(200);
            entity.Property(n => n.Message).IsRequired().HasMaxLength(1000);
            entity.Property(n => n.TargetPage).HasMaxLength(64);
            entity.Property(n => n.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAt });

            entity.HasOne(n => n.User)
                  .WithMany()
                  .HasForeignKey(n => n.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Saved User Payment Methods (masked card metadata only)
        modelBuilder.Entity<UserPaymentMethod>(entity =>
        {
            entity.Property(pm => pm.Brand).IsRequired().HasMaxLength(32);
            entity.Property(pm => pm.Last4).IsRequired().HasMaxLength(4);
            entity.Property(pm => pm.CardholderName).IsRequired().HasMaxLength(120);
            entity.Property(pm => pm.BankLabel).HasMaxLength(50);
            entity.Property(pm => pm.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(pm => new { pm.UserId, pm.IsDefault });

            entity.HasOne(pm => pm.User)
                  .WithMany()
                  .HasForeignKey(pm => pm.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Trusted / Active User Devices (max 4 devices per account)
        modelBuilder.Entity<UserDevice>(entity =>
        {
            entity.Property(d => d.DeviceId).IsRequired().HasMaxLength(128);
            entity.Property(d => d.DeviceName).IsRequired().HasMaxLength(150);
            entity.Property(d => d.Browser).HasMaxLength(64);
            entity.Property(d => d.OsName).HasMaxLength(64);
            entity.Property(d => d.DeviceType).HasMaxLength(32);
            entity.Property(d => d.LastIpAddress).HasMaxLength(64);
            entity.Property(d => d.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(d => new { d.UserId, d.DeviceId }).IsUnique();
            entity.HasIndex(d => new { d.UserId, d.IsRevoked, d.LastActiveAt });

            entity.HasOne(d => d.User)
                  .WithMany()
                  .HasForeignKey(d => d.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // Security & Anti-Sharing Telemetry Events
        modelBuilder.Entity<UserSecurityEvent>(entity =>
        {
            entity.Property(e => e.EventType).IsRequired().HasMaxLength(64);
            entity.Property(e => e.DeviceId).HasMaxLength(128);
            entity.Property(e => e.DeviceName).HasMaxLength(150);
            entity.Property(e => e.IpAddress).HasMaxLength(64);
            entity.Property(e => e.Details).HasMaxLength(500);
            entity.Property(e => e.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(e => new { e.UserId, e.CreatedAt });
            entity.HasIndex(e => new { e.EventType, e.CreatedAt });

            entity.HasOne(e => e.User)
                  .WithMany()
                  .HasForeignKey(e => e.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // BlogPostLike: unique like per (PostSlug, UserId)
        modelBuilder.Entity<BlogPostLike>(entity =>
        {
            entity.Property(b => b.PostSlug).IsRequired().HasMaxLength(180);
            entity.Property(b => b.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            entity.HasIndex(b => new { b.PostSlug, b.UserId }).IsUnique();
            entity.HasIndex(b => b.PostSlug);

            entity.HasOne(b => b.User)
                  .WithMany()
                  .HasForeignKey(b => b.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });
    }

    /// <summary>
    /// Overrides SaveChangesAsync to automate creation/update timestamps, concurrency tokens, and soft deletion.
    /// </summary>
    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;

        foreach (var entry in ChangeTracker.Entries<IAuditableEntity>())
        {
            if (entry.State == EntityState.Added)
            {
                if (entry.Entity.CreatedAt == default)
                    entry.Entity.CreatedAt = now;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = now;
            }
        }

        foreach (var entry in ChangeTracker.Entries<ISoftDeletable>())
        {
            if (entry.State == EntityState.Deleted)
            {
                entry.State = EntityState.Modified;
                entry.Entity.IsDeleted = true;
                entry.Entity.DeletedAt = now;
            }
        }

        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Modified)
            {
                entry.Entity.ConcurrencyStamp = Guid.NewGuid().ToString("N");
            }
        }

        return await base.SaveChangesAsync(cancellationToken);
    }
}
