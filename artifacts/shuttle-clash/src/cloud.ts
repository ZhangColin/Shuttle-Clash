import { normalizeProfile, type Profile } from "./profile";
import type { GameMode, MatchEndPayload } from "./game";
import type { RuleConfig } from "./core/rules";

export interface CloudUser {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
}

export interface MatchRecordPayload {
  mode: GameMode;
  ruleId: RuleConfig["id"];
  winner: MatchEndPayload["winner"];
  score: string;
  stats: MatchEndPayload["stats"];
  rewards: string[];
}

const API_BASE = "/api";

export function login(): void {
  window.location.href = `${API_BASE}/login?returnTo=/`;
}

export function logout(): void {
  window.location.href = `${API_BASE}/logout?returnTo=/`;
}

export async function getCurrentUser(): Promise<CloudUser | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/user`, { credentials: "include" });
    if (!res.ok) return null;
    const data = (await res.json()) as { user: CloudUser | null };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function loadCloudProfile(seedProfile: Profile): Promise<Profile> {
  const res = await fetch(`${API_BASE}/profile`, { credentials: "include" });
  if (res.status === 404) {
    await saveCloudProfile(normalizeProfile(seedProfile));
    return normalizeProfile(seedProfile);
  }
  if (!res.ok) throw new Error(`云端存档读取失败 (${res.status})`);
  const data = (await res.json()) as { profile: unknown };
  return normalizeProfile(data.profile as Partial<Profile>);
}

export async function saveCloudProfile(profile: Profile): Promise<void> {
  const res = await fetch(`${API_BASE}/profile`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile: normalizeProfile(profile) })
  });
  if (!res.ok) throw new Error(`云端存档保存失败 (${res.status})`);
}

export async function saveMatchRecord(record: MatchRecordPayload): Promise<void> {
  const res = await fetch(`${API_BASE}/matches`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: record.mode,
      ruleId: record.ruleId,
      winner: record.winner,
      score: record.score,
      stats: record.stats,
      rewards: record.rewards
    })
  });
  if (!res.ok) throw new Error(`对局记录保存失败 (${res.status})`);
}
