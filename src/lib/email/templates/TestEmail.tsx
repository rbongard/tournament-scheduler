import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Text,
} from "@react-email/components";
import { brand } from "@/lib/brand";

export function TestEmail({
  name,
  clubName = brand.clubName,
  logoUrl,
  emoji = "",
}: {
  name?: string;
  clubName?: string;
  logoUrl?: string;
  emoji?: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>{clubName} scheduler email is working</Preview>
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
            {emoji ? `${emoji} ` : ""}It works!
          </Heading>
          <Text>
            {name ? `Hi ${name}, ` : ""}your Resend transactional email pipeline is
            wired up correctly.
          </Text>
          <Text style={{ color: brand.colors.royal, fontSize: 12 }}>{clubName}</Text>
        </Container>
      </Body>
    </Html>
  );
}

export default TestEmail;
