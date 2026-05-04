import { describe, expect, it } from "vitest";
import { DEFAULT_OWNED_GEAR } from "../src/core/content";
import { createDefaultProfile, normalizeProfile } from "../src/profile";

describe("profile persistence shape", () => {
  it("normalizes old local saves with cloud settings and starter gear", () => {
    const profile = normalizeProfile({
      coins: 99,
      ownedGear: ["storm-racket"],
      settings: {
        mode: "ranked",
        ruleId: "official21",
        courtAssist: false,
        sprintAssist: true
      }
    });

    expect(profile.coins).toBe(99);
    expect(profile.settings.mode).toBe("ranked");
    expect(profile.settings.courtAssist).toBe(false);
    for (const item of DEFAULT_OWNED_GEAR) expect(profile.ownedGear).toContain(item);
    expect(profile.ownedGear).toContain("storm-racket");
  });

  it("creates a cloud-ready profile payload", () => {
    const profile = createDefaultProfile();
    expect(profile.settings.ruleId).toBe("official21");
    expect(profile.gear.racket).toBe("starter-racket");
    expect(profile.tasks.tutorial).toEqual({ progress: 0, claimed: false });
  });
});
