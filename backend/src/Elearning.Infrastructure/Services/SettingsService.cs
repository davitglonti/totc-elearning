using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Elearning.Infrastructure.Services;

public class SettingsService : ISettingsService
{
    private const string SettingsCacheKey = "SiteSettings:CachedDto";
    private static readonly TimeSpan SettingsCacheDuration = TimeSpan.FromMinutes(5);

    private readonly ElearningDbContext _context;
    private readonly IMemoryCache? _cache;

    private const string KeyLogoUrl = "SiteSetting:LogoUrl";
    private const string KeyDarkLogoUrl = "SiteSetting:DarkLogoUrl";
    private const string KeyFaviconUrl = "SiteSetting:FaviconUrl";
    private const string KeyVideoWatermarkUrl = "SiteSetting:VideoWatermarkUrl";
    private const string KeySiteName = "SiteSetting:SiteName";
    private const string KeyHeroTitle = "SiteSetting:HeroTitle";
    private const string KeyHeroSubtitle = "SiteSetting:HeroSubtitle";
    private const string KeyContactEmail = "SiteSetting:ContactEmail";
    private const string KeyContactPhone = "SiteSetting:ContactPhone";
    private const string KeyFooterText = "SiteSetting:FooterText";
    private const string KeyHomeContent = "SiteSetting:HomeContent";
    private const string KeyMembershipContent = "SiteSetting:MembershipContent";
    private const string KeyAchievementRewards = "SiteSetting:AchievementRewards";
    private const string KeyPartners = "SiteSetting:Partners";
    private const string KeyBlogPosts = "SiteSetting:BlogPosts";

