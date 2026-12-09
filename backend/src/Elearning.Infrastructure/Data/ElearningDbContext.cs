using System.Linq.Expressions;
using Elearning.Domain.Common;
using Elearning.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Data;

/// <summary>
/// Entity Framework Core DbContext for the TOTC E-Learning system.
/// Entity fluent configurations live under Data/Configurations/.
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

        // Apply all IEntityTypeConfiguration<T> classes from Data/Configurations/
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ElearningDbContext).Assembly);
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
