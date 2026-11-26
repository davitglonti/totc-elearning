using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace Elearning.UnitTests;

/// <summary>
/// Verifies B2B Active-Seat Metered Billing & Invoicing behavior:
/// revoking members immediately blocks access and excludes them from subsequent invoices,
/// pending invites are excluded in ActiveSeatMetered mode, regenerating invoices voids superseded pending invoices,
/// paying invoices extends organization licenses, and cross-tenant HR invoice actions are blocked.
/// </summary>
public class OrganizationBillingTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: $"B2BOrgBilling_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static OrganizationService CreateOrganizationService(ElearningDbContext db)
    {
        var emailMock = new Mock<IEmailService>();
        return new OrganizationService(db, emailMock.Object, NullLogger<OrganizationService>.Instance);
    }

    private static async Task<User> SeedUserAsync(
        ElearningDbContext db,
        string email,
        string fullName,
        UserRole role = UserRole.Student)
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = email,
            FullName = fullName,
            PasswordHash = "hashed-secret",
            Role = role,
            CreatedAt = DateTime.UtcNow
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    private static async Task<Course> SeedPublishedCourseAsync(ElearningDbContext db, string title = "Corporate Tech Course")
    {
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = $"Category-{Guid.NewGuid():N}",
            Slug = $"cat-{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow
        };
        var instructor = await SeedUserAsync(db, $"instructor-{Guid.NewGuid():N}@totc.ge", "Author User", UserRole.Instructor);
        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = title,
            Description = "B2B Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            Price = 120m,
            IsPublished = true,
            ApprovalStatus = "Approved",
            CreatedAt = DateTime.UtcNow
        };
        db.Categories.Add(category);
        db.Courses.Add(course);
        await db.SaveChangesAsync();
        return course;
    }

    [Fact]
    public async Task ActiveSeatMetered_15Active_Revoke3_ImmediatelyBlocksAccess_AndBillsOnly12ActiveSeats()
    {
        using var db = CreateDbContext();
        var orgService = CreateOrganizationService(db);
        var accessService = new CourseAccessService(db);

        var superAdmin = await SeedUserAsync(db, "superadmin@totc.ge", "Super Admin", UserRole.Admin);
        var hrAdmin = await SeedUserAsync(db, "hr@tbc.ge", "HR Lead", UserRole.Student);
        var course = await SeedPublishedCourseAsync(db);

        var org = await orgService.CreateOrganizationAsync(new CreateOrganizationDto
        {
            Name = "TBC Bank B2B",
            SeatLimit = 20,
            AccessType = "AllCourses",
            BillingModel = "ActiveSeatMetered",
            PricePerSeatMonthly = 50m,
            BillingCycle = "monthly",
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-5),
            SubscriptionEndAt = DateTime.UtcNow.AddDays(25),
            IsActive = true,
            InitialAdminEmail = hrAdmin.Email,
            InitialAdminConsumesSeat = false
        }, superAdmin.Id);

        // Seed 15 active student members + 1 pending invite
        var activeStudents = new List<(User User, OrganizationMemberDto Member)>();
        for (var i = 1; i <= 15; i++)
        {
            var student = await SeedUserAsync(db, $"student{i}@tbc.ge", $"Student {i}");
            var memberDto = await orgService.AddMemberAsync(hrAdmin.Id, new AddOrganizationMemberDto
            {
                OrganizationId = org.Id,
                Email = student.Email
            });
            activeStudents.Add((student, memberDto));
        }

        await orgService.AddMemberAsync(hrAdmin.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "pending-new@tbc.ge"
        });

        // Before revocations: all 15 have access and billable seats = 15 (pending invite excluded)
        (await accessService.HasCourseAccessAsync(activeStudents[0].User.Id, course.Id)).Should().BeTrue();
        var beforeDash = await orgService.GetCompanyDashboardAsync(hrAdmin.Id, org.Id);
        beforeDash.ActiveSeats.Should().Be(15);
        beforeDash.PendingInvites.Should().Be(1);
        beforeDash.RevokedMembersCount.Should().Be(0);
        beforeDash.BillableSeatsCount.Should().Be(15);
        beforeDash.EstimatedNextInvoiceAmount.Should().Be(750m);

        // Revoke 3 members
        foreach (var (_, memberDto) in activeStudents.Take(3))
        {
            await orgService.RevokeMemberAsync(hrAdmin.Id, memberDto.Id, org.Id);
        }

        // Revoked 3 lose access immediately; remaining 12 retain access
        foreach (var (user, _) in activeStudents.Take(3))
        {
            (await accessService.HasCourseAccessAsync(user.Id, course.Id)).Should().BeFalse();
        }
        foreach (var (user, _) in activeStudents.Skip(3))
        {
            (await accessService.HasCourseAccessAsync(user.Id, course.Id)).Should().BeTrue();
        }

        // Dashboard metrics & invoice reflect 12 billable active seats (3 revoked & 1 pending excluded)
        var afterDash = await orgService.GetCompanyDashboardAsync(hrAdmin.Id, org.Id);
        afterDash.ActiveSeats.Should().Be(12);
        afterDash.PendingInvites.Should().Be(1);
        afterDash.RevokedMembersCount.Should().Be(3);
        afterDash.BillableSeatsCount.Should().Be(12);
        afterDash.EstimatedNextInvoiceAmount.Should().Be(600m);

        var invoice = await orgService.GenerateInvoiceAsync(hrAdmin.Id, org.Id, "May cycle", isSuperAdmin: false);
        invoice.BillingModel.Should().Be("ActiveSeatMetered");
        invoice.BillableSeatsCount.Should().Be(12);
        invoice.ActiveSeatsSnapshot.Should().Be(12);
        invoice.PendingSeatsSnapshot.Should().Be(1);
        invoice.RevokedSeatsSnapshot.Should().Be(3);
        invoice.UnitPricePerSeat.Should().Be(50m);
        invoice.TotalAmount.Should().Be(600m);
        invoice.Status.Should().Be("Pending");
    }

    [Fact]
    public async Task GenerateInvoice_SupersedesExistingPendingInvoice_WhenActiveSeatsDrop()
    {
        using var db = CreateDbContext();
        var orgService = CreateOrganizationService(db);

        var superAdmin = await SeedUserAsync(db, "super@totc.ge", "Super Admin", UserRole.Admin);
        var hrAdmin = await SeedUserAsync(db, "hr@acme.ge", "HR Admin");

        var org = await orgService.CreateOrganizationAsync(new CreateOrganizationDto
        {
            Name = "Acme Corp",
            SeatLimit = 20,
            BillingModel = "ActiveSeatMetered",
            PricePerSeatMonthly = 40m,
            BillingCycle = "monthly",
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-2),
            SubscriptionEndAt = DateTime.UtcNow.AddDays(28),
            IsActive = true,
            InitialAdminEmail = hrAdmin.Email,
            InitialAdminConsumesSeat = false
        }, superAdmin.Id);

        var members = new List<OrganizationMemberDto>();
        for (var i = 1; i <= 5; i++)
        {
            var user = await SeedUserAsync(db, $"u{i}@acme.ge", $"User {i}");
            members.Add(await orgService.AddMemberAsync(hrAdmin.Id, new AddOrganizationMemberDto
            {
                OrganizationId = org.Id,
                Email = user.Email
            }));
        }

        var firstInvoice = await orgService.GenerateInvoiceAsync(superAdmin.Id, org.Id, "Initial 5 seats", isSuperAdmin: true);
        firstInvoice.BillableSeatsCount.Should().Be(5);
        firstInvoice.TotalAmount.Should().Be(200m);

        // Revoke 2 seats, then regenerate invoice
        await orgService.RevokeMemberAsync(hrAdmin.Id, members[0].Id, org.Id);
        await orgService.RevokeMemberAsync(hrAdmin.Id, members[1].Id, org.Id);

        var updatedInvoice = await orgService.GenerateInvoiceAsync(hrAdmin.Id, org.Id, "Adjusted 3 seats", isSuperAdmin: false);
        updatedInvoice.Id.Should().NotBe(firstInvoice.Id);
        updatedInvoice.BillableSeatsCount.Should().Be(3);
        updatedInvoice.TotalAmount.Should().Be(120m);
        updatedInvoice.Status.Should().Be("Pending");

        var invoices = await orgService.GetOrganizationInvoicesAsync(org.Id);
        invoices.Should().HaveCount(2);
        invoices.Single(i => i.Id == firstInvoice.Id).Status.Should().Be("Voided");
        invoices.Single(i => i.Id == updatedInvoice.Id).Status.Should().Be("Pending");
    }

    [Fact]
    public async Task PayInvoice_MarksPaid_ExtendsLicense_AndRejectsDoublePayment()
    {
        using var db = CreateDbContext();
        var orgService = CreateOrganizationService(db);

        var superAdmin = await SeedUserAsync(db, "admin@totc.ge", "Super Admin", UserRole.Admin);
        var hrAdmin = await SeedUserAsync(db, "hr@bog.ge", "HR BOG");
        var initialEnd = DateTime.UtcNow.AddDays(5);

        var org = await orgService.CreateOrganizationAsync(new CreateOrganizationDto
        {
            Name = "Bank of Georgia",
            SeatLimit = 10,
            BillingModel = "ActiveSeatMetered",
            PricePerSeatMonthly = 60m,
            BillingCycle = "annual",
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-25),
            SubscriptionEndAt = initialEnd,
            IsActive = true,
            InitialAdminEmail = hrAdmin.Email,
            InitialAdminConsumesSeat = false
        }, superAdmin.Id);

        var emp = await SeedUserAsync(db, "emp@bog.ge", "Employee BOG");
        await orgService.AddMemberAsync(hrAdmin.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = emp.Email
        });

        await orgService.UpdateOrganizationAsync(org.Id, new UpdateOrganizationDto
        {
            Name = "Bank of Georgia",
            SeatLimit = 10,
            AccessType = "AllCourses",
            BillingModel = "ActiveSeatMetered",
            PricePerSeatMonthly = 60m,
            BillingCycle = "annual",
            SubscriptionStartAt = org.SubscriptionStartAt,
            SubscriptionEndAt = initialEnd,
            IsActive = false
        }, superAdmin.Id);

        var inv = await orgService.GenerateInvoiceAsync(superAdmin.Id, org.Id, "Annual B2B", isSuperAdmin: true);
        inv.BillableSeatsCount.Should().Be(1);
        inv.TotalAmount.Should().Be(720m); // 1 * 60 * 12

        var paid = await orgService.PayInvoiceAsync(hrAdmin.Id, inv.Id, new PayOrganizationInvoiceDto
        {
            OrganizationId = org.Id,
            PaymentReference = "BOG-TXN-2026-01"
        }, isSuperAdmin: false);

        paid.Status.Should().Be("Paid");
        paid.PaymentReference.Should().Be("BOG-TXN-2026-01");
        paid.PaidAt.Should().NotBeNull();

        var updatedOrg = await db.Organizations.AsNoTracking().FirstAsync(o => o.Id == org.Id);
        updatedOrg.IsActive.Should().BeTrue();
        updatedOrg.SubscriptionEndAt.Should().BeCloseTo(initialEnd.AddMonths(12), TimeSpan.FromSeconds(5));

        var logs = await orgService.GetAuditLogsAsync(hrAdmin.Id, org.Id);
        logs.Should().Contain(l => l.Action == OrganizationAuditAction.PaidInvoice.ToString());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            orgService.PayInvoiceAsync(hrAdmin.Id, inv.Id, null, isSuperAdmin: false));
    }

    [Fact]
    public async Task PayInvoice_CrossTenantHrAdmin_IsRejected()
    {
        using var db = CreateDbContext();
        var orgService = CreateOrganizationService(db);

        var superAdmin = await SeedUserAsync(db, "root@totc.ge", "Root", UserRole.Admin);
        var hrOrgA = await SeedUserAsync(db, "hr@orga.ge", "HR A");
        var hrOrgB = await SeedUserAsync(db, "hr@orgb.ge", "HR B");

        var orgA = await orgService.CreateOrganizationAsync(new CreateOrganizationDto
        {
            Name = "Org A",
            SeatLimit = 5,
            BillingModel = "ActiveSeatMetered",
            PricePerSeatMonthly = 50m,
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-1),
            SubscriptionEndAt = DateTime.UtcNow.AddDays(30),
            IsActive = true,
            InitialAdminEmail = hrOrgA.Email
        }, superAdmin.Id);

        var orgB = await orgService.CreateOrganizationAsync(new CreateOrganizationDto
        {
            Name = "Org B",
            SeatLimit = 5,
            BillingModel = "ActiveSeatMetered",
            PricePerSeatMonthly = 50m,
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-1),
            SubscriptionEndAt = DateTime.UtcNow.AddDays(30),
            IsActive = true,
            InitialAdminEmail = hrOrgB.Email
        }, superAdmin.Id);

        var empOrgB = await SeedUserAsync(db, "emp@orgb.ge", "Emp B");
        await orgService.AddMemberAsync(hrOrgB.Id, new AddOrganizationMemberDto
        {
            OrganizationId = orgB.Id,
            Email = empOrgB.Email
        });

        var invOrgB = await orgService.GenerateInvoiceAsync(superAdmin.Id, orgB.Id, null, isSuperAdmin: true);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            orgService.PayInvoiceAsync(hrOrgA.Id, invOrgB.Id, null, isSuperAdmin: false));
    }

    [Fact]
    public async Task PrepaidSeats_BillsSeatLimit_RegardlessOfActiveMemberCount()
    {
        using var db = CreateDbContext();
        var orgService = CreateOrganizationService(db);

        var superAdmin = await SeedUserAsync(db, "sa@totc.ge", "Super Admin", UserRole.Admin);
        var hrAdmin = await SeedUserAsync(db, "hr@prepaid.ge", "HR Prepaid");

        var org = await orgService.CreateOrganizationAsync(new CreateOrganizationDto
        {
            Name = "Prepaid Corp",
            SeatLimit = 10,
            BillingModel = "PrepaidSeats",
            PricePerSeatMonthly = 45m,
            BillingCycle = "monthly",
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-1),
            SubscriptionEndAt = DateTime.UtcNow.AddDays(30),
            IsActive = true,
            InitialAdminEmail = hrAdmin.Email,
            InitialAdminConsumesSeat = false
        }, superAdmin.Id);

        var memberUser = await SeedUserAsync(db, "single@prepaid.ge", "Single Member");
        await orgService.AddMemberAsync(hrAdmin.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = memberUser.Email
        });

        var inv = await orgService.GenerateInvoiceAsync(superAdmin.Id, org.Id, "Prepaid cycle", isSuperAdmin: true);
        inv.BillingModel.Should().Be("PrepaidSeats");
        inv.ActiveSeatsSnapshot.Should().Be(1);
        inv.BillableSeatsCount.Should().Be(10);
        inv.TotalAmount.Should().Be(450m);
    }
}
