import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Text,
} from "@react-email/components";
import { brand } from "@/lib/brand";

export type RegEmailKind =
  | "CONFIRMED"
  | "ALTERNATE"
  | "WAITLIST"
  | "OFFER"
  | "PROMOTED_CONFIRMED"
  | "PROMOTED_ALTERNATE"
  | "WITHDRAWN"
  | "REMOVED"
  | "CANCELLED"
  | "LOCKED"
  | "REMINDER"
  | "RESULTS";

const COPY: Record<RegEmailKind, { heading: string; body: string }> = {
  CONFIRMED: {
    heading: "You're in! ✅",
    body: "Your spot is confirmed. See you on the court!",
  },
  ALTERNATE: {
    heading: "You're an alternate",
    body: "The confirmed roster is full, so you're on the alternate list. We'll email you right away if a spot opens.",
  },
  WAITLIST: {
    heading: "You're on the waitlist",
    body: "Confirmed and alternate slots are full. You're on the waitlist and we'll let you know if you move up.",
  },
  OFFER: {
    heading: "A spot just opened — it's yours to claim ⏳",
    body: "You're next in line and we're holding a confirmed spot for you. Open the tournament and accept before the offer expires, or it passes to the next person.",
  },
  REMINDER: {
    heading: "Tournament reminder",
    body: "This is a friendly reminder about your upcoming confirmed tournament. See you there!",
  },
  RESULTS: {
    heading: "Results are in 🏆",
    body: "This tournament is complete and the final standings are posted. Tap below to see how you finished.",
  },
  PROMOTED_CONFIRMED: {
    heading: "A spot opened — you're confirmed! 🎉",
    body: "Good news: a confirmed spot opened up and it's yours. You're now in the tournament.",
  },
  PROMOTED_ALTERNATE: {
    heading: "You moved up to alternate",
    body: "You've moved from the waitlist to the alternate list — one step closer to a confirmed spot.",
  },
  WITHDRAWN: {
    heading: "You've withdrawn",
    body: "You've been removed from this tournament at your request. You can sign up again while signups are open.",
  },
  REMOVED: {
    heading: "Roster change",
    body: "A host has removed you from this tournament. Reach out to your club if you have questions.",
  },
  CANCELLED: {
    heading: "Tournament cancelled",
    body: "Unfortunately this tournament has been cancelled. Sorry for the inconvenience.",
  },
  LOCKED: {
    heading: "The lineup's set",
    body: "The roster is locked and your spot is confirmed — the schedule is ready. Tap below to see your matches.",
  },
};

export function RegistrationEmail({
  kind,
  tournamentTitle,
  whenText,
  venue,
  url,
  clubName = brand.clubName,
  clubNameFontStack,
  logoUrl,
  emoji = "",
  note,
}: {
  kind: RegEmailKind;
  tournamentTitle: string;
  whenText: string;
  venue?: string | null;
  url: string;
  clubName?: string;
  clubNameFontStack?: string;
  logoUrl?: string;
  emoji?: string;
  note?: string | null;
}) {
  const { heading, body } = COPY[kind];
  const title = emoji ? `${emoji} ${heading}` : heading;
  return (
    <Html>
      <Head />
      <Preview>{`${title} — ${tournamentTitle}`}</Preview>
      <Body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f8fc" }}>
        <Container style={{ padding: "24px", background: "#fff", borderRadius: 8 }}>
          {logoUrl && (
            <Img
              src={logoUrl}
              alt={clubName}
              height={48}
              style={{ height: 48, width: "auto", marginBottom: 12 }}
            />
          )}
          <Heading style={{ color: brand.colors.navy }}>{title}</Heading>
          <Text style={{ fontWeight: 600 }}>{tournamentTitle}</Text>
          <Text style={{ color: "#444", marginTop: -8 }}>
            {whenText}
            {venue ? ` · ${venue}` : ""}
          </Text>
          <Text>{body}</Text>
          {note && (
            <Text style={{ fontWeight: 600 }}>Reason: {note}</Text>
          )}
          <Button
            href={url}
            style={{
              background: brand.colors.royal,
              color: "#fff",
              padding: "10px 18px",
              borderRadius: 6,
              textDecoration: "none",
              display: "inline-block",
              marginTop: 8,
            }}
          >
            View tournament
          </Button>
          <Text
            style={{
              color: "#888",
              fontSize: 12,
              marginTop: 16,
              fontFamily: clubNameFontStack,
            }}
          >
            {clubName}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