    private static readonly string DefaultPartnersJson = """
    [
      {
        "id": "bog",
        "name": "საქართველოს ბანკი",
        "monogram": "BOG",
        "logoUrl": "",
        "categoryLabel": "ფინტექი და ბანკინგი",
        "since": "2023",
        "accentFrom": "#FF6B00",
        "accentTo": "#FF9E2C",
        "featured": true,
        "isActive": true,
        "metrics": ["140+ დასაქმებული სტუდენტი", "კორპორატიული აკადემია", "Data & AI ტრეკი"],
        "quote": "UnarAi-ს კურსდამთავრებულები რეალური პორტფოლიოთი და პრაქტიკული გამოცდილებით გამოირჩევიან, რაც გუნდში ინტეგრაციას მნიშვნელოვნად აჩქარებს.",
        "quoteAuthor": "ტალანტების მოზიდვის და განვითარების დეპარტამენტი"
      },
      {
        "id": "tbc",
        "name": "TBC ბანკი",
        "monogram": "TBC",
        "logoUrl": "",
        "categoryLabel": "ფინტექი და ბანკინგი",
        "since": "2023",
        "accentFrom": "#00AEEF",
        "accentTo": "#2563EB",
        "featured": true,
        "isActive": true,
        "metrics": ["180+ კურსდამთავრებული", "Agile & UI/UX მენტორობა", "B2B ლიცენზიები"],
        "quote": "პრაქტიკული დავალებები და AI მენტორის მხარდაჭერა სტუდენტებს სწავლის პროცესშივე საწარმოო სტანდარტებზე ამზადებს.",
        "quoteAuthor": "TBC ტექნოლოგიური აკადემიის პარტნიორობა"
      },
      {
        "id": "epam",
        "name": "EPAM Systems",
        "monogram": "EPAM",
        "logoUrl": "",
        "categoryLabel": "ტექნოლოგიები & IT",
        "since": "2024",
        "accentFrom": "#1E293B",
        "accentTo": "#4F46E5",
        "featured": true,
        "isActive": true,
        "metrics": ["საერთაშორისო სტანდარტი", "Senior Tech მენტორები", "Capstone პროექტები"],
        "quote": "UnarAi-სთან თანამშრომლობით ვაძლიერებთ ადგილობრივ საინჟინრო ეკოსისტემას და ვამზადებთ გლობალური ბაზრისთვის მზა დეველოპერებს.",
        "quoteAuthor": "EPAM Georgia Engineering Hub"
      },
      {
        "id": "silknet",
        "name": "სილქნეტი",
        "monogram": "SLK",
        "logoUrl": "",
        "categoryLabel": "ტელეკომი & ბიზნესი",
        "since": "2024",
        "accentFrom": "#0D9488",
        "accentTo": "#00C896",
        "featured": true,
        "isActive": true,
        "metrics": ["450+ გადამზადებული თანამშრომელი", "HR ანალიტიკა", "ციფრული უნარები"],
        "quote": "ერთიანი კორპორატიული პანელი საშუალებას გვაძლევს რეალურ დროში ვმართოთ გუნდების პროგრესი და სერტიფიცირება.",
        "quoteAuthor": "კორპორატიული განვითარების მიმართულება"
      },
      {
        "id": "tegeta",
        "name": "თეგეტა ჰოლდინგი",
        "monogram": "TGT",
        "logoUrl": "",
        "categoryLabel": "ტელეკომი & ბიზნესი",
        "since": "2024",
        "accentFrom": "#1D4ED8",
        "accentTo": "#38BDF8",
        "featured": true,
        "isActive": true,
        "metrics": ["300+ აქტიური ლიცენზია", "ERP & ბიზნეს ანალიტიკა", "სერთიფიცირებული გუნდი"],
        "quote": "თანამშრომლების გადამზადების სისწრაფე და პრაქტიკული ქეისები უშუალოდ აისახა ოპერაციულ ეფექტიანობაზე.",
        "quoteAuthor": "Tegeta Academy & HR Team"
      },
      {
        "id": "btu",
        "name": "BTU უნივერსიტეტი",
        "monogram": "BTU",
        "logoUrl": "",
        "categoryLabel": "უნივერსიტეტები & კამპუსი",
        "since": "2023",
        "accentFrom": "#6D28D9",
        "accentTo": "#EC4899",
        "featured": false,
        "isActive": true,
        "metrics": ["1,200+ ჩართული სტუდენტი", "ერთობლივი ჰაკათონები", "კარიერული დღეები"],
        "quote": "ინდუსტრიაზე მორგებული პრაქტიკული მოდულები სტუდენტებს უნივერსიტეტიდანვე აძლევს რეალურ კარიერულ უპირატესობას.",
        "quoteAuthor": "აკადემიური პარტნიორობის ოფისი"
      },
      {
        "id": "kiu",
        "name": "KIU კამპუსი",
        "monogram": "KIU",
        "logoUrl": "",
        "categoryLabel": "უნივერსიტეტები & კამპუსი",
        "since": "2025",
        "accentFrom": "#0F172A",
        "accentTo": "#0EA5E9",
        "featured": false,
        "isActive": true,
        "metrics": ["სტემ ჰაკათონები", "ალგორითმების ლაბი", "საერთაშორისო მენტორები"],
        "quote": "ძლიერი თეორიული ბაზის და UnarAi-ს ინდუსტრიული პრაქტიკის სინთეზი საუკეთესო შედეგებს იძლევა.",
        "quoteAuthor": "კომპიუტერული მეცნიერებების მიმართულება"
      },
      {
        "id": "leavingstone",
        "name": "Leavingstone Tech",
        "monogram": "LVS",
        "logoUrl": "",
        "categoryLabel": "ტექნოლოგიები & IT",
        "since": "2024",
        "accentFrom": "#E11D48",
        "accentTo": "#F97316",
        "featured": false,
        "isActive": true,
        "metrics": ["რეალური კლიენტ-ბრიფები", "პორტფოლიო რევიუ", "კრეატიული მენტორობა"],
        "quote": "სტუდენტების მიერ შესრულებული ნამუშევრები რეგულარულად ხვდება ჩვენი სტაჟირების ფინალისტებში.",
        "quoteAuthor": "დიზაინისა და ტექნოლოგიების გუნდი"
      },
      {
        "id": "liberty",
        "name": "ლიბერთი ბანკი",
        "monogram": "LBT",
        "logoUrl": "",
        "categoryLabel": "ფინტექი და ბანკინგი",
        "since": "2025",
        "accentFrom": "#047857",
        "accentTo": "#34D399",
        "featured": false,
        "isActive": true,
        "metrics": ["220+ სერტიფიკატი", "QA & Frontend ტრეკი", "გუნდური სწავლება"],
        "quote": "ინდივიდუალურად მორგებული კორპორატიული გეგმები გვეხმარება ტექნიკური გუნდის სწრაფ მასშტაბირებაში.",
        "quoteAuthor": "Liberty Digital Transformation"
      }
    ]
    """;

