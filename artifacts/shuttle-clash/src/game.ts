import * as THREE from "three";
import { FIGHTERS, type Attributes, type Fighter, type GearItem, type GearSlot, type ShotType } from "./core/content";
import {
  BadmintonRuleEngine,
  RULE_CONFIGS,
  type MatchState,
  type RuleConfig,
  type Side
} from "./core/rules";
import {
  COURT,
  chargedLongServiceTarget,
  chargedShortServiceTarget,
  ensureNetClearance,
  heightAtZ,
  legalServiceLanding,
  SHOT_PROFILES,
  clampToCourt,
  legalLandingForHitter,
  opponentOf,
  poweredBackcourtTarget,
  predictLanding,
  serviceReceiverPosition,
  servicePosition,
  shotTarget,
  sideFromZ,
  sideSign,
  timingQuality,
  velocityForTarget
} from "./core/physics";

export type GameMode = "ai" | "pvp" | "tutorial" | "ranked" | "career" | "challenge";
export type Phase = "idle" | "serving" | "rally" | "point" | "over";
export type SoundCue = "whistle" | "hit" | "smash" | "cheer" | "groan" | "fault";
export type VisualQuality = "auto" | "performance" | "balanced" | "cinematic";
type ResolvedVisualQuality = Exclude<VisualQuality, "auto">;

interface RenderPreset {
  pixelRatioCap: number;
  shadowMapSize: number;
  crowdCount: number;
  spotlights: number;
  futurePoints: number;
}

const RENDER_PRESETS: Record<ResolvedVisualQuality, RenderPreset> = {
  performance: { pixelRatioCap: 1.15, shadowMapSize: 512, crowdCount: 120, spotlights: 3, futurePoints: 42 },
  balanced: { pixelRatioCap: 1.5, shadowMapSize: 1024, crowdCount: 260, spotlights: 5, futurePoints: 58 },
  cinematic: { pixelRatioCap: 2, shadowMapSize: 1536, crowdCount: 420, spotlights: 7, futurePoints: 72 }
};

export interface MatchStats {
  rallies: number;
  longestRally: number;
  smashes: number;
  perfects: number;
  errors: number;
  netFaults: number;
  activeScore: number;
}

export interface GameSnapshot {
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  gamesText: string;
  serveText: string;
  homeStamina: number;
  awayStamina: number;
  timingText: string;
  recommendedShot?: ShotType;
  phase: Phase;
  mode: GameMode;
  visualQuality: VisualQuality;
  activeVisualQuality: ResolvedVisualQuality;
  renderFps: number;
  state: MatchState;
}

export interface MatchEndPayload {
  winner: Side;
  state: MatchState;
  stats: MatchStats;
}

interface ServiceCheck {
  server: Side;
  serverScore: number;
  short: boolean;
}

interface ActorState {
  side: Side;
  fighter: Fighter;
  attributes: Attributes;
  group: THREE.Group;
  velocity: THREE.Vector3;
  stamina: number;
  target?: THREE.Vector3;
  input: THREE.Vector2;
  sprinting: boolean;
}

interface ShuttleState {
  group: THREE.Group;
  velocity: THREE.Vector3;
  lastHitter: Side;
  previousZ: number;
}

interface ShotCommand {
  charge: number;
  aim?: THREE.Vector2;
}

function clampStat(value: number): number {
  return Math.max(35, Math.min(100, value));
}

function applyGear(fighter: Fighter, gear: GearItem[]): Attributes {
  const attributes = { ...fighter.attributes };
  for (const item of gear) {
    for (const [key, value] of Object.entries(item.modifiers) as [keyof Attributes, number][]) {
      attributes[key] = clampStat(attributes[key] + value);
    }
  }
  return attributes;
}

function boostAttributes(attributes: Attributes, amount: number): Attributes {
  return Object.fromEntries(
    Object.entries(attributes).map(([key, value]) => [key, clampStat(value + amount)])
  ) as unknown as Attributes;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function hashText(value: string): number {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

interface ActorAppearance {
  jersey: number;
  jerseyAccent: number;
  shorts: number;
  shoes: number;
  racket: number;
  grip: number;
  wrist: number;
  skin: number;
  hair: number;
  headband: number;
  sleeve: number;
  scale: THREE.Vector3;
  hairStyle: Fighter["visual"]["hairStyle"];
  racketLevel: number;
  shoesLevel: number;
  wristLevel: number;
  jerseyLevel: number;
  racketVariant: number;
  shoesVariant: number;
  jerseyVariant: number;
}

function gearLevel(item: GearItem | undefined): number {
  if (!item) return 0;
  return { 普通: 0, 稀有: 1, 史诗: 2, 传说: 3, 限定: 4 }[item.rarity];
}

function gearTint(item: GearItem | undefined, fallback: number): number {
  if (!item) return fallback;
  if (item.accent) return item.accent;
  const id = item.id;
  if (id.includes("storm") || id.includes("power")) return 0xf05f42;
  if (id.includes("control") || id.includes("feather")) return 0x62d5f7;
  if (id.includes("shield") || id.includes("anchor")) return 0x5f8ff2;
  if (id.includes("champion") || id.includes("final") || id.includes("festival")) return 0xf3ca64;
  if (id.includes("dash") || id.includes("speed")) return 0xf5b84b;
  if (id.includes("cool") || id.includes("focus")) return 0x39c7a5;
  return fallback;
}

function actorAppearance(fighter: Fighter, gear: GearItem[], overrideColor?: number): ActorAppearance {
  const bySlot = Object.fromEntries(gear.map((item) => [item.slot, item])) as Partial<Record<GearSlot, GearItem>>;
  const visual = fighter.visual;
  const jerseyBase = overrideColor ?? fighter.color;
  return {
    jersey: gearTint(bySlot.jersey, jerseyBase),
    jerseyAccent: gearTint(bySlot.jersey, visual.jerseyAccent),
    shorts: visual.shorts,
    shoes: gearTint(bySlot.shoes, 0xeef4ec),
    racket: gearTint(bySlot.racket, 0xf4f7ef),
    grip: gearTint(bySlot.racket, 0x111815),
    wrist: gearTint(bySlot.wrist, 0xf3ca64),
    skin: visual.skin,
    hair: visual.hair,
    headband: visual.headband ?? jerseyBase,
    sleeve: visual.sleeve ?? jerseyBase,
    scale: new THREE.Vector3(1, visual.height, 1),
    hairStyle: visual.hairStyle,
    racketLevel: gearLevel(bySlot.racket),
    shoesLevel: gearLevel(bySlot.shoes),
    wristLevel: gearLevel(bySlot.wrist),
    jerseyLevel: gearLevel(bySlot.jersey),
    racketVariant: bySlot.racket ? hashText(bySlot.racket.id) % 4 : 0,
    shoesVariant: bySlot.shoes ? hashText(bySlot.shoes.id) % 4 : 0,
    jerseyVariant: bySlot.jersey ? hashText(bySlot.jersey.id) % 5 : hashText(fighter.id) % 5
  };
}

function makeStandardMaterial(color: number, roughness = 0.58, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function applyMeshShadows(object: THREE.Object3D, cast = false, receive = false): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = cast;
    child.receiveShadow = receive;
  });
}

function orientBetween(mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
}

function facingOpponentRotation(side: Side): number {
  return side === "home" ? Math.PI : 0;
}

function heldServeShuttlePosition(actor: ActorState): THREE.Vector3 {
  return new THREE.Vector3(
    actor.group.position.x + (actor.side === "home" ? -0.12 : 0.12),
    1.18,
    actor.group.position.z - sideSign(actor.side) * 0.48
  );
}

function formatGames(state: MatchState): string {
  const home = state.games.filter((game) => game.winner === "home").length;
  const away = state.games.filter((game) => game.winner === "away").length;
  return `${home}-${away} 局`;
}

export class ShuttleClashGame {
  onUpdate?: (snapshot: GameSnapshot) => void;
  onToast?: (message: string) => void;
  onMatchEnd?: (payload: MatchEndPayload) => void;
  onSound?: (cue: SoundCue) => void;

  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  private readonly clock = new THREE.Clock();
  private readonly rayClock = new THREE.Clock(false);
  private readonly landingMarker: THREE.Mesh;
  private readonly shuttleShadow: THREE.Mesh;
  private readonly shuttleTetherGeometry = new THREE.BufferGeometry();
  private readonly shuttleTether: THREE.Line;
  private readonly trailGeometry = new THREE.BufferGeometry();
  private readonly trailLine: THREE.Line;
  private readonly futureGeometry = new THREE.BufferGeometry();
  private readonly futureLine: THREE.Line;
  private readonly trail: THREE.Vector3[] = Array.from({ length: 36 }, () => new THREE.Vector3());
  private readonly brandTextureCache = new Map<string, THREE.CanvasTexture>();
  private readonly cameraDesired = new THREE.Vector3();
  private readonly cameraLook = new THREE.Vector3();
  private readonly futurePoint = new THREE.Vector3();
  private readonly futureVelocity = new THREE.Vector3();
  private readonly shuttleBefore = new THREE.Vector3();
  private readonly shuttleVelocityBefore = new THREE.Vector3();
  private readonly landingScratch = new THREE.Vector3();
  private readonly arenaScoreCanvas: HTMLCanvasElement;
  private readonly arenaScoreTexture: THREE.CanvasTexture;
  private readonly hitFlash: THREE.Mesh;
  private readonly smashLineGeometry = new THREE.BufferGeometry();
  private readonly smashLines: THREE.LineSegments;
  private readonly smashLineScratchA = new THREE.Vector3();
  private readonly smashLineScratchB = new THREE.Vector3();
  private readonly smashLineDirection = new THREE.Vector3();
  private readonly smashLineLateral = new THREE.Vector3();

  private frameId = 0;
  private ruleConfig: RuleConfig = RULE_CONFIGS[0];
  private rules = new BadmintonRuleEngine(this.ruleConfig, "home");
  private phase: Phase = "idle";
  private mode: GameMode = "ai";
  private aiDifficulty = 1;
  private visualQuality: VisualQuality = "auto";
  private activeVisualQuality: ResolvedVisualQuality = "balanced";
  private renderFps = 60;
  private fpsWindow = 0;
  private fpsFrames = 0;
  private lastQualityChange = 0;
  private crowdBodies?: THREE.InstancedMesh;
  private crowdHeads?: THREE.InstancedMesh;
  private spotlights: THREE.SpotLight[] = [];
  private spotlightBeams: THREE.Object3D[] = [];
  private mainShadowLight?: THREE.DirectionalLight;
  private currentPixelRatioCap = 0;
  private assist = true;
  private sprintAssist = true;
  private lastTiming = "READY";
  private nextServeTimer = 0;
  private hitCooldown = 0;
  private hitFlashTimer = 0;
  private hitFlashDuration = 0;
  private hitFlashBaseScale = 1;
  private smashLineTimer = 0;
  private smashLineDuration = 0;
  private cameraImpulse = 0;
  private scoreCameraTimer = 0;
  private pointMessageTimer = 0;
  private manualShotAt = 0;
  private homeAim = new THREE.Vector2(0, -0.75);
  private rallyHits = 0;
  private pendingPoint = false;
  private serviceCheck?: ServiceCheck;
  private arenaScoreKey = "";

  private stats: MatchStats = {
    rallies: 0,
    longestRally: 0,
    smashes: 0,
    perfects: 0,
    errors: 0,
    netFaults: 0,
    activeScore: 0
  };

  private home: ActorState;
  private away: ActorState;
  private shuttle: ShuttleState;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch {
      console.warn("WebGL not available — 3D rendering disabled.");
    }
    this.renderer = renderer;
    this.scene.background = new THREE.Color(0x07100d);
    this.scene.fog = new THREE.Fog(0x07100d, 24, 62);
    this.arenaScoreCanvas = document.createElement("canvas");
    this.arenaScoreCanvas.width = 512;
    this.arenaScoreCanvas.height = 192;
    this.arenaScoreTexture = new THREE.CanvasTexture(this.arenaScoreCanvas);
    this.arenaScoreTexture.colorSpace = THREE.SRGBColorSpace;
    this.arenaScoreTexture.anisotropy = 2;
    this.drawArenaScoreboard();
    this.applyRenderQuality(true);

    this.home = this.createActor("home", FIGHTERS[0], []);
    this.away = this.createActor("away", FIGHTERS[2], []);
    this.shuttle = this.createShuttle();
    this.landingMarker = this.createLandingMarker();
    this.shuttleShadow = this.createShuttleShadow();
    this.shuttleTether = this.createShuttleTether();
    this.trailLine = this.createTrailLine();
    this.futureLine = this.createFutureLine();
    this.hitFlash = this.createHitFlash();
    this.smashLines = this.createSmashLines();

