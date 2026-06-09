import Link from "next/link";
import { Card, Badge } from "@/components/ui/primitives";
import { whenText } from "@/lib/tournaments";

/** Compact, clickable tournament row shared by the Tournaments list + Dashboard. */
export function TournamentRow({
  id,
  title,
  startsAt,
  venue,
  badge,
  mine,
  detail,
  tz,
}: {
  id: string;
  title: string;
  startsAt: Date;
  venue: string | null;
  /** Optional status badge (label + classes). Omit to hide. */
  badge?: { label: string; className: string };
  mine?: string | null;
  detail?: string;
  tz: string;
}) {
  return (
    <Link href={`/tournaments/${id}`}>
      <Card className="flex items-center justify-between transition hover:border-royal">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-navy">{title}</h3>
            {badge && <Badge className={badge.className}>{badge.label}</Badge>}
            {mine && (
              <Badge className="bg-royal/10 text-royal">you: {mine.toLowerCase()}</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {whenText(startsAt, tz)}
            {venue ? ` · ${venue}` : ""}
            {detail ? ` · ${detail}` : ""}
          </p>
        </div>
        <span className="text-royal">→</span>
      </Card>
    </Link>
  );
}