    // Revenue Sharing and Payout Rules
    private const string KeyInstructorReferralShare = "SiteSetting:InstructorReferralShare";
    private const string KeyPlatformReferralShare = "SiteSetting:PlatformReferralShare";
    private const string KeyInstructorOrganicShare = "SiteSetting:InstructorOrganicShare";
    private const string KeyPlatformOrganicShare = "SiteSetting:PlatformOrganicShare";
    private const string KeySubscriptionPoolShare = "SiteSetting:SubscriptionPoolShare";
    private const string KeyPlatformSubscriptionShare = "SiteSetting:PlatformSubscriptionShare";
    private const string KeyMinimumPayoutThreshold = "SiteSetting:MinimumPayoutThreshold";
    private const string KeyPayoutScheduleDays = "SiteSetting:PayoutScheduleDays";
    private const string KeyRefundBufferDays = "SiteSetting:RefundBufferDays";

    private static readonly string DefaultMembershipContentJson = """
    {
      "header": {
        "badgeText": "შეუზღუდავი სწავლების პაკეტი",
        "title": "მარტივი, სრული წვდომის წევრობა",
        "subtitle": "გამოიწერეთ ერთხელ და გახსენით ყველა კურსი, ვიდეო გაკვეთილი და სერტიფიკატი მთელ UnarAi პლატფორმაზე.",
        "monthlyBillingText": "ყოველთვიური გადახდა",
        "annualBillingText": "წლიური გადახდა",
        "discountBadge": "დაზოგე 25%",
        "guaranteeText": "14-დღიანი თანხის დაბრუნების გარანტია. გაუქმება ნებისმიერ დროს."
      },
      "plans": [
        {
          "id": "free",
          "planId": "Free",
          "name": "უფასო სტარტერი",
          "monthlyPrice": 0,
          "annualMonthlyPrice": 0,
          "annualFullPrice": 0,
          "currency": "₾",
          "periodText": "უფასო სამუდამოდ",
          "desc": "იდეალურია დამწყები მსმენელებისთვის შესავალი ონლაინ გაკვეთილების გასაცნობად.",
          "features": [
            "წვდომა უფასო შესავალ საჩვენებელ ლექციებზე",
            "სტანდარტული სასწავლო ფორუმები და დისკუსიები",
            "წვდომა მობილურიდან და კომპიუტერიდან",
            "შეზღუდული ტესტირებები (თვეში 3 ტესტი)"
          ],
          "buttonText": "მიმდინარე უფასო პაკეტი",
          "buttonStyle": "secondary",
          "isPopular": false,
          "isEnabled": true
        },
        {
          "id": "pro",
          "planId": "Pro",
          "name": "სტუდენტური Pro სრული წვდომა",
          "monthlyPrice": 65,
          "annualMonthlyPrice": 49,
          "annualFullPrice": 588,
          "currency": "₾",
          "periodText": "/ თვეში",
          "desc": "გახსენით შეუზღუდავი წვდომა ყველა კურსზე, ვორქშოპზე და სერტიფიკატზე.",
          "features": [
            "✨ შეუზღუდავი მყისიერი წვდომა კატალოგის ყველა კურსზე",
            "პირდაპირი ვიდეო ჩართვები ინსტრუქტორებთან",
            "ავტომატური შეფასების და პროგრესის კონტროლი",
            "ინდივიდუალური პრივატული კონსულტაციები",
            "ოფიციალური ვერიფიცირებული სერტიფიკატები",
            "ოფლაინ მასალებისა და კოდის ფაილების ჩამოტვირთვა"
          ],
          "buttonText": "Pro სრული წვდომის გააქტიურება",
          "buttonStyle": "primary",
          "isPopular": true,
          "isEnabled": true
        },
        {
          "id": "enterprise",
          "planId": "Enterprise",
          "name": "ორგანიზაცია / კამპუსი",
          "monthlyPrice": 279,
          "annualMonthlyPrice": 229,
          "annualFullPrice": 2748,
          "currency": "₾",
          "periodText": "/ მომხმარებელი / თვეში",
          "desc": "შექმნილია სკოლებისთვის, უნივერსიტეტებისა და კორპორატიული აკადემიებისთვის.",
          "features": [
            "სრული Zoom API და LMS ინტეგრაცია (Canvas, Blackboard)",
            "შეუზღუდავი სტუდენტური სიები და დასწრების აღრიცხვა",
            "ადმინისტრაციული ანალიტიკის პანელი",
            "ორგანიზაციის ბრენდირება და ქვედომენი",
            "24/7 პრიორიტეტული მხარდაჭერა და დანერგვის მენეჯერი"
          ],
          "buttonText": "კორპორატიული პაკეტის გააქტიურება",
          "buttonStyle": "dark",
          "isPopular": false,
          "isEnabled": true
        }
      ]
    }
    """;

