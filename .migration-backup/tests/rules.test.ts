import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { BadmintonRuleEngine, RULE_CONFIGS } from "../src/core/rules";
import {
  COURT,
  chargedServiceTarget,
  ensureNetClearance,
  heightAtZ,
  poweredBackcourtTarget,
  servicePosition,
  velocityForTarget
} from "../src/core/physics";

describe("BadmintonRuleEngine", () => {
  it("keeps official 21-point games alive at 20:20 and ends by two", () => {
    const engine = new BadmintonRuleEngine(RULE_CONFIGS[0], "home");
    for (let i = 0; i < 20; i += 1) engine.awardPoint("home");
    for (let i = 0; i < 20; i += 1) engine.awardPoint("away");

    expect(engine.snapshot.games[0]).toMatchObject({ home: 20, away: 20 });
    expect(engine.awardPoint("home").gameWon).toBe(false);
    expect(engine.awardPoint("home").gameWon).toBe(true);
    expect(engine.snapshot.games[0].winner).toBe("home");
  });

  it("uses the 30-point cap at 29:29", () => {
    const engine = new BadmintonRuleEngine(RULE_CONFIGS[0], "home");
    for (let i = 0; i < 20; i += 1) {
      engine.awardPoint("home");
      engine.awardPoint("away");
    }
    for (let i = 20; i < 29; i += 1) {
      engine.awardPoint("home");
      engine.awardPoint("away");
    }

    const result = engine.awardPoint("away");
    expect(result.gameWon).toBe(true);
    expect(engine.snapshot.games[0]).toMatchObject({ home: 29, away: 30, winner: "away" });
  });

  it("tracks server and service court from server score", () => {
    const engine = new BadmintonRuleEngine(RULE_CONFIGS[2], "home");
    expect(engine.currentServerCourt()).toBe("right");
    engine.awardPoint("home");
    expect(engine.currentServerCourt()).toBe("left");
    engine.awardPoint("away");
    expect(engine.currentServerCourt()).toBe("left");
  });

  it("finishes best-of-three matches after two games", () => {
    const engine = new BadmintonRuleEngine(RULE_CONFIGS[1], "home");
    for (let i = 0; i < 15; i += 1) engine.awardPoint("home");
    expect(engine.snapshot.matchWinner).toBeUndefined();
    for (let i = 0; i < 15; i += 1) engine.awardPoint("home");
    expect(engine.snapshot.matchWinner).toBe("home");
  });
});

describe("service geometry", () => {
  it("places even-score serves and targets diagonally", () => {
    const server = servicePosition("home", 0);
    const target = chargedServiceTarget("home", 0, 0.65);
    expect(server.x).toBeLessThan(0);
    expect(target.x).toBeGreaterThan(0);
    expect(server.z).toBeGreaterThan(0);
    expect(target.z).toBeLessThan(0);
  });

  it("keeps charged serves above the net", () => {
    const from = new Vector3(-0.95, 1.22, 4.21);
    for (const charge of [0.22, 0.55, 1]) {
      const target = chargedServiceTarget("home", 0, charge);
      const velocity = velocityForTarget(from, target, 0.78 - charge * 0.06);
      ensureNetClearance(from, velocity, 0.1);
      expect(heightAtZ(from, velocity, 0)).toBeGreaterThan(COURT.netHeight);
    }
  });

  it("can raise a low trajectory to clear the net", () => {
    const from = new Vector3(0, 1.1, 4);
    const velocity = new Vector3(0, -0.4, -8);
    ensureNetClearance(from, velocity, 0.18);
    expect(heightAtZ(from, velocity, 0)).toBeGreaterThanOrEqual(COURT.netHeight + 0.17);
  });

  it("lets full-power backcourt shots depend on hitter court position", () => {
    const frontHit = poweredBackcourtTarget("home", 0, 1, 2.2);
    const backHit = poweredBackcourtTarget("home", 0, 1, 5.8);

    expect(frontHit.z).toBeLessThan(-COURT.halfLength);
    expect(backHit.z).toBeGreaterThan(-COURT.halfLength);
    expect(backHit.z).toBeLessThan(-5);
  });
});
