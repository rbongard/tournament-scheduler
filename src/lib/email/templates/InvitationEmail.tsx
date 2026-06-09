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

export function InvitationEmail({
  acceptUrl,
  name,
  clubName = brand.clubName,
  logoUrl,
  emoji = "",
}: {
  acceptUrl: string;
  name?: string;
  clubName?: string;
  logoUrl?: string;
  emoji?: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>You&apos;re invited to {clubName}</Preview>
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
          <Heading style={{ color: brand.colors.navy }}>
            {emoji ? `${emoji} ` : ""}You&apos;re invited!
          </Heading>
          <Text>
            {name ? `Hi ${name}, ` : ""}you&apos;ve been invited to join{" "}
            {clubName}.
          </Text>
          <Button
            href={acceptUrl}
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
            Accept your invitation
          </Button>
          <Text style={{ color: "#888", fontSize: 12, marginTop: 16 }}>
            This invite is tied to your email address and expires in 14 days.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
