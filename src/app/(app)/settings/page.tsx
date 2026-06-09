import { requireAdmin } from "@/lib/guards";
import { Card, PageHeader } from "@/components/ui/primitives";
import { getClubSettings, getBrand, getTheme } from "@/lib/club";
import { COMMON_TIMEZONES, formatInZone } from "@/lib/timezone";
import { SettingsForm } from "./SettingsForm";
import { SportForm } from "./SportForm";
import { BrandingForm } from "./BrandingForm";
import { ThemeForm } from "./ThemeForm";

export default async function SettingsPage() {
  await requireAdmin();
  const settings = await getClubSettings();
  const b = await getBrand();
  const theme = await getTheme();
  const nowInZone = formatInZone(new Date(), settings.timezone, {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Club settings" description="Club-wide configuration." />

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Sport</h2>
        <SportForm
          currentSport={settings.sport}
          useSportEmoji={settings.useSportEmoji}
        />
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Branding</h2>
        <BrandingForm
          defaultName={b.clubName}
          logoSrc={b.logoSrc}
          logoSize={b.logoSize}
          clubNameFont={b.clubNameFont}
        />
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Colors</h2>
        <ThemeForm
          primary={theme.primary}
          secondary={theme.secondary}
          accent={theme.accent}
        />
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Timezone</h2>
        <p className="text-sm text-gray-600">
          Current club time:{" "}
          <strong className="text-ink">{nowInZone}</strong>
        </p>
        <SettingsForm current={settings.timezone} zones={COMMON_TIMEZONES} />
      </Card>
    </div>
  );
}
