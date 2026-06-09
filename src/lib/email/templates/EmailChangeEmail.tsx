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

export function EmailChangeEmail({
  newEmail,
  url,
  clubName = brand.clubName,
  logoUrl,
  emoji = "",
}: {
  newEmail: string;
  url: string;
  clubName?: string;
  logoUrl?: string;
  emoji?: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>Confirm your new email address</Preview>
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
            {emoji ? `${emoji} ` : ""}Confirm your new email
          </Heading>
          <Text>
            A request was made to change your {clubName} sign-in email to{" "}
            <strong>{newEmail}</strong>. Confirm below to make the switch — after
            this you&apos;ll sign in with the new address.
          </Text>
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
            Confirm new email
          </Button>
          <Text style={{ color: "#888", fontSize: 12, marginTop: 16 }}>
            If you didn&apos;t request this, you can ignore this email — nothing
            changes until you confirm. This link expires in 24 hours.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
