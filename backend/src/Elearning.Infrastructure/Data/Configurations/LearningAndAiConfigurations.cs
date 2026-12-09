using Elearning.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Elearning.Infrastructure.Data.Configurations;

internal sealed class LessonProgressConfiguration : IEntityTypeConfiguration<LessonProgress>
{
    public void Configure(EntityTypeBuilder<LessonProgress> entity)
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
    }
}

internal sealed class LessonRatingConfiguration : IEntityTypeConfiguration<LessonRating>
{
    public void Configure(EntityTypeBuilder<LessonRating> entity)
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
    }
}

internal sealed class LessonNoteConfiguration : IEntityTypeConfiguration<LessonNote>
{
    public void Configure(EntityTypeBuilder<LessonNote> entity)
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
    }
}

internal sealed class AiUsageLogConfiguration : IEntityTypeConfiguration<AiUsageLog>
{
    public void Configure(EntityTypeBuilder<AiUsageLog> entity)
    {
        entity.Property(a => a.ActionType).IsRequired().HasMaxLength(50);
        entity.Property(a => a.Model).IsRequired().HasMaxLength(100);
        entity.HasIndex(a => new { a.UserId, a.CreatedAt });

        entity.HasOne(a => a.User)
              .WithMany()
              .HasForeignKey(a => a.UserId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class LessonAiAnalysisConfiguration : IEntityTypeConfiguration<LessonAiAnalysis>
{
    public void Configure(EntityTypeBuilder<LessonAiAnalysis> entity)
    {
        entity.HasIndex(la => la.LessonId).IsUnique();
        entity.Property(la => la.SourceType).IsRequired().HasMaxLength(50);

        entity.HasOne(la => la.Lesson)
              .WithMany()
              .HasForeignKey(la => la.LessonId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class StudentCourseProjectConfiguration : IEntityTypeConfiguration<StudentCourseProject>
{
    public void Configure(EntityTypeBuilder<StudentCourseProject> entity)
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
    }
}

internal sealed class StudentLessonTaskConfiguration : IEntityTypeConfiguration<StudentLessonTask>
{
    public void Configure(EntityTypeBuilder<StudentLessonTask> entity)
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
    }
}

internal sealed class QuizConfiguration : IEntityTypeConfiguration<Quiz>
{
    public void Configure(EntityTypeBuilder<Quiz> entity)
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
    }
}

internal sealed class QuizQuestionConfiguration : IEntityTypeConfiguration<QuizQuestion>
{
    public void Configure(EntityTypeBuilder<QuizQuestion> entity)
    {
        entity.HasOne(qq => qq.Quiz)
              .WithMany(q => q.Questions)
              .HasForeignKey(qq => qq.QuizId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class QuizOptionConfiguration : IEntityTypeConfiguration<QuizOption>
{
    public void Configure(EntityTypeBuilder<QuizOption> entity)
    {
        entity.HasOne(qo => qo.QuizQuestion)
              .WithMany(qq => qq.Options)
              .HasForeignKey(qo => qo.QuizQuestionId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class CertificateConfiguration : IEntityTypeConfiguration<Certificate>
{
    public void Configure(EntityTypeBuilder<Certificate> entity)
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
    }
}

internal sealed class QuizAttemptConfiguration : IEntityTypeConfiguration<QuizAttempt>
{
    public void Configure(EntityTypeBuilder<QuizAttempt> entity)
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
    }
}

internal sealed class QuizSessionConfiguration : IEntityTypeConfiguration<QuizSession>
{
    public void Configure(EntityTypeBuilder<QuizSession> entity)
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
    }
}

internal sealed class StudentFlashcardConfiguration : IEntityTypeConfiguration<StudentFlashcard>
{
    public void Configure(EntityTypeBuilder<StudentFlashcard> entity)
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
    }
}

internal sealed class StudentSkillSnapshotConfiguration : IEntityTypeConfiguration<StudentSkillSnapshot>
{
    public void Configure(EntityTypeBuilder<StudentSkillSnapshot> entity)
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
    }
}

internal sealed class WatchTimeRecordConfiguration : IEntityTypeConfiguration<WatchTimeRecord>
{
    public void Configure(EntityTypeBuilder<WatchTimeRecord> entity)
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
    }
}

internal sealed class UserDailyWatchTimeConfiguration : IEntityTypeConfiguration<UserDailyWatchTime>
{
    public void Configure(EntityTypeBuilder<UserDailyWatchTime> entity)
    {
        entity.Property(d => d.DateKey).IsRequired().HasMaxLength(10);
        entity.HasIndex(d => new { d.UserId, d.DateKey }).IsUnique();

        entity.HasOne(d => d.User)
              .WithMany()
              .HasForeignKey(d => d.UserId)
              .OnDelete(DeleteBehavior.Cascade);
    }
}
