import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  ACTIVITY_CHALLENGES,
  CAREER_STAGES,
  DEFAULT_OWNED_GEAR,
  FIGHTERS,
  GEAR,
  RANK_TIERS,
  TASKS,
  type GearSlot
} from "../src/core/content";

describe("content configuration", () => {
  it("ships the PRD launch roster and gear breadth", () => {
    expect(FIGHTERS.length).toBeGreaterThanOrEqual(10);
    expect(GEAR.length).toBeGreaterThanOrEqual(36);
    expect(new Set(GEAR.map((item) => item.slot))).toEqual(new Set<GearSlot>(["racket", "shoes", "wrist", "jersey", "shuttle"]));
  });

  it("gives every shop item a sellable visual treatment", () => {
    for (const item of GEAR) {
      expect(item.image).toMatch(/^\/gear\/sku\/.+\.jpg$/);
      expect(existsSync(join(process.cwd(), "public", item.image.slice(1)))).toBe(true);
      expect(item.tagline.length).toBeGreaterThanOrEqual(6);
      expect(item.accent).toBeGreaterThan(0);
    }
    expect(new Set(GEAR.map((item) => item.image)).size).toBe(GEAR.length);
    for (const slot of ["racket", "shoes", "wrist", "jersey", "shuttle"] as GearSlot[]) {
      const images = new Set(GEAR.filter((item) => item.slot === slot).map((item) => item.image));
      expect(images.size).toBeGreaterThanOrEqual(4);
    }
  });

  it("supports a diverse selectable character roster", () => {
    expect(new Set(FIGHTERS.map((fighter) => fighter.gender))).toEqual(new Set(["男", "女"]));
    for (const fighter of FIGHTERS) {
      expect(fighter.strengths.length).toBeGreaterThanOrEqual(3);
      expect(fighter.weaknesses.length).toBeGreaterThanOrEqual(2);
      expect(fighter.portrait).toBe(`/fighters/portraits/${fighter.id}.jpg`);
      expect(existsSync(join(process.cwd(), "public", fighter.portrait.slice(1)))).toBe(true);
      expect(fighter.visual.height).toBeGreaterThan(0.9);
      expect(fighter.visual.hairStyle.length).toBeGreaterThan(0);
    }
  });

  it("owns a starter item for every gear slot", () => {
    const starterSlots = new Set(GEAR.filter((item) => DEFAULT_OWNED_GEAR.includes(item.id)).map((item) => item.slot));
    expect(starterSlots).toEqual(new Set<GearSlot>(["racket", "shoes", "wrist", "jersey", "shuttle"]));
  });

  it("keeps ranked tiers sorted by points", () => {
    for (let i = 1; i < RANK_TIERS.length; i += 1) {
      expect(RANK_TIERS[i].minPoints).toBeGreaterThan(RANK_TIERS[i - 1].minPoints);
    }
  });

  it("contains career, activity, and task loops", () => {
    expect(CAREER_STAGES.length).toBeGreaterThanOrEqual(5);
    expect(ACTIVITY_CHALLENGES.length).toBeGreaterThanOrEqual(4);
    expect(TASKS.some((task) => task.metric === "rankedWins")).toBe(true);
    expect(TASKS.some((task) => task.metric === "career")).toBe(true);
    expect(TASKS.some((task) => task.metric === "challenges")).toBe(true);
  });
});
