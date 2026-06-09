import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/primitives";
import { parsePrefs } from "@/lib/tournaments";
import { getSport, sportMeta } from "@/lib/club";
import { ProfileForm } from "./ProfileForm";
import { ChangeEmailForm } from "./ChangeEmailForm";

export default async function ProfilePage() {
  const sessionUser = await requireUser();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    select: {
      name: true,
      displayName: true,
      email: true,
      skillLevel: true,
      duprRating: true,
      notificationPrefs: true,
    },
  });
  const prefs = parsePrefs(user.notificationPrefs);
  const meta = sportMeta(await getSport());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Profile"
        description={`Signed in as ${user.email}`}
      />
      <ProfileForm
        defaults={{
          name: user.name ?? "",
          displayName: user.displayName ?? "",
          skillLevel: user.skillLevel,
          duprRating: user.duprRating,
          notifyRoster: prefs.roster,
          notifyReminders: prefs.reminders,
        }}
        rating={{
          skillLevels: meta.skillLevels,
          skillLabel: meta.skillLabel,
          secondaryLabel: meta.secondaryLabel,
          secondaryHint: meta.secondaryHint,
        }}
      />
      <ChangeEmailForm currentEmail={user.email} />
    </div>
  );
}