    public SettingsService(ElearningDbContext context, IMemoryCache? cache = null)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<SiteSettingsDto> GetSettingsAsync()
    {
        if (_cache != null && _cache.TryGetValue(SettingsCacheKey, out SiteSettingsDto? cached) && cached != null)
        {
            return cached;
        }

        var settingsList = await _context.SiteSettings
            .AsNoTracking()
            .ToListAsync();

        var dict = settingsList.ToDictionary(s => s.Key, s => s.Value);

        int ParseIntOrDefault(string key, int defaultVal) =>
            int.TryParse(dict.GetValueOrDefault(key), out var val) ? val : defaultVal;

        decimal ParseDecimalOrDefault(string key, decimal defaultVal) =>
            decimal.TryParse(dict.GetValueOrDefault(key), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var val) ? val : defaultVal;

        var result = new SiteSettingsDto
        {
            LogoUrl = dict.GetValueOrDefault(KeyLogoUrl, string.Empty),
            DarkLogoUrl = dict.GetValueOrDefault(KeyDarkLogoUrl, string.Empty),
            FaviconUrl = dict.GetValueOrDefault(KeyFaviconUrl, string.Empty),
            VideoWatermarkUrl = dict.GetValueOrDefault(KeyVideoWatermarkUrl, string.Empty),
            SiteName = dict.GetValueOrDefault(KeySiteName, "UnarAi"),
            HeroTitle = dict.GetValueOrDefault(KeyHeroTitle, "ისწავლეთ ონლაინ შეუზღუდავად"),
            HeroSubtitle = dict.GetValueOrDefault(KeyHeroSubtitle, "თანამედროვე საგანმანათლებლო პლატფორმა პროფესიონალური კურსებით, სერტიფიკატებითა და ინტერაქტიული ლექციებით."),
            ContactEmail = dict.GetValueOrDefault(KeyContactEmail, "support@unarai.ge"),
            ContactPhone = dict.GetValueOrDefault(KeyContactPhone, "+995 32 200 00 00"),
            FooterText = dict.GetValueOrDefault(KeyFooterText, "ვირტუალური საკლასო ოთახი და ონლაინ განათლების სისტემა"),
            HomeContentJson = dict.GetValueOrDefault(KeyHomeContent, string.Empty),
            MembershipContentJson = string.IsNullOrWhiteSpace(dict.GetValueOrDefault(KeyMembershipContent))
                ? DefaultMembershipContentJson
                : dict[KeyMembershipContent],
            AchievementRewardsJson = dict.GetValueOrDefault(KeyAchievementRewards, string.Empty),
            PartnersJson = string.IsNullOrWhiteSpace(dict.GetValueOrDefault(KeyPartners))
                ? DefaultPartnersJson
                : dict[KeyPartners],
            BlogPostsJson = dict.GetValueOrDefault(KeyBlogPosts, string.Empty),

            // Revenue and Payout configurations
            InstructorReferralShare = ParseIntOrDefault(KeyInstructorReferralShare, 80),
            PlatformReferralShare = ParseIntOrDefault(KeyPlatformReferralShare, 20),
            InstructorOrganicShare = ParseIntOrDefault(KeyInstructorOrganicShare, 60),
            PlatformOrganicShare = ParseIntOrDefault(KeyPlatformOrganicShare, 40),
            SubscriptionPoolShare = ParseIntOrDefault(KeySubscriptionPoolShare, 80),
            PlatformSubscriptionShare = ParseIntOrDefault(KeyPlatformSubscriptionShare, 20),
            MinimumPayoutThreshold = ParseDecimalOrDefault(KeyMinimumPayoutThreshold, 50m),
            PayoutScheduleDays = dict.GetValueOrDefault(KeyPayoutScheduleDays, "5-10"),
            RefundBufferDays = ParseIntOrDefault(KeyRefundBufferDays, 14)
        };

        _cache?.Set(SettingsCacheKey, result, SettingsCacheDuration);
        return result;
    }

