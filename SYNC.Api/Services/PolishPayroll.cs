using SYNC.Api.Entities;

namespace SYNC.Api.Services;

/// <summary>
/// Official Polish minimum hourly rates and umowa zlecenie net pay.
/// Rates: Dz.U. 2025 poz. 1242 (2026) and Dz.U. 2026 poz. 1213 (2027).
/// </summary>
public static class PolishPayroll
{
    public const decimal PensionContributionRate = 0.0976m;
    public const decimal DisabilityContributionRate = 0.0150m;
    public const decimal SicknessContributionRate = 0.0245m;
    public const decimal HealthContributionRate = 0.09m;
    public const decimal MandateCostRate = 0.20m;
    public const decimal PitRate = 0.12m;

    public static decimal GetMinimumHourlyRate(int year) => year switch
    {
        <= 2025 => 30.50m,
        2026 => 31.40m,
        _ => 32.30m
    };

    public static decimal ResolveHourlyRate(decimal? storedRate, int year)
    {
        var minimum = GetMinimumHourlyRate(year);
        return storedRate is > 0 && storedRate.Value >= minimum
            ? storedRate.Value
            : minimum;
    }

    public static decimal CalculateNet(decimal gross, TaxStatus status)
    {
        gross = RoundMoney(gross);
        if (gross <= 0)
            return 0m;

        return status switch
        {
            TaxStatus.Student => gross,
            TaxStatus.Pensioner => CalculateMandateNet(gross, includeSickness: false),
            _ => CalculateMandateNet(gross, includeSickness: true)
        };
    }

    private static decimal CalculateMandateNet(decimal gross, bool includeSickness)
    {
        var socialRate = PensionContributionRate + DisabilityContributionRate
            + (includeSickness ? SicknessContributionRate : 0m);

        var social = RoundMoney(gross * socialRate);
        var healthBase = gross - social;
        var health = RoundMoney(healthBase * HealthContributionRate);
        var costs = RoundMoney(healthBase * MandateCostRate);
        var taxBase = Math.Round(healthBase - costs, 0, MidpointRounding.AwayFromZero);
        var pit = Math.Round(taxBase * PitRate, 0, MidpointRounding.AwayFromZero);

        return RoundMoney(gross - social - health - pit);
    }

    private static decimal RoundMoney(decimal value) =>
        Math.Round(value, 2, MidpointRounding.AwayFromZero);
}
