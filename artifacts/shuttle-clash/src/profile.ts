import { CAREER_STAGES, DEFAULT_OWNED_GEAR, FIGHTERS, GEAR, TASKS, type GearSlot } from "./core/content";

export interface Profile {
  coins: number;
  gems: number;
  fighterId: string;
  ownedGear: string[];
  gear: Record<GearSlot, string>;
  settings: {
    mode: "ai" | "pvp" | "tutorial" | "ranked" | "career" | "challenge";
    ruleId: "official21" | "future15" | "short11";
    visualQuality: "auto" | "performance" | "balanced" | "cinematic";
    courtAssist: boolean;
    sprintAssist: boolean;
  };
  ranked: {
    points: number;
    wins: number;
    losses: number;
    streak: number;
    bestPoints: number;
  };
  careerWins: Record<string, number>;
  completedChallenges: Record<string, boolean>;
  coachTips: string[];
  tasks: Record<string, { progress: number; claimed: boolean }>;
  telemetry: Record<string, number>;
}

type ProfileInput = Partial<Omit<Profile, "settings">> & { settings?: Partial<Profile["settings"]> };

const STORAGE_KEY = "shuttle-clash-profile-v1";
const USER_STORAGE_PREFIX = "shuttle-clash-profile-v1:user:";

const starterGear: Record<GearSlot, string> = {
  racket: "starter-racket",
  shoes: "starter-shoes",
  wrist: "starter-wrist",
  jersey: "starter-jersey",
  shuttle: "starter-shuttle"
};

export function createDefaultProfile(): Profile {
  const tasks = Object.fromEntries(TASKS.map((task) => [task.id, { progress: 0, claimed: false }]));
  return {
    coins: 520,
    gems: 40,
    fighterId: FIGHTERS[0].id,
    ownedGear: [...DEFAULT_OWNED_GEAR],
    gear: { ...starterGear },
    settings: {
      mode: "ai",
      ruleId: "official21",
      visualQuality: "auto",
      courtAssist: true,
      sprintAssist: true
    },
    ranked: {
      points: 0,
      wins: 0,
      losses: 0,
      streak: 0,
      bestPoints: 0
    },
    careerWins: Object.fromEntries(CAREER_STAGES.map((stage) => [stage.id, 0])),
    completedChallenges: {},
    coachTips: [],
    tasks,
    telemetry: {}
  };
}

function localKey(userId?: string): string {
  return userId ? `${USER_STORAGE_PREFIX}${userId}` : STORAGE_KEY;
}

export function normalizeProfile(value: ProfileInput | null | undefined): Profile {
  const fallback = createDefaultProfile();
  const parsed = value ?? {};
  return {
    ...fallback,
    ...parsed,
    coins: typeof parsed.coins === "number" && Number.isFinite(parsed.coins) ? parsed.coins : fallback.coins,
    gems: typeof parsed.gems === "number" && Number.isFinite(parsed.gems) ? parsed.gems : fallback.gems,
    fighterId: FIGHTERS.some((fighter) => fighter.id === parsed.fighterId) ? String(parsed.fighterId) : fallback.fighterId,
    ownedGear: Array.from(new Set([...DEFAULT_OWNED_GEAR, ...((parsed.ownedGear ?? []) as string[])])),
    gear: { ...fallback.gear, ...(parsed.gear ?? {}) },
    settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
    ranked: { ...fallback.ranked, ...(parsed.ranked ?? {}) },
    careerWins: { ...fallback.careerWins, ...(parsed.careerWins ?? {}) },
    completedChallenges: { ...fallback.completedChallenges, ...(parsed.completedChallenges ?? {}) },
    coachTips: parsed.coachTips ?? fallback.coachTips,
    tasks: { ...fallback.tasks, ...(parsed.tasks ?? {}) },
    telemetry: { ...(parsed.telemetry ?? {}) }
  };
}

export function loadProfile(userId?: string): Profile {
  const raw = localStorage.getItem(localKey(userId));
  if (!raw) return createDefaultProfile();
  try {
    return normalizeProfile(JSON.parse(raw) as ProfileInput);
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: Profile, userId?: string): void {
  localStorage.setItem(localKey(userId), JSON.stringify(normalizeProfile(profile)));
}

export function getSelectedGear(profile: Profile) {
  return Object.values(profile.gear)
    .map((id) => GEAR.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

export function addMetric(profile: Profile, metric: string, amount = 1): void {
  profile.telemetry[metric] = (profile.telemetry[metric] ?? 0) + amount;
  for (const task of TASKS) {
    if (task.metric === metric) {
      const state = profile.tasks[task.id] ?? { progress: 0, claimed: false };
      state.progress = Math.min(task.target, state.progress + amount);
      profile.tasks[task.id] = state;
    }
  }
}
