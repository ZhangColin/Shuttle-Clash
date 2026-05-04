import { createClient, type AuthChangeEvent, type Session, type SupabaseClient, type User } from "@supabase/supabase-js";
import { normalizeProfile, type Profile } from "./profile";
import type { GameMode, MatchEndPayload } from "./game";
import type { RuleConfig } from "./core/rules";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";

export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey && !supabaseUrl.includes("your-project"));

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    })
  : null;

export interface AuthResult {
  user: User | null;
  session: Session | null;
  needsEmailConfirmation: boolean;
}

export interface MatchRecordPayload {
  mode: GameMode;
  ruleId: RuleConfig["id"];
  winner: MatchEndPayload["winner"];
  score: string;
  stats: MatchEndPayload["stats"];
  rewards: string[];
}

function requireClient(): SupabaseClient {
  if (!supabase) throw new Error("Supabase 尚未配置，请先提供 VITE_SUPABASE_URL 和 VITE_SUPABASE_ANON_KEY。");
  return supabase;
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): () => void {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}

export async function signUpWithEmail(email: string, password: string, nickname: string): Promise<AuthResult> {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        nickname
      }
    }
  });
  if (error) throw error;
  return {
    user: data.user,
    session: data.session,
    needsEmailConfirmation: Boolean(data.user && !data.session)
  };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return {
    user: data.user,
    session: data.session,
    needsEmailConfirmation: false
  };
}

export async function signOut(): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function loadCloudProfile(user: User, seedProfile: Profile): Promise<Profile> {
  const client = requireClient();
  const { data, error } = await client
    .from("player_profiles")
    .select("profile")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (data?.profile) return normalizeProfile(data.profile as Partial<Profile>);

  const profile = normalizeProfile(seedProfile);
  await saveCloudProfile(user, profile);
  return profile;
}

export async function saveCloudProfile(user: User, profile: Profile): Promise<void> {
  const client = requireClient();
  const nickname = typeof user.user_metadata?.nickname === "string" ? user.user_metadata.nickname : null;
  const { error } = await client.from("player_profiles").upsert(
    {
      id: user.id,
      email: user.email ?? null,
      nickname,
      profile: normalizeProfile(profile),
      updated_at: new Date().toISOString()
    },
    { onConflict: "id" }
  );
  if (error) throw error;
}

export async function saveMatchRecord(user: User, record: MatchRecordPayload): Promise<void> {
  const client = requireClient();
  const { error } = await client.from("match_records").insert({
    user_id: user.id,
    mode: record.mode,
    rule_id: record.ruleId,
    winner: record.winner,
    score: record.score,
    stats: record.stats,
    rewards: record.rewards,
    created_at: new Date().toISOString()
  });
  if (error) throw error;
}
