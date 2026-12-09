using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Elearning.Infrastructure.Data.Configurations;

internal sealed class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> entity)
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
    }
}

internal sealed class PromoCodeConfiguration : IEntityTypeConfiguration<PromoCode>
{
    public void Configure(EntityTypeBuilder<PromoCode> entity)
    {
        entity.Property(p => p.Code).IsRequired().HasMaxLength(50);
        entity.Property(p => p.DiscountPercentage).HasPrecision(5, 2);
        entity.Property(p => p.MaxDiscountAmount).HasPrecision(18, 2);

        entity.HasIndex(p => p.Code).IsUnique();
    }
}

internal sealed class OrganizationConfiguration : IEntityTypeConfiguration<Organization>
{
    public void Configure(EntityTypeBuilder<Organization> entity)
    {
        entity.Property(o => o.Name).IsRequired().HasMaxLength(200);
        entity.Property(o => o.AllowedDomain).HasMaxLength(120);
        entity.Property(o => o.AccessType).HasConversion<string>().HasMaxLength(32);
        entity.Property(o => o.BillingModel).HasConversion<string>().HasMaxLength(32).HasDefaultValue(OrganizationBillingModel.PrepaidSeats);
        entity.Property(o => o.PricePerSeatMonthly).HasPrecision(18, 2);
        entity.Property(o => o.BillingCycle).IsRequired().HasMaxLength(16).HasDefaultValue("monthly");
        entity.Property(o => o.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);
    }
}

internal sealed class OrganizationInvoiceConfiguration : IEntityTypeConfiguration<OrganizationInvoice>
{
    public void Configure(EntityTypeBuilder<OrganizationInvoice> entity)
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
    }
}

internal sealed class OrganizationCourseConfiguration : IEntityTypeConfiguration<OrganizationCourse>
{
    public void Configure(EntityTypeBuilder<OrganizationCourse> entity)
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
    }
}

internal sealed class OrganizationCategoryConfiguration : IEntityTypeConfiguration<OrganizationCategory>
{
    public void Configure(EntityTypeBuilder<OrganizationCategory> entity)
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
    }
}

internal sealed class OrganizationMemberConfiguration : IEntityTypeConfiguration<OrganizationMember>
{
    public void Configure(EntityTypeBuilder<OrganizationMember> entity)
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
    }
}

internal sealed class OrganizationAuditLogConfiguration : IEntityTypeConfiguration<OrganizationAuditLog>
{
    public void Configure(EntityTypeBuilder<OrganizationAuditLog> entity)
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
    }
}

internal sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> entity)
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
    }
}

internal sealed class UserPaymentMethodConfiguration : IEntityTypeConfiguration<UserPaymentMethod>
{
    public void Configure(EntityTypeBuilder<UserPaymentMethod> entity)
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
    }
}

internal sealed class UserDeviceConfiguration : IEntityTypeConfiguration<UserDevice>
{
    public void Configure(EntityTypeBuilder<UserDevice> entity)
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
    }
}

internal sealed class UserSecurityEventConfiguration : IEntityTypeConfiguration<UserSecurityEvent>
{
    public void Configure(EntityTypeBuilder<UserSecurityEvent> entity)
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
    }
}
