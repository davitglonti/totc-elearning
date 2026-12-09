using Elearning.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Elearning.Infrastructure.Data.Configurations;

internal sealed class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> entity)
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
    }
}

internal sealed class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> entity)
    {
        entity.HasIndex(c => c.Slug).IsUnique();
        entity.Property(c => c.Name).IsRequired().HasMaxLength(100);
        entity.Property(c => c.Slug).IsRequired().HasMaxLength(120);
    }
}

internal sealed class CourseConfiguration : IEntityTypeConfiguration<Course>
{
    public void Configure(EntityTypeBuilder<Course> entity)
    {
        entity.Property(c => c.Title).IsRequired().HasMaxLength(250);
        entity.Property(c => c.Price).HasPrecision(18, 2);
        entity.Property(c => c.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);
        entity.Property(c => c.IsPopular).HasDefaultValue(false);
        entity.Property(c => c.IsOpenAccess).HasDefaultValue(false);
        entity.Property(c => c.Slug).HasMaxLength(220);
        entity.Property(c => c.SeoTitle).HasMaxLength(160);
        entity.Property(c => c.SeoDescription).HasMaxLength(320);
        entity.Property(c => c.SeoKeywords).HasMaxLength(300);
        entity.Property(c => c.SeoNoIndex).HasDefaultValue(false);

        entity.HasIndex(c => c.Slug)
              .IsUnique()
              .HasFilter("\"Slug\" IS NOT NULL AND \"IsDeleted\" = false");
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
    }
}

internal sealed class SectionConfiguration : IEntityTypeConfiguration<Section>
{
    public void Configure(EntityTypeBuilder<Section> entity)
    {
        entity.Property(s => s.Title).IsRequired().HasMaxLength(200);

        entity.HasOne(s => s.Course)
              .WithMany(c => c.Sections)
              .HasForeignKey(s => s.CourseId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class LessonConfiguration : IEntityTypeConfiguration<Lesson>
{
    public void Configure(EntityTypeBuilder<Lesson> entity)
    {
        entity.Property(l => l.Title).IsRequired().HasMaxLength(200);

        entity.HasOne(l => l.Section)
              .WithMany(s => s.Lessons)
              .HasForeignKey(l => l.SectionId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class EnrollmentConfiguration : IEntityTypeConfiguration<Enrollment>
{
    public void Configure(EntityTypeBuilder<Enrollment> entity)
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
    }
}

internal sealed class UserCourseStartConfiguration : IEntityTypeConfiguration<UserCourseStart>
{
    public void Configure(EntityTypeBuilder<UserCourseStart> entity)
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
    }
}

internal sealed class ReviewConfiguration : IEntityTypeConfiguration<Review>
{
    public void Configure(EntityTypeBuilder<Review> entity)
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
    }
}

internal sealed class SiteSettingConfiguration : IEntityTypeConfiguration<SiteSetting>
{
    public void Configure(EntityTypeBuilder<SiteSetting> entity)
    {
        entity.Property(s => s.Key).IsRequired().HasMaxLength(100);
        entity.Property(s => s.Value).IsRequired();
        entity.HasIndex(s => s.Key).IsUnique();
    }
}

internal sealed class BlogPostLikeConfiguration : IEntityTypeConfiguration<BlogPostLike>
{
    public void Configure(EntityTypeBuilder<BlogPostLike> entity)
    {
        entity.Property(b => b.PostSlug).IsRequired().HasMaxLength(180);
        entity.Property(b => b.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

        entity.HasIndex(b => new { b.PostSlug, b.UserId }).IsUnique();
        entity.HasIndex(b => b.PostSlug);

        entity.HasOne(b => b.User)
              .WithMany()
              .HasForeignKey(b => b.UserId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}
