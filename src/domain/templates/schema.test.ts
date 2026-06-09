import { describe, it, expect } from "vitest";
import {
  templateInputSchema,
  deriveCapacity,
  TEMPLATE_DEFAULTS,
} from "./schema";

describe("templateInputSchema", () => {
  const valid = { ...TEMPLATE_DEFAULTS, name: "5-Player Mixer" };

  it("accepts a valid template (defaults + name)", () => {
    const r = templateInputSchema.safeParse(valid);
    expect(r.success).toBe(true);
  });

  it("treats the empty-name defaults as a form prefill, not a valid template", () => {
    // TEMPLATE_DEFAULTS intentionally has an empty name to prefill a new form.
    expect(templateInputSchema.safeParse(TEMPLATE_DEFAULTS).success).toBe(false);
  });

  it("coerces string form values (numbers, booleans)", () => {
    const r = templateInputSchema.safeParse({
      ...valid,
      partnerCycles: "2",
      maxPlayers: "8",
      waitlistEnabled: "true",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.partnerCycles).toBe(2);
      expect(r.data.maxPlayers).toBe(8);
      expect(r.data.waitlistEnabled).toBe(true);
    }
  });

  it("rejects maxPlayers < minPlayers", () => {
    const r = templateInputSchema.safeParse({
      ...valid,
      minPlayers: 6,
      maxPlayers: 4,
    });
    expect(r.success).toBe(false);
  });

  it("rejects an invalid reminder offset", () => {
    const r = templateInputSchema.safeParse({
      ...valid,
      reminderOffsets: ["24h", "soon"],
    });
    expect(r.success).toBe(false);
  });

  it("requires a name", () => {
    const r = templateInputSchema.safeParse({ ...valid, name: "  " });
    expect(r.success).toBe(false);
  });

  it("derives capacity from max players", () => {
    expect(deriveCapacity({ maxPlayers: 5 })).toBe(5);
  });
});