    public async Task<SiteSettingsDto> UpdateSettingsAsync(UpdateSiteSettingsDto dto)
    {
        var existing = await _context.SiteSettings.ToListAsync();
        var dict = existing.ToDictionary(s => s.Key);

        void Upsert(string key, string? value)
        {
            if (value == null) return;
            if (dict.TryGetValue(key, out var row))
            {
                row.Value = value.Trim();
                row.UpdatedAt = DateTime.UtcNow;
            }
            else
            {
                _context.SiteSettings.Add(new SiteSetting
                {
                    Key = key,
                    Value = value.Trim()
                });
            }
        }

        Upsert(KeyLogoUrl, dto.LogoUrl);
        Upsert(KeyDarkLogoUrl, dto.DarkLogoUrl);
        Upsert(KeyFaviconUrl, dto.FaviconUrl);
        Upsert(KeyVideoWatermarkUrl, dto.VideoWatermarkUrl);
        Upsert(KeySiteName, dto.SiteName);
        Upsert(KeyHeroTitle, dto.HeroTitle);
        Upsert(KeyHeroSubtitle, dto.HeroSubtitle);
        Upsert(KeyContactEmail, dto.ContactEmail);
        Upsert(KeyContactPhone, dto.ContactPhone);
        Upsert(KeyFooterText, dto.FooterText);
        Upsert(KeyHomeContent, dto.HomeContentJson);
        Upsert(KeyMembershipContent, dto.MembershipContentJson);
        Upsert(KeyAchievementRewards, dto.AchievementRewardsJson);
        Upsert(KeyPartners, dto.PartnersJson);
        Upsert(KeyBlogPosts, dto.BlogPostsJson);

        // Revenue Share Settings
        if (dto.InstructorReferralShare.HasValue) Upsert(KeyInstructorReferralShare, dto.InstructorReferralShare.Value.ToString());
        if (dto.PlatformReferralShare.HasValue) Upsert(KeyPlatformReferralShare, dto.PlatformReferralShare.Value.ToString());
        if (dto.InstructorOrganicShare.HasValue) Upsert(KeyInstructorOrganicShare, dto.InstructorOrganicShare.Value.ToString());
        if (dto.PlatformOrganicShare.HasValue) Upsert(KeyPlatformOrganicShare, dto.PlatformOrganicShare.Value.ToString());
        if (dto.SubscriptionPoolShare.HasValue) Upsert(KeySubscriptionPoolShare, dto.SubscriptionPoolShare.Value.ToString());
        if (dto.PlatformSubscriptionShare.HasValue) Upsert(KeyPlatformSubscriptionShare, dto.PlatformSubscriptionShare.Value.ToString());
        if (dto.MinimumPayoutThreshold.HasValue) Upsert(KeyMinimumPayoutThreshold, dto.MinimumPayoutThreshold.Value.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (!string.IsNullOrWhiteSpace(dto.PayoutScheduleDays)) Upsert(KeyPayoutScheduleDays, dto.PayoutScheduleDays);
        if (dto.RefundBufferDays.HasValue) Upsert(KeyRefundBufferDays, dto.RefundBufferDays.Value.ToString());

        await _context.SaveChangesAsync();
        _cache?.Remove(SettingsCacheKey);

        return await GetSettingsAsync();
    }
}
