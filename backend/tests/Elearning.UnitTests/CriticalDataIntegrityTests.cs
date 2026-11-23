using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;

namespace Elearning.UnitTests;

public class CriticalDataIntegrityTests
{
    private static ElearningDbContext CreateInMemoryDbContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new ElearningDbContext(options);
    }

    [Fact]
    public async Task UpdateFullCourseAsync_PreservesExistingQuizQuestionAndOptionIds_PreservesAttempts_AndSoftDeletesRemovedItems()
    {
        // Arrange
        var dbName = $"C02_PreserveQuizIds_{Guid.NewGuid():N}";
        Guid instructorId;
        Guid categoryId;
        Guid courseId;
        Guid sectionId;
        Guid lessonId;
        Guid quizId;
        Guid q1Id;
        Guid q1Opt1Id;
        Guid q1Opt2Id;
        Guid q2Id;
        Guid q2Opt1Id;
        Guid attemptId;

        await using (var setupDb = CreateInMemoryDbContext(dbName))
        {
            var instructor = new User
            {
                FullName = "Instructor One",
                Email = "inst_c02@totc.com",
                PasswordHash = "hash",
                Role = UserRole.Instructor
            };
            var student = new User
            {
                FullName = "Student One",
                Email = "student_c02@totc.com",
                PasswordHash = "hash",
                Role = UserRole.Student
            };
            var category = new Category { Name = "Engineering", Slug = "engineering" };
            var course = new Course
            {
                Title = "Initial Course",
                Description = "Initial Description",
                InstructorId = instructor.Id,
                CategoryId = category.Id,
                Price = 49m,
                ApprovalStatus = "Approved",
                IsPublished = true
            };
            var section = new Section { CourseId = course.Id, Title = "Module 1", OrderIndex = 1 };
            var lesson = new Lesson { SectionId = section.Id, Title = "Lesson 1", LessonType = "Quiz", OrderIndex = 1 };
            var quiz = new Quiz
            {
                LessonId = lesson.Id,
                Title = "Original Quiz",
                Description = "Original Quiz Desc",
                PassingScorePercentage = 70
            };

            var q1 = new QuizQuestion
            {
                QuizId = quiz.Id,
                QuestionText = "Question 1",
                Explanation = "Explanation 1",
                OrderIndex = 1
            };
            var q1Opt1 = new QuizOption { QuizQuestionId = q1.Id, OptionText = "Q1 Option A", IsCorrect = true };
            var q1Opt2 = new QuizOption { QuizQuestionId = q1.Id, OptionText = "Q1 Option B", IsCorrect = false };
            q1.Options.Add(q1Opt1);
            q1.Options.Add(q1Opt2);

            var q2 = new QuizQuestion
            {
                QuizId = quiz.Id,
                QuestionText = "Question 2 (To Remove)",
                Explanation = "Explanation 2",
                OrderIndex = 2
            };
            var q2Opt1 = new QuizOption { QuizQuestionId = q2.Id, OptionText = "Q2 Option A", IsCorrect = true };
            q2.Options.Add(q2Opt1);

            quiz.Questions.Add(q1);
            quiz.Questions.Add(q2);

            var attempt = new QuizAttempt
            {
                QuizId = quiz.Id,
                UserId = student.Id,
                ScorePercentage = 100,
                Passed = true,
                AnswersJson = $"{{\"{q1.Id}\":\"{q1Opt1.Id}\"}}"
            };

            setupDb.Users.AddRange(instructor, student);
            setupDb.Categories.Add(category);
            setupDb.Courses.Add(course);
            setupDb.Sections.Add(section);
            setupDb.Lessons.Add(lesson);
            setupDb.Quizzes.Add(quiz);
            setupDb.QuizAttempts.Add(attempt);
            await setupDb.SaveChangesAsync();

            instructorId = instructor.Id;
            categoryId = category.Id;
            courseId = course.Id;
            sectionId = section.Id;
            lessonId = lesson.Id;
            quizId = quiz.Id;
            q1Id = q1.Id;
            q1Opt1Id = q1Opt1.Id;
            q1Opt2Id = q1Opt2.Id;
            q2Id = q2.Id;
            q2Opt1Id = q2Opt1.Id;
            attemptId = attempt.Id;
        }

        // Act
        await using (var actDb = CreateInMemoryDbContext(dbName))
        {
            var service = new InstructorCourseService(actDb);
            var updateDto = new UpdateFullCourseDto
            {
                Title = "Updated Course",
                Description = "Updated Description",
                Price = 59m,
                Level = CourseLevel.Intermediate,
                CategoryId = categoryId,
                Sections = new List<CreateFullSectionDto>
                {
                    new()
                    {
                        Id = sectionId,
                        Title = "Module 1",
                        OrderIndex = 1,
                        Lessons = new List<CreateFullLessonDto>
                        {
                            new()
                            {
                                Id = lessonId,
                                Title = "Lesson 1",
                                LessonType = "Quiz",
                                OrderIndex = 1,
                                Quiz = new CreateLessonQuizDto
                                {
                                    Id = quizId,
                                    Title = "Updated Quiz",
                                    Description = "Updated Quiz Desc",
                                    PassingScorePercentage = 85,
                                    Questions = new List<CreateQuizQuestionDto>
                                    {
                                        new()
                                        {
                                            Id = q1Id,
                                            QuestionText = "Updated Question 1",
                                            Explanation = "Updated Explanation 1",
                                            Options = new List<CreateQuizOptionDto>
                                            {
                                                new() { Id = q1Opt1Id, OptionText = "Updated Q1 Option A", IsCorrect = true },
                                                new() { Id = null, OptionText = "Added Q1 Option C", IsCorrect = false }
                                            }
                                        },
                                        new()
                                        {
                                            Id = null,
                                            QuestionText = "Brand New Question 3",
                                            Explanation = "New Exp",
                                            Options = new List<CreateQuizOptionDto>
                                            {
                                                new() { OptionText = "Yes", IsCorrect = true },
                                                new() { OptionText = "No", IsCorrect = false }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            };

            await service.UpdateFullCourseAsync(courseId, instructorId, "inst_c02@totc.com", isAdmin: false, updateDto);
        }

        // Assert
        await using (var assertDb = CreateInMemoryDbContext(dbName))
        {
            var activeQuiz = await assertDb.Quizzes
                .Include(q => q.Questions.OrderBy(qu => qu.OrderIndex))
                    .ThenInclude(qu => qu.Options)
                .FirstOrDefaultAsync(q => q.LessonId == lessonId);

            activeQuiz.Should().NotBeNull();
            activeQuiz!.Id.Should().Be(quizId);
            activeQuiz.Title.Should().Be("Updated Quiz");
            activeQuiz.PassingScorePercentage.Should().Be(85);
            activeQuiz.Questions.Should().HaveCount(2);

            var preservedQuestion = activeQuiz.Questions.First(q => q.Id == q1Id);
            preservedQuestion.QuestionText.Should().Be("Updated Question 1");
            preservedQuestion.Explanation.Should().Be("Updated Explanation 1");
            preservedQuestion.OrderIndex.Should().Be(1);
            preservedQuestion.Options.Should().HaveCount(2);
            preservedQuestion.Options.Should().ContainSingle(o => o.Id == q1Opt1Id && o.OptionText == "Updated Q1 Option A" && o.IsCorrect);
            preservedQuestion.Options.Should().ContainSingle(o => o.OptionText == "Added Q1 Option C" && !o.IsCorrect);

            var addedQuestion = activeQuiz.Questions.First(q => q.Id != q1Id);
            addedQuestion.QuestionText.Should().Be("Brand New Question 3");
            addedQuestion.OrderIndex.Should().Be(2);
            addedQuestion.Options.Should().HaveCount(2);

            // Soft-deleted option & question remain in DB with IsDeleted = true (not hard-deleted)
            var softDeletedOption = await assertDb.QuizOptions.IgnoreQueryFilters().FirstOrDefaultAsync(o => o.Id == q1Opt2Id);
            softDeletedOption.Should().NotBeNull();
            softDeletedOption!.IsDeleted.Should().BeTrue();
            softDeletedOption.DeletedAt.Should().NotBeNull();

            var softDeletedQuestion = await assertDb.QuizQuestions.IgnoreQueryFilters().FirstOrDefaultAsync(q => q.Id == q2Id);
            softDeletedQuestion.Should().NotBeNull();
            softDeletedQuestion!.IsDeleted.Should().BeTrue();
            softDeletedQuestion.DeletedAt.Should().NotBeNull();

            var softDeletedQ2Option = await assertDb.QuizOptions.IgnoreQueryFilters().FirstOrDefaultAsync(o => o.Id == q2Opt1Id);
            softDeletedQ2Option.Should().NotBeNull();
            softDeletedQ2Option!.IsDeleted.Should().BeTrue();

            // Attempt history stays completely intact
            var preservedAttempt = await assertDb.QuizAttempts.FirstOrDefaultAsync(a => a.Id == attemptId);
            preservedAttempt.Should().NotBeNull();
            preservedAttempt!.QuizId.Should().Be(quizId);
            preservedAttempt.ScorePercentage.Should().Be(100);
            preservedAttempt.Passed.Should().BeTrue();
        }
    }

    [Fact]
    public async Task UpdateFullCourseAsync_RemovingQuizSoftDeletesWithoutLosingAttempts_AndReAddingRestoresSlot()
    {
        // Arrange
        var dbName = $"C02_RemoveAndReaddQuiz_{Guid.NewGuid():N}";
        Guid instructorId;
        Guid categoryId;
        Guid courseId;
        Guid sectionId;
        Guid lessonId;
        Guid quizId;
        Guid oldQuestionId;
        Guid attemptId;

        await using (var setupDb = CreateInMemoryDbContext(dbName))
        {
            var instructor = new User
            {
                FullName = "Instructor Two",
                Email = "inst2_c02@totc.com",
                PasswordHash = "hash",
                Role = UserRole.Instructor
            };
            var student = new User
            {
                FullName = "Student Two",
                Email = "student2_c02@totc.com",
                PasswordHash = "hash",
                Role = UserRole.Student
            };
            var category = new Category { Name = "Design", Slug = "design" };
            var course = new Course
            {
                Title = "Design Course",
                InstructorId = instructor.Id,
                CategoryId = category.Id,
                ApprovalStatus = "Approved",
                IsPublished = true
            };
            var section = new Section { CourseId = course.Id, Title = "Sec 1", OrderIndex = 1 };
            var lesson = new Lesson { SectionId = section.Id, Title = "Lesson 1", LessonType = "Quiz", OrderIndex = 1 };
            var quiz = new Quiz { LessonId = lesson.Id, Title = "Initial Quiz", PassingScorePercentage = 70 };
            var question = new QuizQuestion
            {
                QuizId = quiz.Id,
                QuestionText = "Old Question",
                OrderIndex = 1,
                Options = new List<QuizOption>
                {
                    new() { OptionText = "A", IsCorrect = true },
                    new() { OptionText = "B", IsCorrect = false }
                }
            };
            quiz.Questions.Add(question);

            var attempt = new QuizAttempt
            {
                QuizId = quiz.Id,
                UserId = student.Id,
                ScorePercentage = 80,
                Passed = true
            };

            setupDb.Users.AddRange(instructor, student);
            setupDb.Categories.Add(category);
            setupDb.Courses.Add(course);
            setupDb.Sections.Add(section);
            setupDb.Lessons.Add(lesson);
            setupDb.Quizzes.Add(quiz);
            setupDb.QuizAttempts.Add(attempt);
            await setupDb.SaveChangesAsync();

            instructorId = instructor.Id;
            categoryId = category.Id;
            courseId = course.Id;
            sectionId = section.Id;
            lessonId = lesson.Id;
            quizId = quiz.Id;
            oldQuestionId = question.Id;
            attemptId = attempt.Id;
        }

        // Act 1: Remove quiz from lesson
        await using (var removeDb = CreateInMemoryDbContext(dbName))
        {
            var service = new InstructorCourseService(removeDb);
            await service.UpdateFullCourseAsync(courseId, instructorId, null, isAdmin: false, new UpdateFullCourseDto
            {
                Title = "Design Course",
                CategoryId = categoryId,
                Sections = new List<CreateFullSectionDto>
                {
                    new()
                    {
                        Id = sectionId,
                        Title = "Sec 1",
                        OrderIndex = 1,
                        Lessons = new List<CreateFullLessonDto>
                        {
                            new()
                            {
                                Id = lessonId,
                                Title = "Lesson 1",
                                LessonType = "Video",
                                OrderIndex = 1,
                                Quiz = null
                            }
                        }
                    }
                }
            });
        }

        // Assert 1: Quiz is soft-deleted and attempt history remains
        await using (var checkRemovedDb = CreateInMemoryDbContext(dbName))
        {
            var activeQuiz = await checkRemovedDb.Quizzes.FirstOrDefaultAsync(q => q.LessonId == lessonId);
            activeQuiz.Should().BeNull();

            var softDeletedQuiz = await checkRemovedDb.Quizzes.IgnoreQueryFilters().FirstOrDefaultAsync(q => q.Id == quizId);
            softDeletedQuiz.Should().NotBeNull();
            softDeletedQuiz!.IsDeleted.Should().BeTrue();
            softDeletedQuiz.DeletedAt.Should().NotBeNull();
            softDeletedQuiz.LessonId.Should().Be(lessonId);

            var softDeletedQuestion = await checkRemovedDb.QuizQuestions.IgnoreQueryFilters().FirstOrDefaultAsync(q => q.Id == oldQuestionId);
            softDeletedQuestion.Should().NotBeNull();
            softDeletedQuestion!.IsDeleted.Should().BeTrue();

            var attempt = await checkRemovedDb.QuizAttempts.FirstOrDefaultAsync(a => a.Id == attemptId);
            attempt.Should().NotBeNull();
            attempt!.QuizId.Should().Be(quizId);
        }

        // Act 2: Re-add a quiz to the same lesson later
        await using (var readdDb = CreateInMemoryDbContext(dbName))
        {
            var service = new InstructorCourseService(readdDb);
            await service.UpdateFullCourseAsync(courseId, instructorId, null, isAdmin: false, new UpdateFullCourseDto
            {
                Title = "Design Course",
                CategoryId = categoryId,
                Sections = new List<CreateFullSectionDto>
                {
                    new()
                    {
                        Id = sectionId,
                        Title = "Sec 1",
                        OrderIndex = 1,
                        Lessons = new List<CreateFullLessonDto>
                        {
                            new()
                            {
                                Id = lessonId,
                                Title = "Lesson 1",
                                LessonType = "Quiz",
                                OrderIndex = 1,
                                Quiz = new CreateLessonQuizDto
                                {
                                    Id = null,
                                    Title = "Re-added Quiz",
                                    PassingScorePercentage = 150, // Clamped to 100
                                    Questions = new List<CreateQuizQuestionDto>
                                    {
                                        new()
                                        {
                                            QuestionText = "Restored Slot Question",
                                            Options = new List<CreateQuizOptionDto>
                                            {
                                                new() { OptionText = "Right", IsCorrect = true },
                                                new() { OptionText = "Wrong", IsCorrect = false }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            });
        }

        // Assert 2: Same Quiz slot restored/reused cleanly, no duplicate row, attempt intact
        await using (var checkRestoredDb = CreateInMemoryDbContext(dbName))
        {
            var allQuizzesForLesson = await checkRestoredDb.Quizzes
                .IgnoreQueryFilters()
                .Where(q => q.LessonId == lessonId)
                .ToListAsync();

            allQuizzesForLesson.Should().ContainSingle();

            var restoredQuiz = await checkRestoredDb.Quizzes
                .Include(q => q.Questions)
                    .ThenInclude(qu => qu.Options)
                .FirstOrDefaultAsync(q => q.LessonId == lessonId);

            restoredQuiz.Should().NotBeNull();
            restoredQuiz!.Id.Should().Be(quizId);
            restoredQuiz.IsDeleted.Should().BeFalse();
            restoredQuiz.DeletedAt.Should().BeNull();
            restoredQuiz.Title.Should().Be("Re-added Quiz");
            restoredQuiz.PassingScorePercentage.Should().Be(100);
            restoredQuiz.Questions.Should().ContainSingle(q => q.QuestionText == "Restored Slot Question");

            var attempt = await checkRestoredDb.QuizAttempts.FirstOrDefaultAsync(a => a.Id == attemptId);
            attempt.Should().NotBeNull();
            attempt!.QuizId.Should().Be(quizId);
        }
    }

    [Fact]
    public async Task SaveChangesAsync_ConcurrentCourseUpdateWithStaleConcurrencyStamp_ThrowsDbUpdateConcurrencyException()
    {
        // Arrange
        var dbName = $"C09_CourseConcurrency_{Guid.NewGuid():N}";
        Guid courseId;

        await using (var setupDb = CreateInMemoryDbContext(dbName))
        {
            var instructor = new User
            {
                FullName = "Author",
                Email = "author_c09@totc.com",
                PasswordHash = "hash",
                Role = UserRole.Instructor
            };
            var category = new Category { Name = "Cloud", Slug = "cloud" };
            var course = new Course
            {
                Title = "Original Course Title",
                InstructorId = instructor.Id,
                CategoryId = category.Id,
                Price = 99m
            };

            setupDb.Users.Add(instructor);
            setupDb.Categories.Add(category);
            setupDb.Courses.Add(course);
            await setupDb.SaveChangesAsync();
            courseId = course.Id;
        }

        await using var db1 = CreateInMemoryDbContext(dbName);
        await using var db2 = CreateInMemoryDbContext(dbName);

        var course1 = await db1.Courses.FirstAsync(c => c.Id == courseId);
        var course2 = await db2.Courses.FirstAsync(c => c.Id == courseId);

        // Writer 2 commits first and rotates ConcurrencyStamp
        course2.Title = "Winning Concurrent Update";
        await db2.SaveChangesAsync();

        // Writer 1 holds stale ConcurrencyStamp and tries to overwrite
        course1.Title = "Stale Client Overwrite";
        var act = async () => await db1.SaveChangesAsync();

        // Assert: SaveChangesAsync propagates DbUpdateConcurrencyException instead of swallowing it
        await act.Should().ThrowAsync<DbUpdateConcurrencyException>();

        await using var assertDb = CreateInMemoryDbContext(dbName);
        var persisted = await assertDb.Courses.FirstAsync(c => c.Id == courseId);
        persisted.Title.Should().Be("Winning Concurrent Update");
    }

    [Fact]
    public async Task SaveChangesAsync_ConcurrentUserUpdateWithStaleConcurrencyStamp_ThrowsDbUpdateConcurrencyException()
    {
        // Arrange
        var dbName = $"C09_UserConcurrency_{Guid.NewGuid():N}";
        Guid userId;

        await using (var setupDb = CreateInMemoryDbContext(dbName))
        {
            var user = new User
            {
                FullName = "Initial Name",
                Email = "user_c09@totc.com",
                PasswordHash = "hash",
                Role = UserRole.Student
            };
            setupDb.Users.Add(user);
            await setupDb.SaveChangesAsync();
            userId = user.Id;
        }

        await using var db1 = CreateInMemoryDbContext(dbName);
        await using var db2 = CreateInMemoryDbContext(dbName);

        var user1 = await db1.Users.FirstAsync(u => u.Id == userId);
        var user2 = await db2.Users.FirstAsync(u => u.Id == userId);

        user2.FullName = "Updated By Session Two";
        await db2.SaveChangesAsync();

        user1.FullName = "Stale Overwrite By Session One";
        var act = async () => await db1.SaveChangesAsync();

        // Assert
        await act.Should().ThrowAsync<DbUpdateConcurrencyException>();

        await using var assertDb = CreateInMemoryDbContext(dbName);
        var persisted = await assertDb.Users.FirstAsync(u => u.Id == userId);
        persisted.FullName.Should().Be("Updated By Session Two");
    }
}