    this.buildScene();
    this.resize();
    window.addEventListener("resize", this.resize);
    this.frameId = requestAnimationFrame(this.tick);
  }

  setLoadout(fighter: Fighter, gear: GearItem[]): void {
    this.home.fighter = fighter;
    this.home.attributes = applyGear(fighter, gear);
    this.applyActorAppearance(this.home, fighter, gear);
    this.applyShuttleAppearance(gear);
    this.emitUpdate();
  }

  setRule(ruleId: RuleConfig["id"]): void {
    this.ruleConfig = RULE_CONFIGS.find((rule) => rule.id === ruleId) ?? RULE_CONFIGS[0];
    this.rules = new BadmintonRuleEngine(this.ruleConfig, "home");
    this.phase = "idle";
    this.emitUpdate();
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode === "tutorial" || mode === "challenge") this.ruleConfig = RULE_CONFIGS[2];
    this.rules = new BadmintonRuleEngine(this.ruleConfig, "home");
    this.aiDifficulty = mode === "tutorial" ? 0.68 : mode === "ranked" ? 1.58 : mode === "career" ? 1.42 : mode === "challenge" ? 1.66 : 1.28;
    this.away.fighter =
      mode === "ranked" ? FIGHTERS[4] : mode === "career" ? FIGHTERS[3] : mode === "challenge" ? FIGHTERS[1] : mode === "ai" ? FIGHTERS[2] : FIGHTERS[1];
    const baseAttributes =
      mode === "tutorial"
        ? { ...FIGHTERS[0].attributes, speed: 56, reaction: 52, defense: 50 }
        : boostAttributes(applyGear(this.away.fighter, []), Math.round((this.aiDifficulty - 1) * 24));
    this.away.attributes = baseAttributes;
    this.applyActorAppearance(this.away, this.away.fighter, [], mode === "pvp" ? 0xf3ca64 : undefined);
    this.emitUpdate();
  }

  setVisualQuality(quality: VisualQuality): void {
    this.visualQuality = quality;
    if (quality !== "auto") this.activeVisualQuality = quality;
    this.applyRenderQuality(true);
    this.emitUpdate();
  }

  setAssist(enabled: boolean): void {
    this.assist = enabled;
  }

  setSprintAssist(enabled: boolean): void {
    this.sprintAssist = enabled;
  }

  setJoystick(x: number, y: number): void {
    this.home.input.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    if (this.home.input.length() > 0.18) this.homeAim.copy(this.home.input);
  }

  setOpponentInput(x: number, y: number): void {
    this.away.input.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
  }

  setSprint(active: boolean): void {
    this.home.sprinting = active;
  }

  setOpponentSprint(active: boolean): void {
    this.away.sprinting = active;
  }

  startMatch(firstServer?: Side): void {
    this.rules = new BadmintonRuleEngine(this.ruleConfig, firstServer ?? (Math.random() > 0.5 ? "home" : "away"));
    this.phase = "serving";
    this.stats = { rallies: 0, longestRally: 0, smashes: 0, perfects: 0, errors: 0, netFaults: 0, activeScore: 0 };
    this.home.stamina = 100;
    this.away.stamina = this.mode === "tutorial" ? 86 : 100;
    this.home.group.position.set(0, 0, 4.15);
    this.away.group.position.set(0, 0, -4.15);
    this.setupServe();
    this.toast(this.rules.snapshot.server === "home" ? "轮到你发球" : "对手发球");
    this.emitUpdate();
  }

  playerShot(type: ShotType, charge = 0.58): void {
    this.manualShotAt = performance.now();
    if (this.phase === "idle" || this.phase === "over") {
      this.startMatch();
      return;
    }
    if (this.phase === "serving" && this.rules.snapshot.server === "home") {
      this.performShot("home", type, true, { charge, aim: this.homeAim.clone() });
      return;
    }
    if (this.phase !== "rally") return;
    if (!this.performShot("home", type, true, { charge, aim: this.homeAim.clone() })) this.toast("差一点");
  }

  opponentShot(type: ShotType, charge = 0.62): void {
    if (this.mode !== "pvp") return;
    if (this.phase === "serving" && this.rules.snapshot.server === "away") {
      this.performShot("away", type, true, { charge });
      return;
    }
    if (this.phase === "rally") this.performShot("away", type, true, { charge });
  }

  isPlayerShotAvailable(): boolean {
    if (this.phase === "serving") return this.rules.snapshot.server === "home";
    if (this.phase !== "rally" || this.shuttle.lastHitter === "home") return false;
    if (sideFromZ(this.shuttle.group.position.z) !== "home") return false;
    return timingQuality(this.distanceToShuttle(this.home), this.home.attributes.reaction, this.home.stamina) > 0.12;
  }

  snapshot(): GameSnapshot {
    const state = this.rules.snapshot;
    const game = state.games[state.games.length - 1];
    const court = this.rules.currentServerCourt() === "right" ? "右区" : "左区";
    return {
      homeName: this.home.fighter.name,
      awayName:
        this.mode === "pvp"
          ? "本地玩家"
          : this.mode === "tutorial"
            ? "教学陪练"
            : this.mode === "ranked"
              ? "排位 AI"
              : this.mode === "career"
                ? "生涯对手"
                : this.mode === "challenge"
                  ? "活动 Boss"
                  : "校队 AI",
      homeScore: game.home,
      awayScore: game.away,
      gamesText: formatGames(state),
      serveText: `${state.server === "home" ? "你" : "对手"} ${court}发球`,
      homeStamina: this.home.stamina,
      awayStamina: this.away.stamina,
      timingText: this.lastTiming,
      recommendedShot: this.recommendedShot(),
      phase: this.phase,
      mode: this.mode,
      visualQuality: this.visualQuality,
      activeVisualQuality: this.activeVisualQuality,
      renderFps: Math.round(this.renderFps),
      state
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId);
    window.removeEventListener("resize", this.resize);
    for (const texture of this.brandTextureCache.values()) texture.dispose();
    this.arenaScoreTexture.dispose();
    this.renderer?.dispose();
  }

  private readonly tick = () => {
    const dt = Math.min(0.033, this.clock.getDelta());
    this.trackFrameRate(dt);
    this.update(dt);
    this.renderer?.render(this.scene, this.camera);
    this.frameId = requestAnimationFrame(this.tick);
  };

  private readonly resize = () => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyRenderQuality();
    this.renderer?.setSize(width, height, false);
  };

  private update(dt: number): void {
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.pointMessageTimer = Math.max(0, this.pointMessageTimer - dt);
    this.updateActors(dt);
    this.updateShuttle(dt);
    this.updateFeedback(dt);
    this.updateCamera(dt);
    this.updateTrail();
    this.emitUpdate();
  }

  private updateActors(dt: number): void {
    this.updateActor(this.home, dt);
    if (this.mode === "pvp") this.updateActor(this.away, dt);
    else this.updateAi(dt);
  }

  private updateActor(actor: ActorState, dt: number): void {
    const attr = actor.attributes;
    let input = actor.input.clone();
    const manualInputLength = input.length();
    if (input.length() > 1) input.normalize();

    let incomingLanding: THREE.Vector3 | undefined;
    if ((this.assist || this.sprintAssist) && actor.side === "home" && this.phase === "rally" && this.shuttle.lastHitter !== "home") {
      const landing = predictLanding(this.shuttle.group.position, this.shuttle.velocity);
      incomingLanding = landing;
      if (sideFromZ(landing.z) === "home") {
        const toBall = new THREE.Vector2(landing.x - actor.group.position.x, landing.z - actor.group.position.z);
        if (this.assist && input.length() < 0.32 && toBall.length() > 0.2) {
          input = toBall.normalize().multiplyScalar(0.55);
        }
      }
    }

    const recoveryVector = incomingLanding
      ? new THREE.Vector2(incomingLanding.x - actor.group.position.x, incomingLanding.z - actor.group.position.z)
      : undefined;
    const needsRecovery =
      incomingLanding !== undefined && recoveryVector !== undefined && sideFromZ(incomingLanding.z) === "home" && recoveryVector.length() > 1.1;
    const autoSprint = this.sprintAssist && needsRecovery && input.length() > 0.18 && actor.stamina > 18;
    const sprint = (actor.sprinting || autoSprint) && actor.stamina > 6;
    const speed = (2.75 + (attr.speed - 55) * 0.028) * (sprint ? 1.42 : 1);
    actor.velocity.set(input.x * speed, 0, input.y * speed);
    actor.group.position.addScaledVector(actor.velocity, dt);
    actor.group.position.x = Math.max(-COURT.halfWidth + 0.35, Math.min(COURT.halfWidth - 0.35, actor.group.position.x));
    const minZ = actor.side === "home" ? 0.42 : -COURT.halfLength + 0.72;
    const maxZ = actor.side === "home" ? COURT.halfLength - 0.72 : -0.42;
    actor.group.position.z = Math.max(minZ, Math.min(maxZ, actor.group.position.z));

    const serving = this.phase === "serving" && this.rules.snapshot.server === actor.side;
    const defaultFacingNet = serving || manualInputLength <= 0.06 || (actor.side === "home" && this.phase === "rally" && this.shuttle.lastHitter !== "home");
    if (defaultFacingNet) {
      const faceNetRotation = facingOpponentRotation(actor.side);
      actor.group.rotation.y += (faceNetRotation - actor.group.rotation.y) * Math.min(1, dt * (serving ? 8 : 5));
      if (input.length() > 0.06) actor.stamina -= dt * (sprint ? 7.4 : 2.4);
      else actor.stamina += dt * (4.2 + (attr.stamina - 60) * 0.035);
    } else if (input.length() > 0.06) {
      actor.group.rotation.y = Math.atan2(input.x, input.y);
      actor.stamina -= dt * (sprint ? 7.4 : 2.4);
    } else {
      const idleRotation = facingOpponentRotation(actor.side);
      actor.group.rotation.y += (idleRotation - actor.group.rotation.y) * Math.min(1, dt * 4);
      actor.stamina += dt * (4.2 + (attr.stamina - 60) * 0.035);
    }
    actor.stamina = Math.max(0, Math.min(100, actor.stamina));
  }

  private updateAi(dt: number): void {
    const actor = this.away;
    const attr = actor.attributes;
    const landing = predictLanding(this.shuttle.group.position, this.shuttle.velocity);
    const desired = new THREE.Vector3(0, 0, -4.15);
    const pressure =
      this.rules.isGamePoint("home") || this.rules.isMatchPoint("home") || this.rules.isGamePoint("away") || this.rules.isMatchPoint("away");

    if (this.phase === "rally" && this.shuttle.lastHitter !== "away" && sideFromZ(landing.z) === "away") {
      desired.copy(landing);
      desired.z = Math.min(-0.42, Math.max(-COURT.halfLength + 0.54, desired.z));
      const preparation = Math.max(0.08, 0.4 / this.aiDifficulty);
      desired.x += randomBetween(-0.28, 0.28) * (this.mode === "tutorial" ? 1.8 : preparation);
      if (this.aiDifficulty > 1.35 && this.shuttle.group.position.y > 2.2) {
        desired.z = Math.min(desired.z + 0.18, -0.52);
      }
    } else if (this.phase === "rally" && this.shuttle.lastHitter === "away") {
      desired.x = Math.max(-0.86, Math.min(0.86, -this.home.group.position.x * (this.aiDifficulty > 1.35 ? 0.28 : 0.2)));
      desired.z = this.home.group.position.z < 2.8 ? -4.9 : this.home.group.position.z > 4.8 ? -3.35 : -3.85;
    }

    const toTarget = new THREE.Vector2(desired.x - actor.group.position.x, desired.z - actor.group.position.z);
    if (toTarget.length() > 0.16) actor.input.copy(toTarget.normalize());
    else actor.input.set(0, 0);

    const sprintDistance = pressure ? 0.85 : this.aiDifficulty > 1.35 ? 1.02 : 1.42;
    actor.sprinting = toTarget.length() > sprintDistance && actor.stamina > (pressure ? 8 : 12);
    this.updateActor(actor, dt);

    if (this.phase === "serving" && this.rules.snapshot.server === "away") {
      this.nextServeTimer -= dt;
      if (this.nextServeTimer <= 0) this.performShot("away", "clear", false, { charge: pressure ? 0.78 : 0.7 });
    }

    if (this.phase === "rally" && this.shuttle.lastHitter !== "away" && this.hitCooldown <= 0) {
      const distance = this.distanceToShuttle(actor);
      const quality = timingQuality(distance, attr.reaction, actor.stamina);
      const threshold = (this.mode === "tutorial" ? 0.42 : pressure ? 0.12 : 0.16) / this.aiDifficulty;
      if (quality > threshold && this.shuttle.group.position.y < (this.aiDifficulty > 1.35 ? 3.75 : 3.45)) {
        const type = this.chooseAiShot();
        const charge =
          type === "clear" || type === "lift"
            ? randomBetween(0.68, pressure ? 0.96 : 0.92)
            : type === "smash"
              ? randomBetween(0.72, pressure ? 0.98 : 0.94)
              : randomBetween(0.58, pressure ? 0.88 : 0.82);
        this.performShot("away", type, false, { charge });
      }
    }
  }

  private updateShuttle(dt: number): void {
    if (this.phase === "point") {
      this.nextServeTimer -= dt;
      if (this.nextServeTimer <= 0 && !this.rules.snapshot.matchWinner) this.setupServe();
      return;
    }

    if (this.phase === "serving") {
      const server = this.rules.snapshot.server;
      const actor = server === "home" ? this.home : this.away;
      this.shuttle.group.position.copy(heldServeShuttlePosition(actor));
      this.shuttle.velocity.set(0, 0, 0);
      this.shuttle.previousZ = this.shuttle.group.position.z;
      return;
    }

    if (this.phase === "idle" || this.phase === "over") {
      this.shuttle.previousZ = this.shuttle.group.position.z;
      return;
    }

    const before = this.shuttleBefore.copy(this.shuttle.group.position);
    const velocityBefore = this.shuttleVelocityBefore.copy(this.shuttle.velocity);
    this.shuttle.previousZ = before.z;
    this.shuttle.group.position.addScaledVector(this.shuttle.velocity, dt);
    this.shuttle.velocity.y -= COURT.gravity * dt;
    const drag = Math.pow(0.986, dt * 60);
    this.shuttle.velocity.x *= drag;
    this.shuttle.velocity.z *= drag;

    if (this.shuttle.previousZ * this.shuttle.group.position.z <= 0 && heightAtZ(before, velocityBefore, 0) < COURT.netHeight) {
      this.stats.netFaults += 1;
      this.concludePoint(opponentOf(this.shuttle.lastHitter), this.serviceCheck ? "发球下网" : "触网");
      return;
    }

    if (this.assist && this.shuttle.lastHitter !== "home" && this.hitCooldown <= 0) {
      const distance = this.distanceToShuttle(this.home);
      const quality = timingQuality(distance, this.home.attributes.reaction, this.home.stamina);
      const idleLongEnough = performance.now() - this.manualShotAt > 340;
      if (idleLongEnough && quality > 0.56 && this.shuttle.group.position.y < 1.7) {
        this.performShot("home", this.recommendedShot() ?? "lift", false, { charge: 0.62, aim: this.homeAim.clone() });
      }
    }

    if (this.shuttle.group.position.y <= 0.04) {
      const landing = this.landingScratch.copy(this.shuttle.group.position);
      const serviceCheck = this.serviceCheck;
      const legal = serviceCheck
        ? legalServiceLanding(landing, serviceCheck.server, serviceCheck.serverScore)
        : legalLandingForHitter(landing, this.shuttle.lastHitter);
      const winner = legal ? this.shuttle.lastHitter : opponentOf(this.shuttle.lastHitter);
      this.concludePoint(winner, legal ? "落点得分" : serviceCheck ? this.serviceFaultReason(landing, serviceCheck) : "出界");
    }
  }

  private performShot(side: Side, type: ShotType, manual: boolean, command: ShotCommand = { charge: 0.58 }): boolean {
    if (this.hitCooldown > 0 || this.phase === "point" || this.phase === "over") return false;
    const actor = side === "home" ? this.home : this.away;
    const serving = this.phase === "serving" && this.rules.snapshot.server === side;
    const distance = serving ? 0.1 : this.distanceToShuttle(actor);
    const charge = Math.max(0.12, Math.min(1, command.charge));
    const quality = serving ? 0.92 : timingQuality(distance, actor.attributes.reaction, actor.stamina);
    const shortServe = serving && (type === "drop" || type === "net");
    const actualType = serving ? (shortServe ? "net" : "clear") : type;

    if (!serving) {
      if (this.shuttle.lastHitter === side) return false;
      if (sideFromZ(this.shuttle.group.position.z) !== side) return false;
      if (quality < 0.12) {
        if (manual && side === "home") this.toast("未形成击球");
        return false;
      }
    }

    const profile = SHOT_PROFILES[actualType];
    const underhitNetShot = actualType === "net" && charge < 0.13;
    const netClearance = actualType === "net" ? 0.085 + Math.min(0.18, Math.max(0, charge - 0.13) * 0.17) : undefined;
    const from = actor.group.position.clone();
    from.y = serving ? 1.22 : Math.max(1.08, Math.min(2.85, this.shuttle.group.position.y));
    if (actualType === "smash") from.y = Math.max(from.y, 2.45);
    from.z -= sideSign(side) * (serving ? 0.5 : 0.34);
    this.shuttle.group.position.copy(from);

    const serverScore = this.rules.currentGame()[side];
    const target = serving
      ? shortServe
        ? chargedShortServiceTarget(side, serverScore, charge, command.aim?.x ?? 0)
        : chargedLongServiceTarget(side, serverScore, charge, command.aim?.x ?? 0)
      : this.pickTarget(side, actualType, quality, manual, charge, command.aim);
    const powerBonus = (actor.attributes.power - 60) * 0.0025;
    const chargeSpeed = actualType === "clear" || actualType === "lift" ? 0.94 - charge * 0.08 : 1.08 - charge * 0.18;
    let flightTime = profile.flightTime * (1.04 - powerBonus) * (1.12 - quality * 0.12) * chargeSpeed;
    flightTime = Math.max(actualType === "smash" ? 0.54 : 0.46, flightTime);
    if (serving) flightTime = shortServe ? 0.58 + charge * 0.2 : 0.84 - charge * 0.06;

    this.shuttle.velocity.copy(velocityForTarget(from, target, flightTime));
    const underhitShortServe = shortServe && charge < 0.2;
    if (!underhitNetShot && !underhitShortServe) {
      ensureNetClearance(from, this.shuttle.velocity, actualType === "smash" ? 0.06 : serving ? (shortServe ? 0.025 + charge * 0.1 : 0.1) : (netClearance ?? 0.18));
    }
    if (actualType === "smash") this.shuttle.velocity.y -= Math.min(0.42, 0.12 + quality * 0.18 + charge * 0.12);
    if (!underhitNetShot && !underhitShortServe) {
      ensureNetClearance(from, this.shuttle.velocity, actualType === "smash" ? 0.04 : serving ? (shortServe ? 0.02 + charge * 0.08 : 0.1) : (netClearance ?? 0.16));
    }
    this.shuttle.lastHitter = side;
    this.serviceCheck = serving ? { server: side, serverScore, short: shortServe } : undefined;
    this.hitCooldown = 0.28;
    this.phase = "rally";
    this.rallyHits += 1;
    this.stats.longestRally = Math.max(this.stats.longestRally, this.rallyHits);
    this.stats.activeScore += side === "home" ? 1 : 0;
    this.lastTiming = `${this.grade(quality)} ${Math.round(charge * 100)}%`;
    if (quality > 0.84 && side === "home") this.stats.perfects += 1;
    if (actualType === "smash" && side === "home") this.stats.smashes += 1;
    actor.stamina -= profile.staminaCost * (0.82 + charge * 0.5) * (1.16 - quality * 0.24) * (actualType === "smash" ? 1.08 : 1);
    actor.stamina = Math.max(0, actor.stamina);
    this.flashRacket(actor, actualType);
    this.triggerHitFeedback(from, actualType, side, quality, charge);
    this.emitSound(actualType === "smash" ? "smash" : "hit");
    return true;
  }

  private pickTarget(side: Side, type: ShotType, quality: number, manual: boolean, charge: number, aim?: THREE.Vector2): THREE.Vector3 {
    const actor = side === "home" ? this.home : this.away;
    let xBias = 0;
    let depthBias = 0;

    if (side === "home") {
      const shotAim = aim && aim.length() > 0.12 ? aim : this.homeAim;
      xBias = Math.abs(shotAim.x) > 0.12 ? shotAim.x : randomBetween(-0.4, 0.4);
      depthBias = Math.abs(shotAim.y) > 0.12 ? -shotAim.y : 0.35;
    } else {
      const openCourtX = this.home.group.position.x >= 0 ? -1 : 1;
      const fatiguePressure = Math.max(0, (48 - this.home.stamina) / 48);
      const lateralNoise = this.aiDifficulty > 1.35 ? 0.07 : 0.16;
      xBias = Math.max(
        -1,
        Math.min(1, -this.home.group.position.x / COURT.halfWidth + openCourtX * fatiguePressure * 0.42 + randomBetween(-lateralNoise, lateralNoise))
      );
      if (type === "drop" || type === "net") {
        depthBias = this.home.group.position.z > 4.55 ? randomBetween(-1, -0.48) : randomBetween(-0.46, 0.18);
      } else if (type === "clear" || type === "lift") {
        depthBias = this.home.group.position.z < 2.85 ? randomBetween(0.62, 1) : randomBetween(0.18, 0.82);
      } else {
        depthBias = this.home.group.position.z > 4.55 ? randomBetween(-0.38, 0.18) : randomBetween(0.22, 0.92);
      }
      if (this.home.stamina < 42) depthBias = Math.max(depthBias, randomBetween(0.48, 1));
    }

    depthBias = Math.max(-1, Math.min(1, depthBias));
    if (type === "net") {
      const attackSide = sideSign(opponentOf(side));
      const netDepth = charge < 0.13 ? 0.34 : 0.58 + charge * 1.08 + depthBias * 0.08;
      const target = new THREE.Vector3(xBias * (COURT.halfWidth - 0.5), 0.06, attackSide * Math.max(0.52, Math.min(2.04, netDepth)));
      if (charge < 0.13) target.z = sideSign(side) * randomBetween(0.06, 0.18);
      return target;
    }
    const target =
      type === "clear" || type === "lift"
        ? poweredBackcourtTarget(side, xBias, charge, actor.group.position.z, depthBias)
        : shotTarget(type, side, xBias, Math.max(-1, Math.min(1, depthBias + (charge - 0.55) * 0.58)));
    const powerCanGoOut = manual && (type === "clear" || type === "lift") && Math.abs(target.z) > COURT.halfLength;
    const attr = actor.attributes;
    const risk = SHOT_PROFILES[type].risk + Math.max(0, 68 - attr.control) / 150 + Math.max(0, 38 - actor.stamina) / 220;
    const manualModifier = manual ? 1 : Math.max(0.16, 0.32 / this.aiDifficulty);
    const chargeRisk = charge > 0.9 ? (charge - 0.9) * 0.28 : charge < 0.18 ? 0.04 : 0;
    const errorChance = ((1 - quality) * 0.14 + risk * 0.25 + chargeRisk) * manualModifier;
    let forcedError = false;

    if (Math.random() < errorChance) {
      forcedError = true;
      this.stats.errors += side === "home" ? 1 : 0;
      const direction = Math.random() > 0.5 ? 1 : -1;
      if (Math.random() < 0.62) {
        target.x += direction * randomBetween(0.35, 1.2);
      } else {
        target.z = sideSign(opponentOf(side)) * randomBetween(COURT.halfLength + 0.16, COURT.halfLength + 0.8);
      }
      if (manual && type === "drop" && quality < 0.22) {
        target.z = sideSign(side) * randomBetween(0.12, 0.34);
      }
    }

    if ((!manual || quality > 0.48) && !powerCanGoOut && !forcedError) clampToCourt(target, 0.22);
    return target;
  }

  private serviceFaultReason(landing: THREE.Vector3, check: ServiceCheck): string {
    if (sideFromZ(landing.z) !== opponentOf(check.server)) return "发球下网";
    if (Math.abs(landing.z) < 1.98) return check.short ? "短发不到前发球线" : "发球不到中区";
    if (Math.abs(landing.z) > COURT.halfLength) return "长发出底线";
    const right = check.serverScore % 2 === 0;
    if ((right && landing.x < 0) || (!right && landing.x > 0)) return "发球未进斜对角";
    return "发球出界";
  }

  private concludePoint(winner: Side, reason: string): void {
    if (this.pendingPoint) return;
    this.pendingPoint = true;
    this.phase = "point";
    this.stats.rallies += 1;
    const result = this.rules.awardPoint(winner);
    const label = winner === "home" ? "你得分" : "对手得分";
    this.toast(`${label} · ${reason}`);
    this.scoreCameraTimer = Math.max(this.scoreCameraTimer, result.gameWon ? 1.3 : 0.9);
    this.cameraImpulse = Math.max(this.cameraImpulse, result.gameWon ? 0.55 : 0.28);
    const wasFault = reason.includes("出界") || reason.includes("下网") || reason.includes("不到") || reason.includes("未进") || reason.includes("触网");
    if (wasFault) this.emitSound(winner === "home" ? "cheer" : "groan");
    else if (this.rallyHits >= 8 || reason.includes("落点")) this.emitSound("cheer");
    this.rallyHits = 0;
    this.serviceCheck = undefined;
    this.home.stamina = Math.min(100, this.home.stamina + 12);
    this.away.stamina = Math.min(100, this.away.stamina + 12);

    if (result.matchWon) {
      this.phase = "over";
      this.onMatchEnd?.({ winner, state: result.state, stats: { ...this.stats } });
    } else {
      this.nextServeTimer = result.gameWon ? 2.1 : 1.35;
    }

    window.setTimeout(() => {
      this.pendingPoint = false;
    }, 140);
  }

  private setupServe(): void {
    const state = this.rules.snapshot;
    const server = state.server;
    const score = this.rules.currentGame()[server];
    const pos = servicePosition(server, score);
    this.phase = "serving";
    this.rallyHits = 0;
    this.shuttle.velocity.set(0, 0, 0);
    this.shuttle.lastHitter = opponentOf(server);
    const receiver = serviceReceiverPosition(server, score);
    this.home.group.position.set(server === "home" ? pos.x : receiver.x, 0, server === "home" ? 4.3 : receiver.z);
    this.away.group.position.set(server === "away" ? pos.x : receiver.x, 0, server === "away" ? -4.3 : receiver.z);
    this.home.group.rotation.y = facingOpponentRotation("home");
    this.away.group.rotation.y = facingOpponentRotation("away");
    this.shuttle.group.position.copy(heldServeShuttlePosition(server === "home" ? this.home : this.away));
    this.shuttle.previousZ = this.shuttle.group.position.z;
    this.serviceCheck = undefined;
    this.nextServeTimer = server === "away" ? 0.9 : 0;
    this.emitSound("whistle");
  }

  private recommendedShot(): ShotType | undefined {
    if (this.phase === "serving" && this.rules.snapshot.server === "home") return "clear";
    if (this.phase !== "rally" || this.shuttle.lastHitter === "home") return undefined;
    const y = this.shuttle.group.position.y;
    const z = this.shuttle.group.position.z;
    if (z < 0.3) return undefined;
    if (y > 2.6) return "smash";
    if (z < 1.25) return "lift";
    if (this.away.group.position.z < -5.15) return "drop";
    return "drive";
  }

  private chooseAiShot(): ShotType {
    const attr = this.away.attributes;
    const tired = this.away.stamina < 35;
    const pressure =
      this.rules.isGamePoint("home") || this.rules.isMatchPoint("home") || this.rules.isGamePoint("away") || this.rules.isMatchPoint("away");
    const homeFront = this.home.group.position.z < 2.35;
    const homeBack = this.home.group.position.z > 4.9;
    const homeWide = Math.abs(this.home.group.position.x) > 1.35;
    const highBall = this.shuttle.group.position.y > 2.35;
    const fatiguedHome = this.home.stamina < 44;
    const choices: ShotType[] = [];
    if (homeFront) choices.push("clear", "clear", "lift", "drive");
    if (homeBack) choices.push("drop", "net", "drop", "drive");
    if (homeWide) choices.push("drive", "drop", "clear");
    if (!tired && highBall && attr.power > 68) choices.push("smash", "smash", "smash", "drive");
    if (attr.control > 70) choices.push("drop", "net", "drive", "clear");
    if (fatiguedHome) choices.push("clear", "smash", "drive", "drop");
    if (pressure) choices.push("clear", "lift", "drive", "smash");
    choices.push("clear", "lift", "drive", this.aiDifficulty > 1.35 ? "drop" : "clear");
    return choices[Math.floor(Math.random() * choices.length)];
  }

  private distanceToShuttle(actor: ActorState): number {
    const dx = this.shuttle.group.position.x - actor.group.position.x;
    const dz = this.shuttle.group.position.z - actor.group.position.z;
    const dy = Math.max(0, Math.abs(this.shuttle.group.position.y - 1.28) - 0.38);
    return Math.sqrt(dx * dx + dz * dz + dy * dy * 0.55);
  }

  private grade(quality: number): string {
    if (quality > 0.86) return "完美";
    if (quality > 0.64) return "良好";
    if (quality > 0.38) return "勉强";
    return "危险";
  }

  private emitUpdate(): void {
    this.drawArenaScoreboard();
    this.onUpdate?.(this.snapshot());
  }

  private toast(message: string): void {
    this.onToast?.(message);
  }

  private emitSound(cue: SoundCue): void {
    this.onSound?.(cue);
  }

  private renderPreset(): RenderPreset {
    return RENDER_PRESETS[this.activeVisualQuality];
  }

  private trackFrameRate(dt: number): void {
    this.fpsWindow += dt;
    this.fpsFrames += 1;
    if (this.fpsWindow < 2.2) return;
    this.renderFps = this.fpsFrames / this.fpsWindow;
    this.fpsWindow = 0;
    this.fpsFrames = 0;
    if (this.visualQuality !== "auto") return;

    const now = performance.now();
    if (now - this.lastQualityChange < 5200) return;
    const previous = this.activeVisualQuality;
    if (this.renderFps < 48 && this.activeVisualQuality !== "performance") {
      this.activeVisualQuality = this.activeVisualQuality === "cinematic" ? "balanced" : "performance";
    } else if (this.renderFps > 58 && this.activeVisualQuality === "performance") {
      this.activeVisualQuality = "balanced";
    }
    if (previous !== this.activeVisualQuality) {
      this.lastQualityChange = now;
      this.applyRenderQuality(true);
    }
  }

  private applyRenderQuality(force = false): void {
    const preset = this.renderPreset();
    const viewportWidth = this.canvas.clientWidth || window.innerWidth;
    const viewportHeight = this.canvas.clientHeight || window.innerHeight;
    const mobileViewport = Math.min(viewportWidth, viewportHeight) < 760;
    const cap = Math.min(preset.pixelRatioCap, mobileViewport ? 1.35 : preset.pixelRatioCap);
    if (force || Math.abs(cap - this.currentPixelRatioCap) > 0.02) {
      this.currentPixelRatioCap = cap;
      this.renderer?.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    }
    if (this.mainShadowLight) {
      this.mainShadowLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.mainShadowLight.shadow.camera.near = 0.5;
      this.mainShadowLight.shadow.camera.far = 36;
      this.mainShadowLight.shadow.camera.updateProjectionMatrix();
    }
    for (const [index, light] of this.spotlights.entries()) light.visible = index < preset.spotlights;
    for (const [index, beam] of this.spotlightBeams.entries()) beam.visible = index < preset.spotlights;
    if (this.crowdBodies) this.crowdBodies.count = Math.min(this.crowdBodies.instanceMatrix.count, preset.crowdCount);
    if (this.crowdHeads) this.crowdHeads.count = Math.min(this.crowdHeads.instanceMatrix.count, preset.crowdCount);
  }

  private buildScene(): void {
    this.scene.add(new THREE.HemisphereLight(0xaedbcd, 0x07100d, 1.08));
    const key = new THREE.DirectionalLight(0xffffff, 1.52);
    key.position.set(-4.6, 10.8, 7.2);
    key.castShadow = true;
    key.shadow.mapSize.set(this.renderPreset().shadowMapSize, this.renderPreset().shadowMapSize);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    this.mainShadowLight = key;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x7ee7d2, 0.82);
    rim.position.set(7, 5.2, -8);
    this.scene.add(rim);

    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    this.scene.add(this.createCourt());
    this.scene.add(this.createNet());
    this.scene.add(this.createVenue());
    this.scene.add(
      this.home.group,
      this.away.group,
      this.shuttle.group,
      this.landingMarker,
      this.shuttleShadow,
      this.shuttleTether,
      this.trailLine,
      this.futureLine,
      this.hitFlash,
      this.smashLines
    );
    this.applyRenderQuality(true);
    this.camera.position.set(0, 9.2, 11.8);
    this.camera.lookAt(0, 1.05, 0.05);
  }

  private drawArenaScoreboard(): void {
    const state = this.rules.snapshot;
    const game = state.games[state.games.length - 1];
    const fpsText = `${Math.round(this.renderFps)}FPS`;
    const serveText = state.server === "home" ? "HOME SERVE" : "AWAY SERVE";
    const key = `${game.home}-${game.away}-${formatGames(state)}-${serveText}-${this.activeVisualQuality}-${fpsText}`;
    if (key === this.arenaScoreKey) return;
    this.arenaScoreKey = key;

    const canvas = this.arenaScoreCanvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#061219");
    gradient.addColorStop(0.55, "#09232a");
    gradient.addColorStop(1, "#031015");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(64, 231, 211, 0.16)";
    ctx.fillRect(0, 0, canvas.width, 12);
    ctx.fillRect(0, canvas.height - 10, canvas.width, 10);

    ctx.fillStyle = "#4fe5d0";
    ctx.beginPath();
    ctx.ellipse(58, 46, 22, 12, -0.58, 0, Math.PI * 2);
    ctx.ellipse(84, 46, 22, 12, 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4f7ef";
    ctx.font = "700 34px Inter, Arial, sans-serif";
    ctx.fillText("SIOUNEX", 116, 58);

    ctx.font = "600 18px Inter, Arial, sans-serif";
    ctx.fillStyle = "rgba(244,247,239,0.72)";
    ctx.fillText("PRO COURT", 340, 39);
    ctx.fillText(fpsText, 340, 64);

    ctx.fillStyle = "#f4f7ef";
    ctx.font = "800 78px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(game.home), 188, 142);
    ctx.fillText(String(game.away), 324, 142);
    ctx.font = "700 46px Inter, Arial, sans-serif";
    ctx.fillStyle = "#4fe5d0";
    ctx.fillText("-", 256, 136);

    ctx.font = "700 17px Inter, Arial, sans-serif";
    ctx.fillStyle = "rgba(244,247,239,0.78)";
    ctx.fillText("PLAYER", 188, 176);
    ctx.fillText("AI", 324, 176);
    ctx.fillStyle = "#f3ca64";
    ctx.fillText(serveText, 256, 92);
    ctx.textAlign = "start";

    this.arenaScoreTexture.needsUpdate = true;
  }

  private createArenaScoreboard(): THREE.Mesh {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(3.95, 1.18),
      new THREE.MeshBasicMaterial({
        map: this.arenaScoreTexture,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    board.name = "arena-scoreboard";
    board.position.set(0, 1.72, -COURT.halfLength - 2.14);
    return board;
  }

  private createBrandTexture(
    label: string,
    foreground = "#f4f7ef",
    background = "rgba(9, 17, 15, 0.86)",
    accent = "#39c7a5"
  ): THREE.CanvasTexture {
    const cacheKey = `${label}|${foreground}|${background}|${accent}`;
    const cached = this.brandTextureCache.get(cacheKey);
    if (cached) return cached;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (background !== "transparent") {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const glow = ctx.createLinearGradient(0, canvas.height - 32, canvas.width, canvas.height);
      glow.addColorStop(0, "rgba(57, 199, 165, 0)");
      glow.addColorStop(0.5, accent);
      glow.addColorStop(1, "rgba(57, 199, 165, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, canvas.height - 18, canvas.width, 18);
      ctx.fillStyle = accent;
      for (let x = 0; x < canvas.width; x += 16) {
        ctx.globalAlpha = 0.18 + ((x / 16) % 3) * 0.1;
        ctx.fillRect(x, canvas.height - 42, 6, 6);
      }
      ctx.globalAlpha = 1;
      if (label === "SIOUNEX") {
        ctx.fillStyle = foreground;
        ctx.beginPath();
        ctx.ellipse(70, 82, 25, 18, -0.65, 0, Math.PI * 2);
        ctx.ellipse(118, 82, 25, 18, 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(88, 40);
        ctx.lineTo(114, 122);
        ctx.lineTo(158, 40);
        ctx.closePath();
        ctx.fill();
        ctx.font = "900 56px Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 176, 79);
      } else {
        ctx.font = "900 58px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = foreground;
        ctx.fillText(label, canvas.width / 2, 74);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    this.brandTextureCache.set(cacheKey, texture);
    return texture;
  }

  private createCrowdTexture(): THREE.CanvasTexture {
    const cacheKey = "crowd-backdrop";
    const cached = this.brandTextureCache.get(cacheKey);
    if (cached) return cached;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, "#081019");
      gradient.addColorStop(1, "#0d1d22");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const shirts = ["#274940", "#375d58", "#4f5965", "#705a38", "#643d35", "#314b71", "#2f5d4f", "#88703f"];
      for (let row = 0; row < 11; row += 1) {
        const y = 34 + row * 30;
        const scale = 0.72 + row * 0.04;
        const columns = 42 - Math.floor(row * 1.3);
        const startX = (canvas.width - columns * 21 * scale) / 2;
        for (let i = 0; i < columns; i += 1) {
          if ((i + row * 3) % 11 === 0) continue;
          const x = startX + i * 21 * scale + ((row % 2) * 8);
          ctx.globalAlpha = 0.34 + Math.min(0.34, row * 0.035);
          ctx.fillStyle = "#d0a57e";
          ctx.beginPath();
          ctx.arc(x, y, 4.4 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = shirts[(i + row) % shirts.length];
          ctx.fillRect(x - 7.5 * scale, y + 5 * scale, 15 * scale, 15 * scale);
        }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(77, 229, 208, 0.3)";
      ctx.fillRect(0, canvas.height - 14, canvas.width, 2);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    this.brandTextureCache.set(cacheKey, texture);
    return texture;
  }

  private createCourt(): THREE.Group {
    const group = new THREE.Group();
    const visualWidth = 6.1;
    const visualHalfWidth = visualWidth / 2;
    const shortServiceZ = 1.98;
    const doublesLongServiceZ = COURT.halfLength - 0.76;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(visualWidth + 6.4, COURT.length + 6.2),
      new THREE.MeshStandardMaterial({ color: 0x061522, roughness: 0.76, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(visualWidth + 1.76, COURT.length + 1.95),
      new THREE.MeshStandardMaterial({ color: 0x185a51, roughness: 0.64, metalness: 0.02 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = 0.004;
    apron.receiveShadow = true;
    group.add(apron);

    const inner = new THREE.Mesh(
      new THREE.PlaneGeometry(visualWidth, COURT.length),
      new THREE.MeshStandardMaterial({ color: 0x2aa886, roughness: 0.55, metalness: 0.01 })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.006;
    inner.receiveShadow = true;
    group.add(inner);

    const singlesTone = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT.width - 0.1, COURT.length - 0.1),
      new THREE.MeshStandardMaterial({ color: 0x5bd3b5, roughness: 0.62, transparent: true, opacity: 0.16 })
    );
    singlesTone.rotation.x = -Math.PI / 2;
    singlesTone.position.y = 0.012;
    group.add(singlesTone);

    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xf2fbf5 });
    const addLine = (x: number, z: number, w: number, l: number) => {
      const line = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, l), lineMaterial);
      line.position.set(x, 0.025, z);
      group.add(line);
    };

    addLine(0, COURT.halfLength, visualWidth, 0.04);
    addLine(0, -COURT.halfLength, visualWidth, 0.04);
    addLine(visualHalfWidth, 0, 0.04, COURT.length);
    addLine(-visualHalfWidth, 0, 0.04, COURT.length);
    addLine(COURT.halfWidth, 0, 0.028, COURT.length);
    addLine(-COURT.halfWidth, 0, 0.028, COURT.length);
    addLine(0, shortServiceZ, visualWidth, 0.028);
    addLine(0, -shortServiceZ, visualWidth, 0.028);
    addLine(0, (COURT.halfLength + shortServiceZ) / 2, 0.028, COURT.halfLength - shortServiceZ);
    addLine(0, -(COURT.halfLength + shortServiceZ) / 2, 0.028, COURT.halfLength - shortServiceZ);
    addLine(0, doublesLongServiceZ, visualWidth, 0.025);
    addLine(0, -doublesLongServiceZ, visualWidth, 0.025);

    const subtleLineMaterial = new THREE.MeshBasicMaterial({ color: 0xd5fff0, transparent: true, opacity: 0.16 });
    for (const x of [-visualHalfWidth - 0.58, visualHalfWidth + 0.58]) {
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, COURT.length + 0.8), subtleLineMaterial);
      glow.position.set(x, 0.028, 0);
      group.add(glow);
    }
    for (const z of [-COURT.halfLength - 0.58, COURT.halfLength + 0.58]) {
      const glow = new THREE.Mesh(new THREE.BoxGeometry(visualWidth + 1.2, 0.014, 0.028), subtleLineMaterial);
      glow.position.set(0, 0.028, z);
      group.add(glow);
    }

    const logoMaterial = new THREE.MeshBasicMaterial({
      map: this.createBrandTexture("SIOUNEX", "#eef8f2", "transparent", "rgba(238, 248, 242, 0.55)"),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      toneMapped: false
    });
    for (const z of [-5.9, -3.15, 3.15]) {
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(z < -5 ? 2.45 : 1.86, z < -5 ? 0.58 : 0.54), logoMaterial);
      logo.rotation.x = -Math.PI / 2;
      logo.rotation.z = z > 0 ? Math.PI : 0;
      logo.position.set(0, 0.034, z);
      group.add(logo);
    }

    const netShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(visualWidth + 0.72, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x07231d, transparent: true, opacity: 0.32, depthWrite: false })
    );
    netShadow.rotation.x = -Math.PI / 2;
    netShadow.position.set(0, 0.03, 0);
    group.add(netShadow);

    return group;
  }

  private createNet(): THREE.Group {
    const group = new THREE.Group();
    const visualWidth = 6.1;
    const visualHalfWidth = visualWidth / 2;
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x0e5f80, roughness: 0.34, metalness: 0.28, emissive: 0x031823 });
    const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.78, 14);
    for (const x of [-visualHalfWidth - 0.18, visualHalfWidth + 0.18]) {
      const post = new THREE.Mesh(postGeo, postMaterial);
      post.position.set(x, 0.86, 0);
      post.castShadow = true;
      group.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.2), postMaterial);
      foot.position.set(x - Math.sign(x) * 0.18, 0.05, 0);
      foot.castShadow = true;
      group.add(foot);
    }
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(visualWidth + 0.62, 0.055, 0.048),
      new THREE.MeshStandardMaterial({ color: 0xf4f7ef })
    );
    tape.position.set(0, COURT.netHeight, 0);
    group.add(tape);

    const bottomTape = new THREE.Mesh(
      new THREE.BoxGeometry(visualWidth + 0.54, 0.032, 0.035),
      new THREE.MeshStandardMaterial({ color: 0xd1e9e0, roughness: 0.54 })
    );
    bottomTape.position.set(0, COURT.netHeight - 1.08, 0);
    group.add(bottomTape);

    const netGeometry = new THREE.PlaneGeometry(visualWidth + 0.5, 1.08, 34, 9);
    const netPanel = new THREE.Mesh(
      netGeometry,
      new THREE.MeshBasicMaterial({
        color: 0x9cc3bc,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    netPanel.position.set(0, COURT.netHeight - 0.56, 0);
    group.add(netPanel);

    const netGrid = new THREE.Mesh(
      netGeometry.clone(),
      new THREE.MeshBasicMaterial({
        color: 0xeef6f1,
        transparent: true,
        opacity: 0.42,
        wireframe: true,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    netGrid.position.copy(netPanel.position);
    netGrid.position.z = 0.006;
    group.add(netGrid);
    return group;
  }

  private createVenue(): THREE.Group {
    const group = new THREE.Group();
    const visualWidth = 6.1;
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x06131d, roughness: 0.72, metalness: 0.04 });
    const platformMaterial = new THREE.MeshStandardMaterial({ color: 0x0b2630, roughness: 0.84 });
    const railMaterial = new THREE.MeshStandardMaterial({ color: 0x9edfd7, emissive: 0x0d6d70, emissiveIntensity: 0.16, roughness: 0.42 });
    const darkPanelMaterial = new THREE.MeshStandardMaterial({ color: 0x07131b, roughness: 0.62, metalness: 0.1 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(visualWidth + 7.8, 3.2, 0.34), wallMaterial);
    backWall.position.set(0, 1.55, -COURT.halfLength - 2.6);
    group.add(backWall);
    const nearWall = new THREE.Mesh(new THREE.BoxGeometry(visualWidth + 7.8, 1.7, 0.3), wallMaterial);
    nearWall.position.set(0, 0.88, COURT.halfLength + 2.85);
    group.add(nearWall);
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.9, COURT.length + 5.8), wallMaterial);
      sideWall.position.set(side * 5.5, 0.95, 0);
      group.add(sideWall);
    }

    const crowdBackdropMaterial = new THREE.MeshBasicMaterial({
      map: this.createCrowdTexture(),
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const rearCrowd = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 3.25), crowdBackdropMaterial);
    rearCrowd.position.set(0, 3.05, -COURT.halfLength - 2.38);
    group.add(rearCrowd);
    for (const side of [-1, 1]) {
      const sideCrowd = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 2.2), crowdBackdropMaterial);
      sideCrowd.position.set(side * 5.36, 2.35, -0.35);
      sideCrowd.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(sideCrowd);
    }

    const addBoard = (
      label: string,
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      rotationY: number,
      accent = "#39c7a5"
    ) => {
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({
          map: this.createBrandTexture(label, "#f4f7ef", "rgba(5, 13, 18, 0.96)", accent),
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      board.name = `ad-${label}`;
      board.position.set(x, y, z);
      board.rotation.y = rotationY;
      group.add(board);
      return board;
    };

    addBoard("SIOUNEX", 0, 2.35, -COURT.halfLength - 2.4, 3.9, 0.96, 0, "#4fe5d0");
    group.add(this.createArenaScoreboard());
    addBoard("SIOUNEX", 0, 0.86, -COURT.halfLength - 1.17, 3.0, 0.74, 0, "#4fe5d0");
    addBoard("SIOUNEX", -4.38, 0.74, -2.9, 3.0, 0.68, Math.PI / 2, "#4fe5d0");
    addBoard("SIOUNEX", 4.38, 0.74, -2.9, 3.0, 0.68, -Math.PI / 2, "#4fe5d0");
    addBoard("SIOUNEX", -4.38, 0.74, 3.15, 3.0, 0.68, Math.PI / 2, "#4fe5d0");
    addBoard("SIOUNEX", 4.38, 0.74, 3.15, 3.0, 0.68, -Math.PI / 2, "#4fe5d0");

    for (const side of [-1, 1]) {
      const longLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.54, COURT.length + 1.2),
        new THREE.MeshBasicMaterial({ color: 0x1ed7ca, transparent: true, opacity: 0.18, toneMapped: false })
      );
      longLed.position.set(side * 4.52, 0.34, 0);
      group.add(longLed);
    }

    for (let row = 0; row < 7; row += 1) {
      const depth = 0.5 + row * 0.45;
      const height = 0.27 + row * 0.28;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(visualWidth + 7.2 - row * 0.18, 0.22, 0.42), platformMaterial);
      bench.position.set(0, height, -COURT.halfLength - 2.85 - depth);
      group.add(bench);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(visualWidth + 7.0 - row * 0.18, 0.05, 0.05), railMaterial);
      rail.position.set(0, height + 0.38, -COURT.halfLength - 2.62 - depth);
      group.add(rail);
    }
    for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row += 1) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, COURT.length + 2.8 - row * 0.4), platformMaterial);
        step.position.set(side * (4.92 + row * 0.38), 0.28 + row * 0.24, -0.3);
        group.add(step);
      }
    }

    const bodyPalette = [0x253f3a, 0x355b58, 0x4d5965, 0x725838, 0x693c36, 0x334c73, 0x2f604f, 0x8a6934];
    const bodyGeometry = new THREE.BoxGeometry(0.14, 0.26, 0.1);
    const headGeometry = new THREE.SphereGeometry(0.055, 8, 6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, vertexColors: true });
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xd0a57e, roughness: 0.7 });
    const maxCrowd = RENDER_PRESETS.cinematic.crowdCount;
    const bodies = new THREE.InstancedMesh(bodyGeometry, bodyMaterial, maxCrowd);
    const heads = new THREE.InstancedMesh(headGeometry, headMaterial, maxCrowd);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let index = 0;
    const addPerson = (x: number, y: number, z: number, rotationY: number, scale = 1) => {
      if (index >= maxCrowd) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotationY, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      bodies.setMatrixAt(index, dummy.matrix);
      color.setHex(bodyPalette[index % bodyPalette.length]);
      bodies.setColorAt(index, color);
      dummy.position.set(x, y + 0.19 * scale, z + Math.sin(rotationY) * 0.012);
      dummy.scale.setScalar(scale * 0.98);
      dummy.updateMatrix();
      heads.setMatrixAt(index, dummy.matrix);
      index += 1;
    };

    for (let row = 0; row < 8; row += 1) {
      const y = 0.58 + row * 0.28;
      const z = -COURT.halfLength - 3.05 - row * 0.45;
      const columns = 34 - Math.floor(row * 0.7);
      for (let i = 0; i < columns; i += 1) {
        if ((i + row) % 7 === 0) continue;
        const x = -5.0 + i * (10 / (columns - 1));
        addPerson(x, y, z, 0, 0.9 + ((i + row) % 4) * 0.04);
      }
    }
    for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row += 1) {
        const x = side * (5.0 + row * 0.38);
        const y = 0.58 + row * 0.25;
        const columns = 18 - row;
        for (let i = 0; i < columns; i += 1) {
          if ((i * 2 + row) % 6 === 0) continue;
          const z = -5.5 + i * (10.2 / Math.max(1, columns - 1));
          addPerson(x, y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.88 + (i % 3) * 0.05);
        }
      }
    }
    bodies.count = index;
    heads.count = index;
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    this.crowdBodies = bodies;
    this.crowdHeads = heads;
    group.add(bodies, heads);

    const trussMaterial = new THREE.MeshStandardMaterial({ color: 0x10181e, roughness: 0.46, metalness: 0.35 });
    for (const z of [-COURT.halfLength - 1.2, -2.2]) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(visualWidth + 7.6, 0.08, 0.08), trussMaterial);
      truss.position.set(0, 6.05, z);
      group.add(truss);
    }
    for (let i = 0; i < 7; i += 1) {
      const x = -4.65 + i * 1.55;
      const z = -COURT.halfLength - 1.4;
      const spot = new THREE.SpotLight(0xffffff, 3.2, 22, 0.28, 0.52, 1.1);
      spot.position.set(x, 5.85, z);
      spot.target.position.set(x * 0.12, 0, -1.0 + (i % 2) * 1.7);
      spot.castShadow = i % 2 === 0;
      group.add(spot, spot.target);
      this.spotlights.push(spot);

      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.18, 16), darkPanelMaterial);
      lamp.position.copy(spot.position);
      lamp.rotation.x = Math.PI / 2;
      group.add(lamp);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.72, 4.9, 28, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
      );
      beam.position.set(x, 3.35, z + 0.56);
      beam.rotation.x = Math.PI;
      group.add(beam);
      this.spotlightBeams.push(beam);
    }
    applyMeshShadows(group, false, true);
    this.applyRenderQuality(true);
    return group;
  }

  private createActor(side: Side, fighter: Fighter, gear: GearItem[]): ActorState {
    const group = new THREE.Group();
    group.position.set(0, 0, side === "home" ? 4.15 : -4.15);
    const attributes = applyGear(fighter, gear);
    const appearance = actorAppearance(fighter, gear);
    const visual = fighter.visual;

    const jerseyMaterial = makeStandardMaterial(appearance.jersey, 0.52);
    const jerseyAccentMaterial = makeStandardMaterial(appearance.jerseyAccent, 0.48);
    const shortsMaterial = makeStandardMaterial(appearance.shorts, 0.66);
    const skinMaterial = makeStandardMaterial(appearance.skin, 0.56);
    const hairMaterial = makeStandardMaterial(appearance.hair, 0.72);
    const shoeMaterial = makeStandardMaterial(appearance.shoes, 0.44);
    const soleMaterial = makeStandardMaterial(0xf4f7ef, 0.42);
    const sockMaterial = makeStandardMaterial(0xf4f7ef, 0.58);
    const wristMaterial = makeStandardMaterial(appearance.wrist, 0.48);
    const racketMaterial = makeStandardMaterial(appearance.racket, 0.24, 0.35);
    const gripMaterial = makeStandardMaterial(appearance.grip, 0.64);
    const headbandMaterial = makeStandardMaterial(appearance.headband, 0.42);
    const sleeveMaterial = makeStandardMaterial(appearance.sleeve, 0.48);
    const glowMaterial = new THREE.MeshBasicMaterial({ color: appearance.racket, transparent: true, opacity: 0.34 });
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x17110f });
    const mouthMaterial = new THREE.MeshBasicMaterial({ color: 0x7f3b31 });

    const addSegment = (name: string, from: THREE.Vector3, to: THREE.Vector3, radius: number, material: THREE.Material, scale = new THREE.Vector3(1, 1, 1)) => {
      const length = from.distanceTo(to);
      const segment = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.02, length - radius * 2), 8, 16), material);
      segment.name = name;
      orientBetween(segment, from, to);
      segment.scale.multiply(scale);
      segment.castShadow = true;
      group.add(segment);
      return segment;
    };

    const addSphere = (name: string, position: THREE.Vector3, radius: number, material: THREE.Material, scale = new THREE.Vector3(1, 1, 1)) => {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 22, 16), material);
      sphere.name = name;
      sphere.position.copy(position);
      sphere.scale.copy(scale);
      sphere.castShadow = true;
      group.add(sphere);
      return sphere;
    };

    // ── PER-CHARACTER PROPORTION FACTORS ─────────────────────────────────────
    // group.scale = (1, H, 1) — only height is applied at group level.
    // Shoulder (S) and build (B) are baked directly into each mesh's geometry,
    // giving independent control over width, depth, and thickness per body part.
    const S   = visual.shoulder;  // lateral width (0.88–1.20)
    const B   = visual.build;     // bulk / thickness (0.88–1.16)
    const fem = visual.gender === "女";

    // Gender shape modifiers (local mesh scale; S and B are already explicit)
    const chestMod = fem ? 0.84 : 1.0;   // narrower chest for female
    const hipMod   = fem ? 1.10 : 1.0;   // slightly wider hips for female
    const armMod   = fem ? 0.88 : 1.0;   // slimmer arms for female

    // Per-fighter silhouette / posture adjustments
    // legMul: widens or narrows the stance (applied to leg x positions via S)
    // tZ:     forward-lean shift on torso/chest (local Z; group rotation makes this
    //         consistent for home and away since the model faces the opponent)
    const posture: Partial<Record<string, { legMul?: number; tZ?: number }>> = {
      wall:      { legMul: 1.22 },               // planted wide defensive stance
      storm:     { legMul: 1.10, tZ: 0.022 },    // aggressive forward lean
      anchor:    { legMul: 1.14 },               // solid, stable width
      fox:       { legMul: 0.86 },               // narrow, lithe light stance
      blade:     { legMul: 0.92, tZ: 0.032 },    // compact forward attack lean
      spark:     { legMul: 0.96, tZ: 0.016 },    // energetic slight lean
      tactician: { legMul: 0.88 },               // refined close upright stance
      zen:       { legMul: 0.97 },               // calm slightly narrow
    };
    const p = posture[fighter.id] ?? {};
    const legMul = p.legMul ?? 1.0;
    const tZ     = p.tZ     ?? 0.0;

    // ── TORSO ─────────────────────────────────────────────────────────────────
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * B, 0.135 * B, 0.62, 18), jerseyMaterial);
    torso.name = "jersey";
    torso.position.set(0, 1.08, tZ);
    torso.scale.set(S * chestMod * 1.12, 1, B * 0.72 * (fem ? 0.86 : 1));
    torso.castShadow = true;
    group.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 22, 12), jerseyMaterial);
    chest.name = "jersey";
    chest.position.set(0, 1.34, tZ * 0.8);
    chest.scale.set(S * chestMod * 1.2, 0.42, B * 0.7 * (fem ? 0.86 : 1));
    chest.castShadow = true;
    group.add(chest);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.01, 8, 20), jerseyAccentMaterial);
    collar.name = "jersey-accent";
    collar.position.set(0, 1.38, 0.015 + tZ * 0.6);
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(S * chestMod * 1.15, 0.72, 1);
    group.add(collar);

    for (const sx of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.025 * S, 0.5, 0.012), jerseyAccentMaterial);
      stripe.name = "jersey-accent";
      stripe.position.set(sx * 0.09 * S * chestMod, 1.1, 0.125 * B + tZ * 0.5);
      stripe.castShadow = true;
      group.add(stripe);
    }

    const diagonalPanel = new THREE.Mesh(new THREE.BoxGeometry(0.07 * S, 0.58, 0.014), jerseyAccentMaterial);
    diagonalPanel.name = "jersey-panel";
    diagonalPanel.position.set(0.08 * S, 1.08, 0.13 * B + tZ * 0.5);
    diagonalPanel.rotation.z = -0.45;
    diagonalPanel.castShadow = true;
    group.add(diagonalPanel);

    const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.54, 0.014), jerseyAccentMaterial);
    sidePanel.name = "jersey-trim";
    sidePanel.position.set(-0.16 * S * chestMod, 1.08, 0.105 * B + tZ * 0.5);
    sidePanel.castShadow = true;
    group.add(sidePanel);

    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.04, 18), jerseyAccentMaterial);
    badge.name = "jersey-badge";
    badge.position.set(0.12 * S, 1.28, 0.134 * B + tZ * 0.6);
    group.add(badge);

    // ── HIPS / SHORTS ─────────────────────────────────────────────────────────
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * B * hipMod, 0.155 * B * hipMod, 0.2, 18), shortsMaterial);
    hips.name = "shorts";
    hips.position.y = 0.78;
    hips.scale.set(S * hipMod * 1.28, 1, B * hipMod * 0.72);
    hips.castShadow = true;
    group.add(hips);

    // ── NECK ──────────────────────────────────────────────────────────────────
    addSegment("skin", new THREE.Vector3(0, 1.36, tZ * 0.5), new THREE.Vector3(0, 1.45, tZ * 0.3), B * (fem ? 0.050 : 0.058), skinMaterial);

    // ── HEAD ──────────────────────────────────────────────────────────────────
    // Female: softer oval; male: squarer; heavy males get extra jaw mass
    const headSX = fem ? 0.86 * S : Math.min(0.98, 0.9 * S);
    const headSY = fem ? 1.16 : 1.12;
    const headSZ = fem ? 0.84 * B : Math.min(0.92, 0.82 * B);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 28, 22), skinMaterial);
    head.name = "skin";
    head.position.set(0, 1.6, tZ * 0.2);
    head.scale.set(headSX, headSY, headSZ);
    head.castShadow = true;
    group.add(head);

    if (!fem && B >= 1.1) {
      const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10), skinMaterial);
      jaw.name = "skin";
      jaw.position.set(0, 1.50, 0.04 + tZ * 0.2);
      jaw.scale.set(0.22 * S, 0.38 * B, 0.86);
      jaw.castShadow = true;
      group.add(jaw);
    }

    // ── EARS ──────────────────────────────────────────────────────────────────
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinMaterial);
      ear.name = "skin";
      ear.position.set(sx * 0.143 * headSX, 1.585, -0.008 + tZ * 0.2);
      ear.scale.set(fem ? 0.34 : 0.38, 0.72, 0.50);
      ear.castShadow = true;
      group.add(ear);
    }

    // ── BASE HAIR CAP ─────────────────────────────────────────────────────────
    const hairCapY = visual.hairStyle === "undercut" ? 0.42 : 0.50;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.155, 22, 12), hairMaterial);
    hair.name = "hair";
    hair.position.set(0, 1.69, tZ * 0.15);
    hair.scale.set(headSX * 0.99, hairCapY, headSZ * 1.08);
    hair.castShadow = true;
    group.add(hair);

    // ── HEADBAND ──────────────────────────────────────────────────────────────
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.008, 8, 24), headbandMaterial);
    headband.name = "headband";
    headband.position.set(0, 1.625, 0.012 + tZ * 0.2);
    headband.rotation.x = Math.PI / 2;
    headband.scale.set(headSX * 1.02, 0.74, headSZ * 1.10);
    group.add(headband);

    // ── HAIR STYLES (all use name "hair"; conditional on visual.hairStyle) ────

    // SHORT: front fringe + side texture bumps
    if (visual.hairStyle === "short") {
      const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 10), hairMaterial);
      fringe.name = "hair";
      fringe.position.set(0, 1.655, 0.075 + tZ * 0.1);
      fringe.scale.set(headSX * 0.67, 0.30, 0.46);
      fringe.castShadow = true;
      group.add(fringe);
      for (const sx of [-1, 1]) {
        const bump = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), hairMaterial);
        bump.name = "hair";
        bump.position.set(sx * 0.112 * S, 1.66, -0.022 + tZ * 0.1);
        bump.scale.set(0.44, 0.34, 0.52);
        group.add(bump);
      }
    }

    // UNDERCUT: raised top block + shaved-side strips
    if (visual.hairStyle === "undercut") {
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.155, 22, 12), hairMaterial);
      top.name = "hair";
      top.position.set(0, 1.735, -0.012 + tZ * 0.1);
      top.scale.set(headSX * 0.63, 0.78, headSZ * 0.74);
      top.castShadow = true;
      group.add(top);
      for (const sx of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 8), hairMaterial);
        strip.name = "hair";
        strip.position.set(sx * 0.126 * S, 1.598, 0.005 + tZ * 0.1);
        strip.scale.set(0.16, 0.66, 0.48);
        group.add(strip);
      }
    }

    // BOB: chin-framing shells + back mass + flat-bottom cap
    {
      const bobSide = new THREE.Vector3(0.52 * S, 1.28, 0.74 * B);
      addSphere("hair-bob", new THREE.Vector3(-0.118 * S, 1.518, -0.012), 0.074, hairMaterial, bobSide);
      addSphere("hair-bob", new THREE.Vector3( 0.118 * S, 1.518, -0.012), 0.074, hairMaterial, bobSide);
      addSphere("hair-bob", new THREE.Vector3(0, 1.548, -0.118 * B), 0.072, hairMaterial, new THREE.Vector3(0.96, 0.78, 0.66));
      const bobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.112 * S, 0.112 * S, 0.018, 18, 1, true), hairMaterial);
      bobCap.name = "hair-bob";
      bobCap.position.set(0, 1.476, -0.008);
      bobCap.scale.set(0.98, 1, 0.82);
      group.add(bobCap);
    }

    // BUN: round sphere + wrap ring
    {
      addSphere("hair-bun", new THREE.Vector3(0, 1.658, -0.152), 0.086 * B, hairMaterial, new THREE.Vector3(1.02, 0.94, 0.94));
      const bunRing = new THREE.Mesh(new THREE.TorusGeometry(0.056 * B, 0.009, 8, 18), hairMaterial);
      bunRing.name = "hair-bun";
      bunRing.position.set(0, 1.658, -0.152);
      bunRing.rotation.z = Math.PI / 2;
      group.add(bunRing);
    }

    // PONY: hair-tie ring + two-segment flowing tail
    {
      const ponyTie = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.007, 8, 16), hairMaterial);
      ponyTie.name = "hair-pony";
      ponyTie.position.set(0, 1.584, -0.124);
      ponyTie.rotation.z = Math.PI / 2;
      group.add(ponyTie);
      addSegment("hair-pony", new THREE.Vector3(0, 1.578, -0.122), new THREE.Vector3(0, 1.518, -0.248), 0.036, hairMaterial, new THREE.Vector3(0.72, 1, 0.72));
      addSegment("hair-pony", new THREE.Vector3(0, 1.518, -0.248), new THREE.Vector3(0.012, 1.298, -0.284), 0.028, hairMaterial, new THREE.Vector3(0.68, 1, 0.68));
    }

    // BRAIDS: three tapered capsule segments per side
    for (const sx of [-1, 1]) {
      const bx = sx * 0.072 * S;
      addSegment("hair-braids", new THREE.Vector3(bx, 1.572, -0.068), new THREE.Vector3(bx * 1.18, 1.442, -0.122), 0.026, hairMaterial);
      addSegment("hair-braids", new THREE.Vector3(bx * 1.18, 1.442, -0.122), new THREE.Vector3(bx * 1.28, 1.298, -0.162), 0.022, hairMaterial);
      addSegment("hair-braids", new THREE.Vector3(bx * 1.28, 1.298, -0.162), new THREE.Vector3(bx * 1.32, 1.198, -0.182), 0.016, hairMaterial);
    }

    // ── FACE DETAILS ──────────────────────────────────────────────────────────
    for (const sx of [-1, 1]) {
      addSphere("skin", new THREE.Vector3(sx * 0.134 * headSX, 1.592, 0.006 + tZ * 0.2), 0.026, skinMaterial, new THREE.Vector3(fem ? 0.50 : 0.55, 0.88, fem ? 0.38 : 0.42));
    }
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), eyeMaterial);
      eye.position.set(sx * 0.055, 1.612, 0.126 + tZ * 0.15);
      group.add(eye);
    }
    // Eyebrows — skin-colored raised ridges (name "skin" per color contract)
    for (const sx of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.005, 0.006), skinMaterial);
      brow.name = "skin";
      brow.position.set(sx * 0.055, 1.636, 0.122 + tZ * 0.15);
      brow.rotation.z = sx < 0 ? 0.16 : -0.16;
      group.add(brow);
    }
    addSphere("skin", new THREE.Vector3(0, 1.578, 0.143 + tZ * 0.15), 0.018, skinMaterial, new THREE.Vector3(fem ? 0.58 : 0.65, 0.9, 1.1));
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(fem ? 0.046 : 0.052, 0.006, 0.006), mouthMaterial);
    mouth.position.set(0, 1.545, 0.132 + tZ * 0.15);
    group.add(mouth);

    // ── LEGS ──────────────────────────────────────────────────────────────────
    // legMul controls stance width; S drives shoulder-to-hip proportion;
    // B drives capsule radius (thicker legs for heavier builds)
    const legX = 0.11 * S * legMul;
    for (const lx of [-1, 1]) {
      const x = lx * legX;
      addSegment("shorts", new THREE.Vector3(x, 0.76, 0), new THREE.Vector3(x * 1.06, 0.62, 0.01), 0.067 * B, shortsMaterial, new THREE.Vector3(1.05, 1, 0.78));
      addSegment("skin",   new THREE.Vector3(x * 1.06, 0.62, 0.01), new THREE.Vector3(x * 1.08, 0.34, 0.035), 0.045 * B * (fem ? 0.92 : 1), skinMaterial, new THREE.Vector3(0.88, 1, 0.82));
      addSegment("socks",  new THREE.Vector3(x * 1.08, 0.34, 0.035), new THREE.Vector3(x * 1.04, 0.16, 0.055), 0.039 * B, sockMaterial, new THREE.Vector3(0.82, 1, 0.8));
      const shoe = addSphere("shoes", new THREE.Vector3(x * 1.04, 0.065, 0.105), 0.1 * B, shoeMaterial, new THREE.Vector3(0.86, 0.32, 1.42));
      shoe.rotation.x = 0.08;
      const shoeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.13 * B, 0.012, 0.18), shoeMaterial);
      shoeAccent.name = "shoe-accent";
      shoeAccent.position.set(x * 1.04, 0.096, 0.14);
      shoeAccent.castShadow = true;
      group.add(shoeAccent);
      const shoeFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.2), shoeMaterial);
      shoeFin.name = "shoe-fin";
      shoeFin.position.set(lx * Math.abs(x) * 1.12, 0.12, 0.075);
      shoeFin.rotation.z = lx > 0 ? -0.32 : 0.32;
      shoeFin.castShadow = true;
      group.add(shoeFin);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17 * B, 0.018, 0.26), soleMaterial);
      sole.name = "sole";
      sole.position.set(x * 1.04, 0.026, 0.105);
      sole.castShadow = true;
      group.add(sole);
    }

    // ── ARMS ──────────────────────────────────────────────────────────────────
    // Shoulder spread scales with S; arm radius with B; armMod for female slimness
    const shX = 0.24 * S;
    for (const sx of [-1, 1]) {
      addSphere("jersey", new THREE.Vector3(sx * shX, 1.3, tZ * 0.4), 0.07 * B * armMod, jerseyMaterial, new THREE.Vector3(1, 0.72, 0.82));
    }

    // Left arm (non-racket)
    addSegment("jersey", new THREE.Vector3(-0.22 * S, 1.28, tZ * 0.4), new THREE.Vector3(-0.32 * S, 1.06, 0.06), 0.038 * B * armMod, jerseyMaterial);
    addSegment("sleeve", new THREE.Vector3(-0.3 * S, 1.13, 0.04), new THREE.Vector3(-0.335 * S, 1.03, 0.075), 0.041 * B * armMod, sleeveMaterial);
    addSegment("skin",   new THREE.Vector3(-0.32 * S, 1.06, 0.06), new THREE.Vector3(-0.27, 0.88, 0.16), 0.032 * B * armMod, skinMaterial);
    addSphere("skin", new THREE.Vector3(-0.27, 0.86, 0.17), 0.035 * B * armMod, skinMaterial, new THREE.Vector3(0.9, 0.8, 1));

    // Right arm (racket arm) — elbow/hand positions fixed for gameplay consistency
    const rArmZ = side === "home" ? -0.1 : 0.1;
    addSegment("jersey", new THREE.Vector3(0.22 * S, 1.28, tZ * 0.4), new THREE.Vector3(0.35, 1.12, rArmZ), 0.038 * B * armMod, jerseyMaterial);
    addSegment("sleeve", new THREE.Vector3(0.3, 1.18, side === "home" ? -0.06 : 0.06), new THREE.Vector3(0.36, 1.1, side === "home" ? -0.12 : 0.12), 0.041 * B * armMod, sleeveMaterial);
    const elbow = new THREE.Vector3(0.38, 1.04, side === "home" ? -0.16 : 0.16);
    const hand  = new THREE.Vector3(0.43, 0.96, side === "home" ? -0.26 : 0.26);
    addSegment("skin", new THREE.Vector3(0.35, 1.12, rArmZ), elbow, 0.031 * B * armMod, skinMaterial);
    addSegment("skin", elbow, hand, 0.029 * B * armMod, skinMaterial);
    addSegment("wrist",      hand.clone().add(new THREE.Vector3(-0.03, -0.01, 0)), hand.clone().add(new THREE.Vector3(0.024, 0.014, 0)), 0.021, wristMaterial);
    addSegment("wrist-glow", hand.clone().add(new THREE.Vector3(-0.045, -0.014, 0)), hand.clone().add(new THREE.Vector3(0.035, 0.018, 0)), 0.025, wristMaterial);
    addSphere("wrist-module", hand.clone().add(new THREE.Vector3(0.028, 0.004, side === "home" ? -0.01 : 0.01)), 0.018, wristMaterial, new THREE.Vector3(1.2, 0.6, 1));
    addSphere("skin", hand, 0.034, skinMaterial, new THREE.Vector3(0.86, 0.78, 1));

    // ── RACKET (positions unchanged for gameplay consistency) ─────────────────
    const racketHead = new THREE.Vector3(0.55, 1.22, side === "home" ? -0.38 : 0.38);
    addSegment("racket-handle", hand, racketHead, 0.012, gripMaterial);
    const face = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 8, 24), racketMaterial);
    face.name = "racket";
    face.position.copy(racketHead);
    face.scale.set(0.72, 1.06, 1);
    face.rotation.z = -0.14;
    face.rotation.y = side === "home" ? -0.28 : 0.28;
    face.castShadow = true;
    group.add(face);

    const stringMaterial = new THREE.MeshBasicMaterial({ color: appearance.racket, transparent: true, opacity: 0.72 });
    for (let i = -2; i <= 2; i += 1) {
      const stringV = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.18, 0.004), stringMaterial);
      stringV.name = "racket-string";
      stringV.position.copy(racketHead).add(new THREE.Vector3(i * 0.035, 0, 0.003));
      stringV.rotation.copy(face.rotation);
      group.add(stringV);
      const stringH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.004, 0.004), stringMaterial);
      stringH.name = "racket-string";
      stringH.position.copy(racketHead).add(new THREE.Vector3(0, i * 0.026, 0.006));
      stringH.rotation.copy(face.rotation);
      group.add(stringH);
    }

    const racketGlow = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.006, 8, 28), glowMaterial);
    racketGlow.name = "racket-glow";
    racketGlow.position.copy(racketHead);
    racketGlow.scale.copy(face.scale);
    racketGlow.rotation.copy(face.rotation);
    group.add(racketGlow);

    for (const wingSide of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.1, 0.012), racketMaterial);
      wing.name = "racket-wing";
      wing.position.copy(racketHead).add(new THREE.Vector3(wingSide * 0.11, -0.02, 0.01));
      wing.rotation.copy(face.rotation);
      wing.rotation.z += wingSide * 0.62;
      wing.castShadow = true;
      group.add(wing);
    }

    // ── GROUND SHADOW ─────────────────────────────────────────────────────────
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 28),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    group.add(shadow);

    group.userData.baseScale = appearance.scale.clone();
    group.scale.copy(appearance.scale);
    group.rotation.y = facingOpponentRotation(side);
    this.applyActorAppearance({ side, fighter, attributes, group, velocity: new THREE.Vector3(), stamina: 100, input: new THREE.Vector2(), sprinting: false }, fighter, gear);
    return {
      side,
      fighter,
      attributes,
      group,
      velocity: new THREE.Vector3(),
      stamina: 100,
      input: new THREE.Vector2(),
      sprinting: false
    };
  }

  private applyActorAppearance(actor: ActorState, fighter: Fighter, gear: GearItem[], overrideColor?: number): void {
    const appearance = actorAppearance(fighter, gear, overrideColor);
    actor.group.userData.baseScale = appearance.scale.clone();
    actor.group.scale.copy(appearance.scale);
    const colors: Record<string, number> = {
      jersey: appearance.jersey,
      "jersey-accent": appearance.jerseyAccent,
      "jersey-panel": appearance.jerseyAccent,
      "jersey-trim": appearance.jerseyAccent,
      "jersey-badge": appearance.jerseyAccent,
      shorts: appearance.shorts,
      shoes: appearance.shoes,
      "shoe-accent": appearance.shoes,
      "shoe-fin": appearance.shoes,
      sole: 0xf4f7ef,
      socks: 0xf4f7ef,
      racket: appearance.racket,
      "racket-glow": appearance.racket,
      "racket-string": appearance.racket,
      "racket-wing": appearance.racket,
      "racket-handle": appearance.grip,
      wrist: appearance.wrist,
      "wrist-glow": appearance.wrist,
      "wrist-module": appearance.wrist,
      sleeve: appearance.sleeve,
      skin: appearance.skin,
      hair: appearance.hair,
      "hair-bob": appearance.hair,
      "hair-bun": appearance.hair,
      "hair-pony": appearance.hair,
      "hair-braids": appearance.hair,
      headband: appearance.headband
    };
    actor.group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child.name === "hair-bob")    child.visible = appearance.hairStyle === "bob";
      if (child.name === "hair-bun")    child.visible = appearance.hairStyle === "bun";
      if (child.name === "hair-pony")   child.visible = appearance.hairStyle === "pony";
      if (child.name === "hair-braids") child.visible = appearance.hairStyle === "braids";
      if (child.name === "headband") child.visible = Boolean(fighter.visual.headband);
      if (child.name === "sleeve") child.visible = Boolean(fighter.visual.sleeve) || appearance.jerseyLevel >= 1;
      if (child.name === "jersey-panel") child.visible = appearance.jerseyVariant !== 1 || appearance.jerseyLevel >= 1;
      if (child.name === "jersey-trim") child.visible = appearance.jerseyVariant >= 2 || appearance.jerseyLevel >= 2;
      if (child.name === "jersey-badge") child.visible = appearance.jerseyLevel >= 2 || appearance.jerseyVariant === 4;
      if (child.name === "shoe-accent") child.visible = appearance.shoesLevel >= 1;
      if (child.name === "shoe-fin") child.visible = appearance.shoesLevel >= 2 || appearance.shoesVariant >= 2;
      if (child.name === "racket-glow") child.visible = appearance.racketLevel >= 2;
      if (child.name === "racket-wing") child.visible = appearance.racketLevel >= 2 || appearance.racketVariant >= 2;
      if (child.name === "racket-string") child.visible = appearance.racketLevel >= 1;
      if (child.name === "wrist-glow") child.visible = appearance.wristLevel >= 2;
      if (child.name === "wrist-module") child.visible = appearance.wristLevel >= 1;
      const color = colors[child.name];
      if (color === undefined) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) material.color.setHex(color);
        if (material instanceof THREE.MeshBasicMaterial) material.color.setHex(color);
      }
    });
  }

  private flashRacket(actor: ActorState, type: ShotType): void {
    const scale = type === "smash" ? 1.24 : 1.1;
    const base = actor.group.userData.baseScale instanceof THREE.Vector3 ? actor.group.userData.baseScale : new THREE.Vector3(1, 1, 1);
    actor.group.scale.copy(base).multiplyScalar(scale);
    window.setTimeout(() => actor.group.scale.copy(base), 96);
  }

  private createShuttle(): ShuttleState {
    const group = new THREE.Group();
    const cork = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf4f7ef }));
    cork.name = "shuttle-cork";
    const skirt = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.2, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xdfe9df, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
    );
    skirt.name = "shuttle-skirt";
    skirt.position.y = 0.08;
    skirt.rotation.x = Math.PI;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.066, 0.006, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0x39c7a5, transparent: true, opacity: 0.76 })
    );
    ring.name = "shuttle-ring";
    ring.position.y = 0.028;
    ring.rotation.x = Math.PI / 2;
    group.add(cork, skirt, ring);
    group.scale.setScalar(1.22);
    group.position.set(0, 1.2, 4.45);
    return { group, velocity: new THREE.Vector3(), lastHitter: "away", previousZ: 4.45 };
  }

  private applyShuttleAppearance(gear: GearItem[]): void {
    const shuttle = gear.find((item) => item.slot === "shuttle");
    const color = gearTint(shuttle, 0xdfe9df);
    const level = gearLevel(shuttle);
    this.shuttle.group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child.name === "shuttle-ring") child.visible = level >= 1;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (child.name === "shuttle-skirt" && material instanceof THREE.MeshStandardMaterial) {
          material.color.setHex(level >= 1 ? color : 0xdfe9df);
          material.opacity = level >= 3 ? 0.92 : 0.82;
        }
        if (child.name === "shuttle-ring" && material instanceof THREE.MeshBasicMaterial) {
          material.color.setHex(color);
          material.opacity = level >= 3 ? 0.9 : 0.65;
        }
      }
    });
  }

  private createLandingMarker(): THREE.Mesh {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.42, 54),
      new THREE.MeshBasicMaterial({ color: 0xf3ca64, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.035;
    marker.renderOrder = 8;
    return marker;
  }

  private createShuttleShadow(): THREE.Mesh {
    const shadow = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.3, 34),
      new THREE.MeshBasicMaterial({ color: 0xdaf7ff, transparent: true, opacity: 0.64, side: THREE.DoubleSide })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.042;
    return shadow;
  }

  private createShuttleTether(): THREE.Line {
    const positions = new Float32Array(2 * 3);
    this.shuttleTetherGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return new THREE.Line(
      this.shuttleTetherGeometry,
      new THREE.LineBasicMaterial({ color: 0xdaf7ff, transparent: true, opacity: 0.46 })
    );
  }

  private createTrailLine(): THREE.Line {
    const positions = new Float32Array(36 * 3);
    this.trailGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({ color: 0xf3ca64, transparent: true, opacity: 0.55 });
    return new THREE.Line(this.trailGeometry, material);
  }

  private createFutureLine(): THREE.Line {
    const positions = new Float32Array(72 * 3);
    this.futureGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({ color: 0xdaf7ff, transparent: true, opacity: 0.7 });
    return new THREE.Line(this.futureGeometry, material);
  }

  private createHitFlash(): THREE.Mesh {
    const flash = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.34, 42),
      new THREE.MeshBasicMaterial({
        color: 0xfff1a6,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false
      })
    );
    flash.visible = false;
    flash.renderOrder = 20;
    return flash;
  }

  private createSmashLines(): THREE.LineSegments {
    const positions = new Float32Array(10 * 2 * 3);
    this.smashLineGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(
      this.smashLineGeometry,
      new THREE.LineBasicMaterial({
        color: 0xfff1a6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false
      })
    );
    lines.visible = false;
    lines.renderOrder = 19;
    return lines;
  }

  private triggerHitFeedback(origin: THREE.Vector3, type: ShotType, side: Side, quality: number, charge: number): void {
    this.hitFlashDuration = type === "smash" ? 0.24 : 0.16;
    this.hitFlashTimer = this.hitFlashDuration;
    this.hitFlashBaseScale = type === "smash" ? 1.32 + charge * 0.42 : 0.78 + quality * 0.2;
    this.hitFlash.position.copy(origin);
    this.hitFlash.lookAt(this.camera.position);
    this.hitFlash.scale.setScalar(this.hitFlashBaseScale);
    this.hitFlash.visible = true;
    const flashMaterial = this.hitFlash.material;
    if (flashMaterial instanceof THREE.MeshBasicMaterial) {
      flashMaterial.color.setHex(type === "smash" ? 0xfff1a6 : 0xdaf7ff);
      flashMaterial.opacity = type === "smash" ? 0.86 : 0.62;
    }

    if (type !== "smash") return;
    this.cameraImpulse = Math.max(this.cameraImpulse, 1);
    this.smashLineDuration = 0.26;
    this.smashLineTimer = this.smashLineDuration;
    this.smashLines.visible = true;
    const attr = this.smashLineGeometry.getAttribute("position") as THREE.BufferAttribute;
    const dir = this.smashLineDirection.copy(this.shuttle.velocity);
    if (dir.lengthSq() < 0.0001) dir.set(0, -0.25, -sideSign(side));
    dir.normalize();
    const lateral = this.smashLineLateral.set(-dir.z, 0, dir.x);
    if (lateral.lengthSq() < 0.0001) lateral.set(1, 0, 0);
    lateral.normalize();
    for (let i = 0; i < 10; i += 1) {
      const offset = (i - 4.5) * 0.042 + (i % 2 === 0 ? 0.025 : -0.025);
      const vertical = ((i % 3) - 1) * 0.045;
      const back = 0.16 + i * 0.055;
      const length = 0.58 + (i % 4) * 0.12 + charge * 0.3;
      const start = this.smashLineScratchA.copy(origin).addScaledVector(dir, -back).addScaledVector(lateral, offset);
      start.y += vertical;
      const end = this.smashLineScratchB.copy(start).addScaledVector(dir, -length);
      attr.setXYZ(i * 2, start.x, start.y, start.z);
      attr.setXYZ(i * 2 + 1, end.x, end.y, end.z);
    }
    attr.needsUpdate = true;
    const lineMaterial = this.smashLines.material;
    if (lineMaterial instanceof THREE.LineBasicMaterial) lineMaterial.opacity = 0.82;
  }

  private updateFeedback(dt: number): void {
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.smashLineTimer = Math.max(0, this.smashLineTimer - dt);
    this.cameraImpulse = Math.max(0, this.cameraImpulse - dt * 3.8);
    this.scoreCameraTimer = Math.max(0, this.scoreCameraTimer - dt);

    if (this.hitFlashTimer > 0 && this.hitFlashDuration > 0) {
      const progress = 1 - this.hitFlashTimer / this.hitFlashDuration;
      const fade = 1 - progress;
      this.hitFlash.visible = true;
      this.hitFlash.scale.setScalar(this.hitFlashBaseScale * (1 + progress * 0.64));
      this.hitFlash.lookAt(this.camera.position);
      const material = this.hitFlash.material;
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = 0.74 * fade;
    } else {
      this.hitFlash.visible = false;
    }

    if (this.smashLineTimer > 0 && this.smashLineDuration > 0) {
      const fade = this.smashLineTimer / this.smashLineDuration;
      this.smashLines.visible = true;
      const material = this.smashLines.material;
      if (material instanceof THREE.LineBasicMaterial) material.opacity = 0.82 * fade;
    } else {
      this.smashLines.visible = false;
    }
  }

  private updateTrail(): void {
    for (let i = this.trail.length - 1; i > 0; i -= 1) this.trail[i].copy(this.trail[i - 1]);
    this.trail[0].copy(this.shuttle.group.position);
    const attr = this.trailGeometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < this.trail.length; i += 1) {
      const point = this.trail[i];
      attr.setXYZ(i, point.x, point.y, point.z);
    }
    attr.needsUpdate = true;
    this.updateFutureTrajectory();
    this.updateShuttleGuides();

    if (this.phase === "rally") {
      const landing = predictLanding(this.shuttle.group.position, this.shuttle.velocity);
      const inside = legalLandingForHitter(landing, this.shuttle.lastHitter);
      this.landingMarker.visible = true;
      this.landingMarker.position.x = landing.x;
      this.landingMarker.position.z = landing.z;
      const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.12;
      this.landingMarker.scale.set(pulse, pulse, pulse);
      const material = this.landingMarker.material;
      if (material instanceof THREE.MeshBasicMaterial) {
        material.color.setHex(inside ? 0xf3ca64 : 0xf05f42);
        material.opacity = inside ? 0.48 + pulse * 0.13 : 0.64 + pulse * 0.14;
      }
    } else {
      this.landingMarker.visible = false;
    }
  }

  private updateShuttleGuides(): void {
    const visible = this.phase === "rally" || this.phase === "serving";
    const position = this.shuttle.group.position;
    this.shuttleShadow.visible = visible;
    this.shuttleTether.visible = visible && position.y > 0.7;
    if (!visible) return;

    this.shuttleShadow.position.set(position.x, 0.044, position.z);
    const scale = Math.max(0.84, Math.min(1.55, 0.84 + position.y * 0.12));
    this.shuttleShadow.scale.set(scale, scale, scale);
    const material = this.shuttleShadow.material;
    if (material instanceof THREE.MeshBasicMaterial) {
      material.opacity = Math.max(0.38, Math.min(0.78, 0.74 - position.y * 0.045));
    }

    const attr = this.shuttleTetherGeometry.getAttribute("position") as THREE.BufferAttribute;
    attr.setXYZ(0, position.x, 0.06, position.z);
    attr.setXYZ(1, position.x, Math.max(0.08, position.y), position.z);
    attr.needsUpdate = true;
  }

  private updateFutureTrajectory(): void {
    const attr = this.futureGeometry.getAttribute("position") as THREE.BufferAttribute;
    const pointCount = this.renderPreset().futurePoints;
    if (this.phase !== "rally") {
      this.futureLine.visible = false;
      for (let i = 0; i < 72; i += 1) attr.setXYZ(i, this.shuttle.group.position.x, this.shuttle.group.position.y, this.shuttle.group.position.z);
      attr.needsUpdate = true;
      return;
    }

    this.futureLine.visible = true;
    const p = this.futurePoint.copy(this.shuttle.group.position);
    const v = this.futureVelocity.copy(this.shuttle.velocity);
    const step = 0.055;
    for (let i = 0; i < pointCount; i += 1) {
      attr.setXYZ(i, p.x, Math.max(0.04, p.y), p.z);
      p.addScaledVector(v, step);
      v.y -= COURT.gravity * step;
      const drag = Math.pow(0.986, step * 60);
      v.x *= drag;
      v.z *= drag;
      if (p.y <= 0.04) {
        for (let j = i + 1; j < 72; j += 1) attr.setXYZ(j, p.x, 0.04, p.z);
        break;
      }
    }
    for (let i = pointCount; i < 72; i += 1) attr.setXYZ(i, p.x, Math.max(0.04, p.y), p.z);
    attr.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    const aspect = this.camera.aspect;
    const portrait = aspect < 0.78;
    const ballHeight = Math.max(0, this.shuttle.group.position.y);
    const scoreFocus = Math.min(1, this.scoreCameraTimer);
    const hitPush = this.cameraImpulse;
    const desiredFov = (portrait ? 52 : 48) - hitPush * 1.5 - scoreFocus * 1.1;
    if (Math.abs(this.camera.fov - desiredFov) > 0.1) {
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 3);
      this.camera.updateProjectionMatrix();
    }
    const x = Math.max(-0.52, Math.min(0.52, this.shuttle.group.position.x * 0.07));
    if (portrait) {
      this.cameraDesired.set(x, 11.4 + ballHeight * 0.045 - hitPush * 0.18, 10.7 + ballHeight * 0.025 - hitPush * 0.14 - scoreFocus * 0.12);
    } else {
      this.cameraDesired.set(x, 7.35 + ballHeight * 0.045 - hitPush * 0.16, 10.25 + ballHeight * 0.03 - hitPush * 0.28 - scoreFocus * 0.2);
    }
    if (hitPush > 0.02) {
      const shake = Math.sin(performance.now() * 0.07) * 0.035 * hitPush;
      this.cameraDesired.x += shake;
      this.cameraDesired.y += Math.cos(performance.now() * 0.053) * 0.018 * hitPush;
    }
    this.cameraLook.set(
      this.shuttle.group.position.x * 0.03,
      1.18 + Math.min(1.55, ballHeight * 0.24) + scoreFocus * 0.2,
      Math.max(-0.22, Math.min(0.62, this.shuttle.group.position.z * 0.025 + 0.18)) - scoreFocus * 0.08
    );
    this.camera.position.lerp(this.cameraDesired, Math.min(1, dt * 2.4));
    this.camera.lookAt(this.cameraLook);
  }
}
