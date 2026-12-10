using System.Text;
using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

public partial class AiAssistantService
{
    public async Task<StudentCourseProjectDto?> GetCourseProjectAsync(Guid userId, Guid courseId)
    {
        var project = await _context.StudentCourseProjects.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId && p.CourseId == courseId);

        if (project == null) return null;
        return new StudentCourseProjectDto
        {
            CourseId = project.CourseId,
            ProjectTitle = project.ProjectTitle,
            ProjectDescription = project.ProjectDescription,
            UpdatedAt = project.UpdatedAt ?? project.CreatedAt
        };
    }

    public async Task<List<SuggestedProjectIdeaDto>> SuggestCourseProjectsAsync(Guid userId, Guid courseId)
    {
        var course = await _context.Courses.AsNoTracking()
            .Include(c => c.Sections)
                .ThenInclude(s => s.Lessons)
            .FirstOrDefaultAsync(c => c.Id == courseId);
        if (course == null) throw new KeyNotFoundException("კურსი ვერ მოიძებნა.");

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        var syllabus = string.Join("\n", course.Sections
            .OrderBy(s => s.OrderIndex)
            .Select(s => $"- {s.Title}: " + string.Join(", ", s.Lessons.OrderBy(l => l.OrderIndex).Select(l => l.Title))));

        var prompt =
            $"კურსი: {course.Title} ({course.Level})\n" +
            $"აღწერა: {course.Description}\n" +
            $"სილაბუსი:\n{syllabus}\n\n" +
            "შემოთავაზე 4 განსხვავებული, თანამედროვე და სტუდენტისთვის საინტერესო სრული კურსის პრაქტიკული პროექტის იდეა ქართულ ენაზე, რომელსაც სტუდენტი ნაბიჯ-ნაბიჯ ააწყობს მთელი კურსის გავლისას (ყოველი ახალი გაკვეთილი ამ პროექტს ახალ ფუნქციონალს დაამატებს).\n" +
            "მნიშვნელოვანია: მოერიდე ბანალურ Todo/საყიდლების სიის აპებს და ნუ შეზღუდავ პროექტის აღწერას მხოლოდ ერთი კონკრეტული ოპერატორით — აღწერე საინტერესო, რეალური საბოლოო პროდუქტი (მაგ. მუსიკალური, ელ-კომერციის, ტურიზმის, სმარტ-ჰოუმის, ფინტექის ან კურსის სფეროზე მორგებული).\n" +
            "დააბრუნე მხოლოდ JSON მასივი ფორმატით: [{\"title\":\"...\",\"description\":\"...\",\"difficulty\":\"საშუალო\"}]";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, DefaultSystemPrompt, contents, responseMimeType: "application/json", maxOutputTokens: 1500);
        await LogUsageAsync(userId, courseId, null, "SuggestProjects", config.Model, pt, ct);

        var ideas = ParseJsonPayload<List<SuggestedProjectIdeaDto>>(jsonText);
        if (ideas == null || ideas.Count == 0)
        {
            throw new InvalidOperationException("AI-მ პროექტის იდეების დაგენერირება ვერ შეძლო.");
        }

        return ideas.Take(5).ToList();
    }

    public async Task<StudentCourseProjectDto> SaveCourseProjectAsync(Guid userId, Guid courseId, SaveStudentCourseProjectDto dto)
    {
        var title = dto.ProjectTitle?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("პროექტის დასახელება სავალდებულოა.");
        if (title.Length > 200)
            throw new ArgumentException("პროექტის დასახელება არ უნდა აღემატებოდეს 200 სიმბოლოს.");

        var courseExists = await _context.Courses.AsNoTracking().AnyAsync(c => c.Id == courseId);
        if (!courseExists) throw new KeyNotFoundException("კურსი ვერ მოიძებნა.");

        await EnsureUserCanReadLessonAiAsync(userId, courseId);

        var existing = await _context.StudentCourseProjects
            .FirstOrDefaultAsync(p => p.UserId == userId && p.CourseId == courseId);

        if (existing == null)
        {
            existing = new StudentCourseProject
            {
                UserId = userId,
                CourseId = courseId,
                ProjectTitle = title,
                ProjectDescription = (dto.ProjectDescription ?? string.Empty).Trim(),
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _context.StudentCourseProjects.Add(existing);
        }
        else
        {
            existing.ProjectTitle = title;
            existing.ProjectDescription = (dto.ProjectDescription ?? string.Empty).Trim();
            existing.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();

        return new StudentCourseProjectDto
        {
            CourseId = existing.CourseId,
            ProjectTitle = existing.ProjectTitle,
            ProjectDescription = existing.ProjectDescription,
            UpdatedAt = existing.UpdatedAt ?? existing.CreatedAt
        };
    }

    public async Task<StudentLessonTaskDto?> GetLessonTaskAsync(Guid userId, Guid lessonId)
    {
        var task = await _context.StudentLessonTasks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);
        return task == null ? null : MapTaskDto(task);
    }

    public async Task<StudentLessonTaskDto> GenerateLessonTaskAsync(Guid userId, Guid lessonId)
    {
        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null || lesson.Section == null)
            throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section.CourseId;

        var existingSubmittedTask = await _context.StudentLessonTasks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);
        if (existingSubmittedTask != null &&
            (existingSubmittedTask.IsCompleted
             || !string.IsNullOrWhiteSpace(existingSubmittedTask.StudentSubmission)
             || !string.IsNullOrWhiteSpace(existingSubmittedTask.AiFeedback)))
        {
            throw new InvalidOperationException("ეს დავალება უკვე ჩაბარებული და შეფასებულია — ხელახლა ატვირთვა და შეცვლა დახურულია.");
        }

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        // Ensure cached video analysis (with extracted transcript) exists
        var analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lessonId);
        if (analysis == null || (string.IsNullOrWhiteSpace(analysis.TranscriptText) && !string.IsNullOrWhiteSpace(lesson.VideoUrl)))
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto { ForceRefresh = analysis != null });
            analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lessonId);
        }

        var project = await _context.StudentCourseProjects.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId && p.CourseId == courseId);

        var projectTitle = project?.ProjectTitle ?? "პერსონალური სასწავლო პროექტი";
        var projectDesc = project?.ProjectDescription ?? "პრაქტიკული აპლიკაცია ვიდეოს თემებზე დაყრდნობით";

        var previousTasks = await _context.StudentLessonTasks
            .AsNoTracking()
            .Include(t => t.Lesson)
                .ThenInclude(l => l!.Section)
            .Where(t => t.UserId == userId
                && t.LessonId != lessonId
                && t.Lesson != null
                && t.Lesson.Section != null
                && t.Lesson.Section.CourseId == courseId)
            .OrderBy(t => t.Lesson!.Section!.OrderIndex)
            .ThenBy(t => t.Lesson!.OrderIndex)
            .Select(t => new { LessonTitle = t.Lesson!.Title, t.TaskTitle, t.TaskInstructions, t.IsCompleted })
            .ToListAsync();

        var continuityBlock = previousTasks.Count > 0
            ? "წინა გაკვეთილებზე ამავე პროექტზე უკვე გაცემული ეტაპები (ახალი დავალება უნდა იყოს ამავე პროექტის, საქაღალდისა და ფაილების ლოგიკური გაგრძელება და განვითარება, და არა თავიდან დაწყება):\n" +
              string.Join("\n", previousTasks.Select((t, i) =>
              {
                  var snippet = string.IsNullOrWhiteSpace(t.TaskInstructions)
                      ? string.Empty
                      : " — " + t.TaskInstructions.Replace("\r", " ").Replace("\n", " ").Trim();
                  if (snippet.Length > 220) snippet = snippet[..220] + "...";
                  return $"{i + 1}. [{t.LessonTitle}] {t.TaskTitle} ({(t.IsCompleted ? "შესრულებულია" : "მიმდინარე")}){snippet}";
              })) +
              "\n\n"
            : string.Empty;

        var savedTranscript = CondenseTranscriptForAnalysisPrompt(await ReadTranscriptFromFileOrDbAsync(analysis, maxChars: null), 22000);
        var isVideoAnalyzed = analysis != null && IsRealVideoSourceType(analysis.SourceType);
        var sourceDesc = isVideoAnalyzed
            ? $"მიმდინარე გაკვეთილი: {lesson.Title}\n\n" +
              $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{savedTranscript}\n\n" +
              $"ვიდეოს შეჯამება: {analysis!.Summary}\n" +
              $"ვიდეოში ნაჩვენები/გაჟღერებული თემები: {analysis.TopicsAndKeyPoints}\n" +
              $"მთავარი კონცეფცია: {analysis.PracticeConcept}"
            : $"კურსი: {lesson.Section.Course?.Title}\n" +
              $"გაკვეთილი: {lesson.Title}\n" +
              $"ტრანსკრიპტი/მასალა: {savedTranscript}\n" +
              $"შეჯამება: {analysis?.Summary}\n" +
              $"თემები: {analysis?.TopicsAndKeyPoints}\n" +
              $"კონცეფცია: {analysis?.PracticeConcept}";

        var prompt =
            $"{sourceDesc}\n\n" +
            $"სტუდენტის არჩეული გრძელვადიანი პროექტი: {projectTitle}\n" +
            $"პროექტის აღწერა: {projectDesc}\n\n" +
            $"{continuityBlock}" +
            "შექმენი კონკრეტული, შესრულებადი პრაქტიკული დავალება გამართულ ქართულ ენაზე შემდეგი მკაცრი წესებით:\n" +
            "1. მკაცრი თემატური საზღვრები და პროექტის ევოლუცია: მთავარი დავალება ააგე **უშუალოდ ამ ახალი ვიდეოს თემასა და ტექნიკაზე** (თუნდაც პროექტის საწყის აღწერაში ძველი გაკვეთილის თემა იყოს ნახსენები — ახლა ისწავლე რაც ამ ვიდეოშია, და სწორედ ეგ ახალი შესაძლებლობა დაამატე შენს პროექტს!). არ გადაახტე ისეთ ტექნოლოგიებზე, რაც არც ამ ვიდეოში ყოფილა და არც წინა გაკვეთილებში.\n" +
            "2. უწყვეტი პროექტის განვითარება (Continuity): თუ ზემოთ მოცემულია წინა გაკვეთილების ეტაპები, აუცილებლად გააგრძელე და განავითარე **იგივე პროექტი, იგივე საქაღალდე და უკვე შექმნილი ფაილები** (ახალი ფუნქციონალით ამ ვიდეოს მიხედვით), რათა გაკვეთილების გავლისას სტუდენტმა საბოლოოდ ერთიანი, რეალური და დასრულებული პროექტი ააწყოს.\n" +
            "3. პროფესიონალური დასახელებები: ნუ დააკოპირებ ბრმად ვიდეოში ნახსენებ სადემონსტრაციო სახელებს — საქაღალდისა და ფაილების სახელები (თუ პროგრამირებაა) იყოს სუფთა ინგლისურად kebab-case სტილში და არა Georglish-ით; ხილული ტექსტი და კონცეფცია კი სტუდენტის არჩეულ პროექტს მოარგე ქართულად.\n" +
            "4. მკაფიო ნაბიჯები (1, 2, 3...) და შემოწმების ფორმატი: დაწერე კონკრეტული, საინტერესო ნაბიჯები ზუსტი თანმიმდევრობით და ბოლოს უთხარი სტუდენტს, რა ჩასვას ქვედა ველში შესამოწმებლად (კოდი, გადაწყვეტილება ან ტექსტური აღწერა — არ მოითხოვო სქრინშოტი).\n" +
            "დააბრუნე JSON: {\"taskTitle\":\"...\",\"taskInstructions\":\"ნაბიჯ-ნაბიჯ ინსტრუქცია ქართულად (1, 2, 3... პუნქტებად + რა კოდი/ტექსტი ჩასვას შესამოწმებლად)\"}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, DefaultSystemPrompt, contents, responseMimeType: "application/json", maxOutputTokens: 1600);
        await LogUsageAsync(userId, courseId, lessonId, "GenerateTask", config.Model, pt, ct);

        var parsed = ParseJsonPayload<GeneratedTaskJsonPayload>(jsonText) ?? new GeneratedTaskJsonPayload
        {
            TaskTitle = $"დავალება: {lesson.Title} ({projectTitle})",
            TaskInstructions = jsonText
        };

        var existing = await _context.StudentLessonTasks
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);

        if (existing == null)
        {
            existing = new StudentLessonTask
            {
                UserId = userId,
                LessonId = lessonId,
                ProjectTitleSnapshot = projectTitle,
                TaskTitle = (parsed.TaskTitle ?? lesson.Title).Trim(),
                TaskInstructions = (parsed.TaskInstructions ?? string.Empty).Trim(),
                IsCompleted = false,
                CreatedAt = DateTime.UtcNow
            };
            _context.StudentLessonTasks.Add(existing);
        }
        else
        {
            existing.ProjectTitleSnapshot = projectTitle;
            existing.TaskTitle = (parsed.TaskTitle ?? lesson.Title).Trim();
            existing.TaskInstructions = (parsed.TaskInstructions ?? string.Empty).Trim();
            existing.StudentSubmission = null;
            existing.AiFeedback = null;
            existing.ScoreOutOf10 = null;
            existing.AiImprovementSuggestions = null;
            existing.IsCompleted = false;
            existing.CompletedAt = null;
            existing.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        return MapTaskDto(existing);
    }

    public async Task<StudentLessonTaskDto> SubmitLessonTaskAsync(Guid userId, Guid lessonId, SubmitLessonTaskDto dto)
    {
        var submission = dto.Submission?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(submission))
            throw new ArgumentException("გთხოვთ შეიყვანოთ თქვენი პასუხი ან კოდი.");
        if (submission.Length > 8000)
            throw new ArgumentException("ნამუშევარი არ უნდა აღემატებოდეს 8000 სიმბოლოს.");

        var task = await _context.StudentLessonTasks
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);
        if (task == null)
            throw new KeyNotFoundException("ჯერ დააგენერირეთ გაკვეთილის დავალება.");

        // Single-submission lock: prevent second upload / re-grading once submitted & graded
        if (task.IsCompleted
            || !string.IsNullOrWhiteSpace(task.StudentSubmission)
            || !string.IsNullOrWhiteSpace(task.AiFeedback))
        {
            throw new InvalidOperationException("ეს დავალება უკვე ჩაბარებული და შეფასებულია — მეორედ ატვირთვა შეზღუდულია.");
        }

        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        var courseId = lesson?.Section?.CourseId;
        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);
        var contextBlock = await BuildCourseLessonContextAsync(courseId, lessonId, userId, includeStudentProject: true);

        var prompt =
            $"დავალება ({task.ProjectTitleSnapshot}): {task.TaskTitle}\n" +
            $"ინსტრუქცია:\n{task.TaskInstructions}\n\n" +
            $"სტუდენტის წარმოდგენილი ნამუშევარი:\n{submission}\n\n" +
            "შეაფასე სტუდენტის ნამუშევარი ობიექტურად, მეგობრულად და კონსტრუქციულად ქართულ ენაზე:\n" +
            "1) score (მთელი რიცხვი 1-დან 10-მდე):\n" +
            "   - 9–10: ყველა მოთხოვნილი პუნქტი ზუსტად, სუფთად და სრულად არის შესრულებული.\n" +
            "   - 7–8: ძირითადი ნაწილი კარგია, მაგრამ მცირე დეტალი, პუნქტი ან სისუფთავე აკლია.\n" +
            "   - 5–6: ნაწილობრივ სწორია, მაგრამ მნიშვნელოვანი ნაბიჯები ან ლოგიკა გამორჩენილია.\n" +
            "   - 1–4: დავალების მოთხოვნებს არ პასუხობს ან სერიოზული შეცდომებია.\n" +
            "2) passed: true თუ score >= 6, წინააღმდეგ შემთხვევაში false.\n" +
            "3) feedback: 2–3 წინადადებით კონკრეტული შეფასება — რა გააკეთა სტუდენტმა კარგად და როგორ პასუხობს დავალებას.\n" +
            "4) improvementSuggestions: აუცილებლად ჩამოაყალიბე „რა იქნებოდა უფრო კარგი“ — 2–3 კონკრეტული, პრაქტიკული რჩევა (რა დეტალის დამატება, კოდის/სტრუქტურის დახვეწა, edge-case-ის გათვალისწინება ან უკეთესი მიდგომა გახდიდა ნამუშევარს უფრო პროფესიონალურს; მაქსიმალური ქულის შემთხვევაშიც კი მიეცი 1 სასარგებლო შემდეგი დონის რჩევა).\n" +
            "დააბრუნე მხოლოდ JSON: {\"passed\": true, \"score\": 8, \"feedback\": \"...\", \"improvementSuggestions\": \"...\"}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, BuildSystemInstruction(config.SystemPrompt, contextBlock), contents, responseMimeType: "application/json", maxOutputTokens: 1800);
        await LogUsageAsync(userId, courseId, lessonId, "SubmitTask", config.Model, pt, ct);

        var parsed = ParseJsonPayload<TaskReviewJsonPayload>(jsonText) ?? new TaskReviewJsonPayload
        {
            Passed = true,
            Score = 8,
            Feedback = jsonText
        };

        var normalizedScore = parsed.Score.HasValue
            ? Math.Clamp(parsed.Score.Value, 1, 10)
            : (parsed.Passed ? 8 : 4);
        var passed = parsed.Score.HasValue ? normalizedScore >= 6 : parsed.Passed;

        task.StudentSubmission = submission;
        task.AiFeedback = (parsed.Feedback ?? string.Empty).Trim();
        task.ScoreOutOf10 = normalizedScore;
        task.AiImprovementSuggestions = string.IsNullOrWhiteSpace(parsed.ImprovementSuggestions)
            ? null
            : parsed.ImprovementSuggestions.Trim();
        task.IsCompleted = passed;
        task.CompletedAt = passed ? DateTime.UtcNow : null;
        task.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return MapTaskDto(task);
    }

    public async Task<GeneratedLessonQuizDto> GenerateLessonQuizAsync(Guid userId, Guid? lessonId, GenerateQuizRequestDto dto)
    {
        var count = Math.Clamp(dto.QuestionCount, 2, 30);
        Guid? courseId = null;
        string lessonTitle = string.IsNullOrWhiteSpace(dto.FallbackTitle) ? "გაკვეთილის ტესტი" : dto.FallbackTitle.Trim();
        string contextSummary = dto.FallbackContentText?.Trim() ?? string.Empty;
        string? resolvedTranscript = LooksLikeRealTranscript(contextSummary) ? contextSummary : null;

        if (lessonId.HasValue && lessonId.Value != Guid.Empty)
        {
            var lesson = await _context.Lessons.AsNoTracking()
                .Include(l => l.Section)
                    .ThenInclude(s => s!.Course)
                .FirstOrDefaultAsync(l => l.Id == lessonId.Value);

            if (lesson != null)
            {
                courseId = lesson.Section?.CourseId;
                lessonTitle = string.IsNullOrWhiteSpace(dto.FallbackTitle) ? lesson.Title : dto.FallbackTitle.Trim();
                var effectiveVideoUrl = !string.IsNullOrWhiteSpace(dto.FallbackVideoUrl)
                    ? dto.FallbackVideoUrl.Trim()
                    : (lesson.VideoUrl ?? string.Empty).Trim();

                var analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lesson.Id);
                var existingTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
                var analysisCoversVideo = analysis != null &&
                    (string.IsNullOrWhiteSpace(effectiveVideoUrl) ||
                     string.Equals(analysis.AnalyzedVideoUrl, effectiveVideoUrl, StringComparison.OrdinalIgnoreCase));

                if ((!analysisCoversVideo || string.IsNullOrWhiteSpace(existingTranscript))
                    && !LooksLikeRealTranscript(dto.FallbackContentText)
                    && !string.IsNullOrWhiteSpace(effectiveVideoUrl))
                {
                    await AnalyzeLessonVideoAsync(userId, lesson.Id, new AnalyzeLessonVideoRequestDto
                    {
                        ForceRefresh = analysis != null,
                        VideoUrl = effectiveVideoUrl,
                        LessonTitle = lessonTitle,
                        DurationMinutes = lesson.DurationMinutes
                    });
                    analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lesson.Id);
                    existingTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
                }

                var transcriptForQuiz = !string.IsNullOrWhiteSpace(existingTranscript)
                    ? existingTranscript
                    : (dto.FallbackContentText?.Trim() ?? string.Empty);
                resolvedTranscript = LooksLikeRealTranscript(transcriptForQuiz) ? transcriptForQuiz : null;

                var condensedTranscript = CondenseTranscriptForAnalysisPrompt(transcriptForQuiz, 22000);
                var isVideoAnalyzed = analysis != null && IsRealVideoSourceType(analysis.SourceType);
                contextSummary = isVideoAnalyzed
                    ? $"კურსი: {lesson.Section?.Course?.Title}\n" +
                      $"გაკვეთილი: {lessonTitle}\n" +
                      (!string.IsNullOrWhiteSpace(lesson.ContentText) ? $"ლექტორის აღწერა: {lesson.ContentText}\n\n" : "\n") +
                      $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{condensedTranscript}\n\n" +
                      $"ვიდეოს შეჯამება:\n{analysis!.Summary}\n\n" +
                      $"თემები და დეტალები:\n{analysis.TopicsAndKeyPoints}\n\n" +
                      (!string.IsNullOrWhiteSpace(analysis.PracticeConcept) ? $"მთავარი კონცეფცია: {analysis.PracticeConcept}" : string.Empty)
                    : $"კურსი: {lesson.Section?.Course?.Title}\n" +
                      $"გაკვეთილი: {lessonTitle}\n" +
                      $"ტრანსკრიპტი/ტექსტი:\n{condensedTranscript}\n\n" +
                      $"ვიდეოს ანალიზი: {analysis?.Summary}\n" +
                      $"თემები და პუნქტები: {analysis?.TopicsAndKeyPoints}\n" +
                      $"დამატებითი მასალა: {lesson.ContentText}";
            }
        }
        else if (!LooksLikeRealTranscript(dto.FallbackContentText) && !string.IsNullOrWhiteSpace(dto.FallbackVideoUrl))
        {
            var draftAnalysis = await AnalyzeVideoUrlAsync(userId, new ExtractVideoUrlRequestDto
            {
                VideoUrl = dto.FallbackVideoUrl.Trim(),
                LessonTitle = lessonTitle,
                DurationMinutes = 10
            });
            resolvedTranscript = draftAnalysis.TranscriptText;
            var condensedDraftTranscript = CondenseTranscriptForAnalysisPrompt(draftAnalysis.TranscriptText, 22000);
            contextSummary =
                $"გაკვეთილი: {lessonTitle}\n" +
                (!string.IsNullOrWhiteSpace(dto.FallbackContentText) ? $"ლექტორის აღწერა: {dto.FallbackContentText.Trim()}\n\n" : "\n") +
                $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{condensedDraftTranscript}\n\n" +
                $"ვიდეოს შეჯამება:\n{draftAnalysis.Summary}\n\n" +
                $"თემები და დეტალები:\n{draftAnalysis.TopicsAndKeyPoints}";
        }
        else if (!string.IsNullOrWhiteSpace(contextSummary))
        {
            contextSummary =
                $"გაკვეთილი: {lessonTitle}\n\n" +
                $"ვიდეოს ტრანსკრიპტი / შინაარსი:\n{CondenseTranscriptForAnalysisPrompt(contextSummary, 22000)}";
        }

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        if (string.IsNullOrWhiteSpace(contextSummary))
        {
            contextSummary = $"გაკვეთილის თემა: {lessonTitle}.";
        }

        var prompt = BuildQuizGenerationPrompt(contextSummary, count, forExamBank: false);

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, QuizAuthorSystemPrompt, contents, responseMimeType: "application/json", maxOutputTokens: 3200);
        await LogUsageAsync(userId, courseId, lessonId, "GenerateQuiz", config.Model, pt, ct);

        var parsed = ParseJsonPayload<GeneratedQuizJsonPayload>(jsonText);
        if (parsed == null || parsed.Questions == null || parsed.Questions.Count == 0)
            throw new InvalidOperationException("AI-მ ტესტის კითხვების გენერირება ვერ შეძლო.");

        var normalizedQuestions = parsed.Questions
            .Where(q => !string.IsNullOrWhiteSpace(q.QuestionText) && q.Options != null && q.Options.Count >= 2)
            .Select(q => new GeneratedQuizQuestionDto
            {
                QuestionText = SanitizeQuizQuestionText(q.QuestionText),
                Options = q.Options.Take(4).Select(SanitizeQuizOptionText).ToList(),
                CorrectIndex = Math.Clamp(q.CorrectIndex, 0, Math.Min(3, q.Options.Count - 1)),
                Explanation = SanitizeQuizOptionText(q.Explanation ?? string.Empty)
            })
            .ToList();

        return new GeneratedLessonQuizDto
        {
            LessonId = lessonId ?? Guid.Empty,
            Title = string.IsNullOrWhiteSpace(parsed.Title) ? $"AI ტესტი: {lessonTitle}" : parsed.Title.Trim(),
            TranscriptText = resolvedTranscript,
            Questions = normalizedQuestions
        };
    }

    private const string QuizAuthorSystemPrompt =
        "შენ ხარ საერთაშორისო სასერტიფიკაციო გამოცდების (AWS, Coursera, Google) დონის მეთოდისტი და ტესტების ავტორი. " +
        "ქმნი მხოლოდ თვითკმარ, აკადემიურად გამართულ, კონცეპტუალურ და პრაქტიკულ კითხვებს მოცემული თემატიკის ფარგლებში. " +
        "კატეგორიულად გეკრძალება კითხვის ან პასუხის ტექსტში ვიდეოზე, ლექციაზე ან ლექტორზე მინიშნება („ვიდეოს მიხედვით“, „ამ ლექციაში“, „ლექტორის თქმით“). " +
        "უპასუხე უშეცდომო, გამართული, ბუნებრივი ქართული მართლწერით.";

    public static string SanitizeQuizQuestionText(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var text = System.Text.RegularExpressions.Regex.Replace(raw.Trim(), @"\s+", " ");
        text = System.Text.RegularExpressions.Regex.Replace(
            text,
            @"(?:,\s*|\s+)(?:ამ\s+)?(?:ვიდეოს|ლექციის|გაკვეთილის|ლექტორის|ავტორის)\s+(?:მიხედვით|თქმით|თანახმად)(?=\s*\??$)",
            string.Empty,
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        text = System.Text.RegularExpressions.Regex.Replace(
            text,
            @"^(?:ამ\s+)?(?:ვიდეოს|ლექციის|გაკვეთილის|ლექტორის|ავტორის)\s+(?:მიხედვით|თქმით|თანახმად)[,:\s]+",
            string.Empty,
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        text = System.Text.RegularExpressions.Regex.Replace(text, @"\s+\?", "?");
        text = text.Trim();
        if (text.Length > 0 && char.IsAsciiLetterLower(text[0]))
            text = char.ToUpperInvariant(text[0]) + text[1..];
        return text;
    }

    public static string SanitizeQuizOptionText(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        return System.Text.RegularExpressions.Regex.Replace(raw.Trim(), @"\s+", " ");
    }

    private static string BuildQuizGenerationPrompt(string contextSummary, int count, bool forExamBank)
    {
        var examNote = forExamBank
            ? "კითხვები იყოს თემატურად მრავალფეროვანი, რათა გამოცდაზე შემთხვევითად შერჩეული 15 კითხვა სრულად ამოწმებდეს გაკვეთილის ყველა მთავარ კონცეფციას.\n"
            : string.Empty;

        return
            $"{contextSummary}\n\n" +
            $"დავალება: შეადგინე ზუსტად {count} სასერტიფიკაციო დონის Multiple Choice კითხვა ქართულ ენაზე, რომელიც ამოწმებს ზემოთ მოცემულ მასალაში განხილული ცოდნის რეალურ გააზრებასა და პრაქტიკულ გამოყენებას.\n" +
            examNote +
            "მკაცრი სასერტიფიკაციო წესები (დარღვევა დაუშვებელია):\n" +
            "1. თვითკმარი, პროფესიონალური ფორმულირება (მეტა-ფრაზების სრული აკრძალვა):\n" +
            "   - კატეგორიულად აკრძალულია კითხვაში ან პასუხებში სიტყვები: „ვიდეოს მიხედვით“, „ამ ვიდეოში“, „ლექციის მიხედვით“, „ამ გაკვეთილში“, „ლექტორის თქმით“, „ავტორმა აჩვენა“, „კადრში ჩანს“.\n" +
            "   - ყოველი კითხვა უნდა იყოს სრულად დამოუკიდებელი (standalone) და ცალსახად შეფასებადი საგნობრივი ცოდნით — ისე, თითქოს ოფიციალურ საერთაშორისო გამოცდაზეა დასმული.\n" +
            "   - ❌ აკრძალული მაგალითი: „საიდან იწყება პროექტის შექმნა ვიდეოს მიხედვით?“ ან „რა თემაზე ვისაუბრეთ ამ ლექციაში?“\n" +
            "   - ✅ სწორი სტილი: კონკრეტული კონცეპტუალური, ლოგიკური ან სცენარული კითხვა („რომელი მიდგომა უზრუნველყოფს X-ს?“, „რა შედეგს დააბრუნებს მოცემული კოდი?“, „რა იწვევს Y პრობლემას და როგორ სწორდება?“).\n" +
            "2. შინაარსობრივი ჩარჩო: დარჩი მხოლოდ ზემოთ მოცემულ მასალაში განხილული კონცეფციების, ინსტრუმენტებისა და თემების ფარგლებში — ნუ შემოიტან ისეთ მოწინავე თემებს, რაც ამ მასალაში საერთოდ არ ყოფილა.\n" +
            "3. პრაქტიკული და კონცეპტუალური სიღრმე (Bloom — გააზრება, გამოყენება, ანალიზი):\n" +
            "   - ტექნიკურ/პროგრამირების თემებზე: დასვი კონკრეტული მცირე ამოცანები, კოდის/გამოსახულების შედეგის გამოცნობა, შეცდომის (bug) პოვნა, ოპერატორების/მეთოდების განსხვავება და edge-case სცენარები.\n" +
            "   - დიზაინის, ბიზნესის ან ზოგად თემებზე: დასვი რეალური სამუშაო ქეისები, პრინციპების სწორი გამოყენება, საუკეთესო პრაქტიკისა და ტიპური შეცდომის გარჩევა.\n" +
            "4. ოთხივე სავარაუდო პასუხი (options) უნდა იყოს მაღალი კლასის:\n" +
            "   - აკრძალულია აბსურდული, არასერიოზული ან აშკარად მოსაშორებელი ვარიანტები (მაგ: „ინტერნეტიდან კოდის კოპირება“, „არაფრის გაკეთება“, „ყველა ზემოთ ჩამოთვლილი“, „არცერთი“).\n" +
            "   - ოთხივე ვარიანტი უნდა იყოს სერიოზული, პროფესიონალური, დაახლოებით ერთნაირი სიგრძისა და დამაჯერებელი დისტრაქტორებით.\n" +
            "   - გადაანაწილე `correctIndex` (0, 1, 2, 3) თანაბრად სხვადასხვა კითხვაზე.\n" +
            "5. უშეცდომო ქართული მართლწერა და სფეისები: გადაამოწმე, რომ არცერთ სიტყვაში არ იყოს გამოტოვებული ინტერვალი (სფეისი) ან გრამატიკული ხარვეზი.\n" +
            "6. explanation: 1-2 მოკლე, გამართული ქართული წინადადებით ახსენი რატომაა სწორი არჩეული პასუხი და რატომ ცდება ალტერნატივა (მეტა-ფრაზების გარეშე).\n\n" +
            "დააბრუნე მხოლოდ JSON: {\"title\":\"...\",\"questions\":[{\"questionText\":\"...\",\"options\":[\"...\",\"...\",\"...\",\"...\"],\"correctIndex\":1,\"explanation\":\"...\"}]}";
    }

    public async Task EnsureLessonQuizBankAsync(Guid lessonId, Guid userId)
    {
        var lesson = await _context.Lessons
            .Include(l => l.Section)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null || string.Equals(lesson.LessonType, "Quiz", StringComparison.OrdinalIgnoreCase))
            return;

        var hasQuizQuestions = await _context.Quizzes
            .AsNoTracking()
            .Where(q => q.LessonId == lessonId)
            .SelectMany(q => q.Questions)
            .AnyAsync();

        if (hasQuizQuestions)
            return;

        var config = await LoadInternalConfigAsync();
        var apiKey = ResolveApiKey(config);
        if (!config.IsEnabled || string.IsNullOrWhiteSpace(apiKey))
            return;

        var analysis = await _context.LessonAiAnalyses
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);

        if (analysis != null && !string.IsNullOrWhiteSpace(analysis.TranscriptText))
        {
            await EnsureAutoLessonQuizBankAsync(
                lesson,
                analysis.TranscriptText,
                analysis.Summary,
                analysis.TopicsAndKeyPoints,
                apiKey,
                config.Model,
                userId);
            return;
        }

        if (!string.IsNullOrWhiteSpace(lesson.VideoUrl))
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto());
        }
    }

    public async Task<List<CourseSearchResultDto>> SearchCourseContentAsync(Guid userId, Guid courseId, string query)
    {
        var trimmed = (query ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
            return new List<CourseSearchResultDto>();

        var hasAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        if (!hasAccess)
            throw new UnauthorizedAccessException("ამ კურსზე წვდომა არ გაქვთ.");

        var lessons = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .Where(l => l.Section != null && l.Section.CourseId == courseId)
            .OrderBy(l => l.Section!.OrderIndex)
            .ThenBy(l => l.OrderIndex)
            .Select(l => new
            {
                l.Id,
                l.Title,
                l.VideoUrl,
                l.ContentText,
                SectionTitle = l.Section != null ? l.Section.Title : string.Empty
            })
            .ToListAsync();

        var lessonIds = lessons.Select(l => l.Id).ToList();
        var analysesByLesson = await _context.LessonAiAnalyses.AsNoTracking()
            .Where(a => lessonIds.Contains(a.LessonId))
            .ToDictionaryAsync(a => a.LessonId);

        var scoredResults = new List<(int Score, CourseSearchResultDto Dto)>();
        var timestampRegex = new System.Text.RegularExpressions.Regex(
            @"(?:\[|\(|^)(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\]|\)|(?=\s|$|-))");

        var normalizedQuery = NormalizeSearchText(trimmed);
        var queryTokens = TokenizeSearchText(normalizedQuery);

        // Check if user directly searched a timestamp like "19:29" or "01:19:29"
        int? querySeconds = null;
        var qTsMatch = timestampRegex.Match(trimmed);
        if (qTsMatch.Success && trimmed.Length <= 12)
        {
            var qHrs = qTsMatch.Groups[1].Success ? int.Parse(qTsMatch.Groups[1].Value) : 0;
            var qMins = int.Parse(qTsMatch.Groups[2].Value);
            var qSecs = int.Parse(qTsMatch.Groups[3].Value);
            querySeconds = (qHrs * 3600) + (qMins * 60) + qSecs;
        }

        foreach (var lesson in lessons)
        {
            analysesByLesson.TryGetValue(lesson.Id, out var analysis);
            var hasRealVideo = !string.IsNullOrWhiteSpace(lesson.VideoUrl);

            if (analysis != null && hasRealVideo)
            {
                if (!string.IsNullOrWhiteSpace(analysis.KeyTimestampsJson))
                {
                    try
                    {
                        var moments = JsonSerializer.Deserialize<List<VideoKeyTimestampDto>>(analysis.KeyTimestampsJson, JsonOptions) ?? new();
                        foreach (var m in moments)
                        {
                            var combinedMoment = $"{m.Title} {m.Note} {m.Timestamp}";
                            var momentScore = ComputeSearchMatchScore(combinedMoment, normalizedQuery, queryTokens);
                            if (momentScore == 0 && querySeconds.HasValue && Math.Abs(m.Seconds - querySeconds.Value) <= 15)
                                momentScore = 90;

                            if (momentScore > 0)
                            {
                                scoredResults.Add((momentScore + 25, new CourseSearchResultDto
                                {
                                    LessonId = lesson.Id,
                                    LessonTitle = lesson.Title,
                                    SectionTitle = lesson.SectionTitle,
                                    MatchType = "moment",
                                    Snippet = string.IsNullOrWhiteSpace(m.Note) ? (m.Title ?? string.Empty) : $"{m.Title} — {m.Note}",
                                    TimestampLabel = m.Timestamp,
                                    Seconds = m.Seconds
                                }));
                            }
                        }
                    }
                    catch { /* ignore malformed json */ }
                }

                // Read the FULL transcript (no 8000-char truncation) so 1-3h lectures are 100% searchable
                var transcript = await ReadTranscriptFromFileOrDbAsync(analysis, maxChars: null);
                if (!string.IsNullOrWhiteSpace(transcript))
                {
                    var lines = transcript.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                    var transcriptMatches = 0;
                    int? lastSeconds = null;
                    string? lastTsLabel = null;
                    var seenTimestamps = new HashSet<int>();

                    for (var idx = 0; idx < lines.Length; idx++)
                    {
                        var line = lines[idx].Trim();
                        if (string.IsNullOrWhiteSpace(line)) continue;

                        int? lineSeconds = null;
                        string? lineTsLabel = null;
                        var match = timestampRegex.Match(line);
                        if (match.Success)
                        {
                            var hrs = match.Groups[1].Success ? int.Parse(match.Groups[1].Value) : 0;
                            var mins = int.Parse(match.Groups[2].Value);
                            var secs = int.Parse(match.Groups[3].Value);
                            lineSeconds = (hrs * 3600) + (mins * 60) + secs;
                            lineTsLabel = hrs > 0 ? $"{hrs:00}:{mins:00}:{secs:00}" : $"{mins:00}:{secs:00}";
                            lastSeconds = lineSeconds;
                            lastTsLabel = lineTsLabel;
                        }

                        var effectiveSeconds = lineSeconds ?? lastSeconds;
                        var effectiveTsLabel = lineTsLabel ?? lastTsLabel;

                        var score = ComputeSearchMatchScore(line, normalizedQuery, queryTokens);

                        // Also check across 2 adjacent lines in case a multi-word phrase wraps onto the next timestamped line
                        var snippetSource = line;
                        if (score == 0 && queryTokens.Count > 1 && idx + 1 < lines.Length)
                        {
                            var nextLine = lines[idx + 1].Trim();
                            var pairText = $"{line} {nextLine}";
                            var pairScore = ComputeSearchMatchScore(pairText, normalizedQuery, queryTokens);
                            if (pairScore > 0)
                            {
                                score = Math.Max(1, pairScore - 10);
                                snippetSource = pairText;
                            }
                        }

                        // Direct timestamp proximity match (e.g. searching "19:29")
                        if (score == 0 && querySeconds.HasValue && lineSeconds.HasValue && Math.Abs(lineSeconds.Value - querySeconds.Value) <= 10)
                        {
                            score = 95 - Math.Abs(lineSeconds.Value - querySeconds.Value);
                        }

                        if (score <= 0) continue;

                        if (effectiveSeconds.HasValue && !seenTimestamps.Add(effectiveSeconds.Value))
                            continue;

                        var cleanSnippet = timestampRegex.Replace(snippetSource, string.Empty).Trim();
                        if (string.IsNullOrWhiteSpace(cleanSnippet)) cleanSnippet = snippetSource;
                        var snippet = cleanSnippet.Length > 200 ? cleanSnippet[..200] + "..." : cleanSnippet;

                        scoredResults.Add((score + (effectiveSeconds.HasValue ? 20 : 0), new CourseSearchResultDto
                        {
                            LessonId = lesson.Id,
                            LessonTitle = lesson.Title,
                            SectionTitle = lesson.SectionTitle,
                            MatchType = "transcript",
                            Snippet = snippet,
                            TimestampLabel = effectiveTsLabel,
                            Seconds = effectiveSeconds
                        }));

                        transcriptMatches++;
                        if (transcriptMatches >= 15) break;
                    }
                }

                var summaryScore = Math.Max(
                    ComputeSearchMatchScore(analysis.Summary ?? string.Empty, normalizedQuery, queryTokens),
                    ComputeSearchMatchScore(analysis.TopicsAndKeyPoints ?? string.Empty, normalizedQuery, queryTokens));
                if (summaryScore > 0)
                {
                    var useSummary = ComputeSearchMatchScore(analysis.Summary ?? string.Empty, normalizedQuery, queryTokens) > 0;
                    var source = useSummary ? analysis.Summary! : analysis.TopicsAndKeyPoints!;
                    scoredResults.Add((summaryScore - 5, new CourseSearchResultDto
                    {
                        LessonId = lesson.Id,
                        LessonTitle = lesson.Title,
                        SectionTitle = lesson.SectionTitle,
                        MatchType = "summary",
                        Snippet = source.Length > 200 ? source[..200] + "..." : source
                    }));
                }
            }

            var lessonScore = Math.Max(
                ComputeSearchMatchScore(lesson.Title, normalizedQuery, queryTokens),
                ComputeSearchMatchScore(lesson.ContentText ?? string.Empty, normalizedQuery, queryTokens));
            if (lessonScore > 0)
            {
                var contentHit = !string.IsNullOrWhiteSpace(lesson.ContentText)
                    && ComputeSearchMatchScore(lesson.ContentText, normalizedQuery, queryTokens) > 0;
                var snippet = contentHit
                    ? (lesson.ContentText!.Length > 200 ? lesson.ContentText[..200] + "..." : lesson.ContentText)
                    : lesson.Title;
                scoredResults.Add((lessonScore - 10, new CourseSearchResultDto
                {
                    LessonId = lesson.Id,
                    LessonTitle = lesson.Title,
                    SectionTitle = lesson.SectionTitle,
                    MatchType = "lesson",
                    Snippet = snippet
                }));
            }
        }

        return scoredResults
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Dto.Seconds ?? int.MaxValue)
            .Select(x => x.Dto)
            .Take(40)
            .ToList();
    }

    public static string NormalizeSearchText(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var lowered = raw.Trim().ToLowerInvariant();
        var cleaned = System.Text.RegularExpressions.Regex.Replace(lowered, @"[^\p{L}\p{N}:]+", " ");
        return System.Text.RegularExpressions.Regex.Replace(cleaned, @"\s+", " ").Trim();
    }

    public static List<string> TokenizeSearchText(string normalizedText)
    {
        if (string.IsNullOrWhiteSpace(normalizedText)) return new List<string>();
        return normalizedText
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 2)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static int ComputeSearchMatchScore(string rawCandidate, string normalizedQuery, List<string> queryTokens)
    {
        if (string.IsNullOrWhiteSpace(rawCandidate) || string.IsNullOrWhiteSpace(normalizedQuery))
            return 0;

        var normalizedCandidate = NormalizeSearchText(rawCandidate);
        if (string.IsNullOrWhiteSpace(normalizedCandidate))
            return 0;

        // 1. Exact phrase match (highest priority)
        if (normalizedCandidate.Contains(normalizedQuery, StringComparison.OrdinalIgnoreCase))
            return 100;

        if (queryTokens.Count == 0)
            return 0;

        // 2. All query tokens match (either exact substring or Georgian root prefix for 5+ char words)
        var exactTokenHits = 0;
        var stemTokenHits = 0;
        foreach (var token in queryTokens)
        {
            if (normalizedCandidate.Contains(token, StringComparison.OrdinalIgnoreCase))
            {
                exactTokenHits++;
                stemTokenHits++;
            }
            else if (token.Length >= 5)
            {
                var stem = token[..^2];
                if (stem.Length >= 4 && normalizedCandidate.Contains(stem, StringComparison.OrdinalIgnoreCase))
                {
                    stemTokenHits++;
                }
            }
        }

        if (exactTokenHits == queryTokens.Count)
            return 85;
        if (stemTokenHits == queryTokens.Count)
            return 70;

        return 0;
    }

    private async Task EnsureAutoLessonQuizBankAsync(
        Lesson lesson,
        string transcriptText,
        string? summary,
        string? topics,
        string apiKey,
        string model,
        Guid userId)
    {
        if (string.Equals(lesson.LessonType, "Quiz", StringComparison.OrdinalIgnoreCase))
            return;

        var existingQuiz = await _context.Quizzes
            .Include(q => q.Questions)
            .FirstOrDefaultAsync(q => q.LessonId == lesson.Id);

        if (existingQuiz != null && existingQuiz.Questions.Count > 0)
            return;

        var condensedTranscript = CondenseTranscriptForAnalysisPrompt(transcriptText, 22000);
        var contextSummary =
            $"გაკვეთილი: {lesson.Title}\n\n" +
            $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{condensedTranscript}\n\n" +
            $"შეჯამება:\n{summary}\n\n" +
            $"ძირითადი თემები:\n{topics}";

        var prompt = BuildQuizGenerationPrompt(contextSummary, 25, forExamBank: true);

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };

        var (jsonText, pt, ct) = await CallGeminiAsync(
            apiKey,
            model,
            QuizAuthorSystemPrompt,
            contents,
            responseMimeType: "application/json",
            maxOutputTokens: 5200);

        await LogUsageAsync(userId, lesson.Section?.CourseId, lesson.Id, "AutoQuizBank", model, pt, ct);

        var parsed = ParseJsonPayload<GeneratedQuizJsonPayload>(jsonText);
        if (parsed?.Questions == null || parsed.Questions.Count == 0)
            return;

        var validQuestions = parsed.Questions
            .Where(q => !string.IsNullOrWhiteSpace(q.QuestionText) && q.Options != null && q.Options.Count >= 2)
            .ToList();

        if (validQuestions.Count == 0)
            return;

        var quiz = existingQuiz;
        if (quiz == null)
        {
            quiz = new Quiz
            {
                Id = Guid.NewGuid(),
                LessonId = lesson.Id,
                Title = string.IsNullOrWhiteSpace(parsed.Title) ? $"გამოცდა: {lesson.Title}" : parsed.Title.Trim(),
                Description = "AI-ის მიერ ვიდეოს შინაარსიდან ავტომატურად გენერირებული საგამოცდო კითხვების ბანკი (თითო მცდელობაზე შემთხვევითი 15 კითხვა).",
                PassingScorePercentage = 70,
                CreatedAt = DateTime.UtcNow
            };
            _context.Quizzes.Add(quiz);
        }

        for (var i = 0; i < validQuestions.Count; i++)
        {
            var q = validQuestions[i];
            var options = q.Options.Take(4).Select(SanitizeQuizOptionText).ToList();
            var correctIdx = Math.Clamp(q.CorrectIndex, 0, Math.Max(0, options.Count - 1));

            var question = new QuizQuestion
            {
                Id = Guid.NewGuid(),
                QuizId = quiz.Id,
                QuestionText = SanitizeQuizQuestionText(q.QuestionText),
                Explanation = SanitizeQuizOptionText(q.Explanation ?? string.Empty),
                OrderIndex = i + 1,
                Options = options.Select((optText, optIdx) => new QuizOption
                {
                    Id = Guid.NewGuid(),
                    OptionText = optText,
                    IsCorrect = optIdx == correctIdx
                }).ToList()
            };
            _context.QuizQuestions.Add(question);
        }

        await _context.SaveChangesAsync();
    }
}
