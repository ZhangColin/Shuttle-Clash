import "./style.css";
import {
  ACTIVITY_CHALLENGES,
  CAREER_STAGES,
  FIGHTERS,
  GEAR,
  RANK_TIERS,
  SEASON_INFO,
  TASKS,
  type ActivityChallenge,
  type GearItem,
  type GearSlot,
  type RankTier,
  type ShotType
} from "./core/content";
import { RULE_CONFIGS, type RuleConfig } from "./core/rules";
import { ShuttleClashGame, type GameMode, type GameSnapshot, type MatchEndPayload, type SoundCue, type VisualQuality } from "./game";
import { addMetric, getSelectedGear, loadProfile, saveProfile, type Profile } from "./profile";
import {
  getSession,
  isCloudConfigured,
  loadCloudProfile,
  onAuthStateChange,
  saveCloudProfile,
  saveMatchRecord,
  signInWithEmail,
  signOut,
  signUpWithEmail
} from "./cloud";
import type { User } from "@supabase/supabase-js";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
if (!canvas) throw new Error("Canvas not found");

let profile = loadProfile();
const game = new ShuttleClashGame(canvas);

const elements = {
  homeName: byId("home-name"),
  awayName: byId("away-name"),
  homeScore: byId("home-score"),
  awayScore: byId("away-score"),
  gameScore: byId("game-score"),
  serveSide: byId("serve-side"),
  homeStamina: byId("home-stamina"),
  awayStamina: byId("away-stamina"),
  timing: byId("timing-grade"),
  toast: byId("toast"),
  drawer: byId("drawer"),
  drawerTitle: byId("drawer-title"),
  drawerBody: byId("drawer-body"),
  drawerClose: byId("drawer-close"),
  startMatch: byId("start-match"),
  menuToggle: byId<HTMLButtonElement>("menu-toggle"),
  settlement: byId("settlement"),
  settlementTitle: byId("settlement-title"),
  settlementScore: byId("settlement-score"),
  settlementStats: byId("settlement-stats"),
  nextMatch: byId("next-match"),
  stick: byId("stick"),
  stickKnob: byId("stick-knob"),
  tutorialGuide: byId("tutorial-guide"),
  tutorialTitle: byId("tutorial-title"),
  tutorialCopy: byId("tutorial-copy"),
  tutorialProgress: byId("tutorial-progress"),
  authScreen: byId("auth-screen"),
  authForm: byId<HTMLFormElement>("auth-form"),
  authLoginTab: byId<HTMLButtonElement>("auth-login-tab"),
  authRegisterTab: byId<HTMLButtonElement>("auth-register-tab"),
  authEmail: byId<HTMLInputElement>("auth-email"),
  authPassword: byId<HTMLInputElement>("auth-password"),
  authNickname: byId<HTMLInputElement>("auth-nickname"),
  authNicknameRow: byId("auth-nickname-row"),
  authSubmit: byId<HTMLButtonElement>("auth-submit"),
  authOffline: byId<HTMLButtonElement>("auth-offline"),
  authStatus: byId("auth-status")
};

type TutorialStepId = "move" | "charge" | "shot";

const TUTORIAL_REWARD = 100;
const GEAR_SLOTS: GearSlot[] = ["racket", "shoes", "wrist", "jersey", "shuttle"];
const TUTORIAL_STEPS: { id: TutorialStepId; title: string; copy: string }[] = [
  { id: "move", title: "移动", copy: "拖动左下摇杆，让角色靠近球影和落点圈。" },
  { id: "charge", title: "蓄力", copy: "长按右下击球按钮，力量环蓄到一半以上。" },
  { id: "shot", title: "击球", copy: "松手击球，摇杆方向会影响球的飞行落点。" }
];

let currentRule: RuleConfig["id"] = profile.settings.ruleId;
let currentMode: GameMode = profile.settings.mode;
let activePanel = "ranked";
let activeChallengeId = ACTIVITY_CHALLENGES[0].id;
let activeShopSlot: GearSlot = "racket";
let visualQuality: VisualQuality = profile.settings.visualQuality ?? "auto";
let courtAssist = profile.settings.courtAssist;
let sprintAssist = profile.settings.sprintAssist;
let tutorialActive = false;
let tutorialStepIndex = 0;
let toastTimer = 0;
let lastHudHomeScore: number | undefined;
let lastHudAwayScore: number | undefined;
const pressed = new Set<string>();
let chargingShot: { button: HTMLButtonElement; type: ShotType; startedAt: number; raf: number } | null = null;
let authMode: "login" | "register" = "login";
let currentUser: User | null = null;
let cloudSyncText = isCloudConfigured ? "等待登录" : "未配置 Supabase";
let cloudSaveTimer = 0;
let cloudSaveVersion = 0;
let audioContext: AudioContext | undefined;
let soundUnlocked = false;
let moneyCodePromptOpen = false;
let lastMoneyCodeAt = 0;

game.setAssist(courtAssist);
game.setSprintAssist(sprintAssist);
game.setVisualQuality(visualQuality);
applyLoadout();
bindUi();
bindAuthUi();
game.onUpdate = updateHud;
game.onToast = showToast;
game.onMatchEnd = handleMatchEnd;
game.onSound = playSound;
updateHud(game.snapshot());
void initializeAuth();

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`${id} not found`);
  return element as T;
}

function assetUrl(path: string): string {
  return new URL(path.replace(/^\/+/, ""), document.baseURI).toString();
}

function getAudioContext(): AudioContext | undefined {
  const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return undefined;
  audioContext ??= new AudioCtor();
  return audioContext;
}

function unlockSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  void ctx.resume();
  soundUnlocked = true;
}

function tone(ctx: AudioContext, frequency: number, start: number, duration: number, volume: number, type: OscillatorType = "sine"): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function noise(ctx: AudioContext, start: number, duration: number, volume: number, highpass = 500): void {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * duration)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = "highpass";
  filter.frequency.value = highpass;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
}

function playSound(cue: SoundCue): void {
  const ctx = getAudioContext();
  if (!ctx || !soundUnlocked) return;
  const now = ctx.currentTime + 0.01;
  if (cue === "whistle") {
    tone(ctx, 1560, now, 0.13, 0.045, "square");
    tone(ctx, 1860, now + 0.11, 0.16, 0.04, "square");
  } else if (cue === "hit") {
    noise(ctx, now, 0.045, 0.05, 900);
    tone(ctx, 420, now, 0.055, 0.035, "triangle");
  } else if (cue === "smash") {
    noise(ctx, now, 0.11, 0.075, 360);
    tone(ctx, 150, now + 0.035, 0.12, 0.055, "sawtooth");
  } else if (cue === "cheer") {
    noise(ctx, now, 0.42, 0.035, 260);
    tone(ctx, 620, now + 0.02, 0.16, 0.025, "triangle");
    tone(ctx, 820, now + 0.14, 0.18, 0.023, "triangle");
  } else if (cue === "groan") {
    noise(ctx, now, 0.28, 0.026, 160);
    tone(ctx, 180, now, 0.24, 0.028, "sine");
  } else if (cue === "fault") {
    tone(ctx, 160, now, 0.18, 0.04, "square");
  }
}

function bindUi(): void {
  for (const eventName of ["pointerdown", "keydown", "touchstart"] as const) {
    window.addEventListener(eventName, unlockSound, { once: true, passive: true });
  }
  document.addEventListener("contextmenu", (event) => event.preventDefault());
  document.addEventListener("selectstart", (event) => {
    if ((event.target as HTMLElement | null)?.closest(".hud-right, .hud-left, #game-canvas")) event.preventDefault();
  });
  document.addEventListener("dragstart", (event) => event.preventDefault());

  elements.startMatch.addEventListener("click", () => startConfiguredMatch("ai"));

  elements.menuToggle.addEventListener("click", () => {
    const app = byId("app");
    const open = !app.classList.contains("menu-open");
    setMenuOpen(open);
  });

  elements.nextMatch.addEventListener("click", () => {
    elements.settlement.classList.add("hidden");
    game.startMatch();
  });

  elements.drawerClose.addEventListener("click", closeDrawer);

  document.querySelectorAll<HTMLButtonElement>("[data-panel]").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = button.dataset.panel ?? "ranked";
      if (panel === "tutorial") startTutorial();
      else openPanel(panel);
    });
  });

  bindShotButtons();

  bindStick();
  bindKeyboard();
}

function bindAuthUi(): void {
  elements.authLoginTab.addEventListener("click", () => setAuthMode("login"));
  elements.authRegisterTab.addEventListener("click", () => setAuthMode("register"));
  elements.authOffline.addEventListener("click", () => {
    currentUser = null;
    hideAuthScreen();
    showToast("当前为本机试玩，配置 Supabase 后可同步云端。");
  });
  elements.authForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitAuthForm();
  });
}

function setAuthMode(mode: "login" | "register"): void {
  authMode = mode;
  elements.authLoginTab.classList.toggle("active", mode === "login");
  elements.authRegisterTab.classList.toggle("active", mode === "register");
  elements.authNicknameRow.classList.toggle("hidden", mode !== "register");
  elements.authPassword.autocomplete = mode === "login" ? "current-password" : "new-password";
  elements.authSubmit.textContent = mode === "login" ? "登录并进入游戏" : "注册并进入游戏";
  elements.authStatus.textContent = isCloudConfigured ? "请输入账号信息。" : "请先配置 Supabase URL 和 anon key。";
}

async function initializeAuth(): Promise<void> {
  setAuthMode("login");
  if (!isCloudConfigured) {
    elements.authOffline.classList.remove("hidden");
    elements.authStatus.textContent = "尚未配置 Supabase，正式云端账号登录不可用。";
    return;
  }

  try {
    const session = await getSession();
    if (session?.user) {
      await enterWithUser(session.user, "云端存档已载入。");
    } else {
      elements.authStatus.textContent = "请登录或注册账号。";
    }
  } catch (error) {
    elements.authStatus.textContent = friendlyError(error);
  }

  onAuthStateChange((_event, session) => {
    if (!session?.user && currentUser) {
      currentUser = null;
      cloudSyncText = "已退出登录";
      showAuthScreen("已退出登录，请重新登录。");
    }
  });
}

async function submitAuthForm(): Promise<void> {
  if (!isCloudConfigured) {
    elements.authStatus.textContent = "请先提供 Supabase 项目链接和 anon key。";
    return;
  }
  const email = elements.authEmail.value.trim();
  const password = elements.authPassword.value;
  const nickname = elements.authNickname.value.trim() || "羽球新星";
  if (!email || !password) {
    elements.authStatus.textContent = "请填写邮箱和密码。";
    return;
  }

  setAuthBusy(true);
  try {
    const result =
      authMode === "login" ? await signInWithEmail(email, password) : await signUpWithEmail(email, password, nickname);
    if (result.needsEmailConfirmation) {
      elements.authStatus.textContent = "注册成功，请先在邮箱里确认账号，再回到这里登录。";
      setAuthMode("login");
      return;
    }
    if (result.user) await enterWithUser(result.user, authMode === "login" ? "登录成功，云端存档已载入。" : "注册成功，云端存档已创建。");
  } catch (error) {
    elements.authStatus.textContent = friendlyError(error);
  } finally {
    setAuthBusy(false);
  }
}

async function enterWithUser(user: User, message: string): Promise<void> {
  currentUser = user;
  cloudSyncText = "正在同步云端存档";
  elements.authStatus.textContent = "正在载入云端存档...";
  const seedProfile = loadProfile(user.id);
  profile = await loadCloudProfile(user, seedProfile);
  saveProfile(profile, user.id);
  cloudSyncText = "云端已同步";
  applySettingsFromProfile();
  applyLoadout();
  updateHud(game.snapshot());
  hideAuthScreen();
  showToast(message);
}

function setAuthBusy(busy: boolean): void {
  elements.authSubmit.disabled = busy;
  elements.authLoginTab.disabled = busy;
  elements.authRegisterTab.disabled = busy;
  elements.authStatus.textContent = busy ? "正在连接云端..." : elements.authStatus.textContent;
}

function hideAuthScreen(): void {
  byId("app").classList.remove("auth-active");
  elements.authScreen.classList.add("hidden");
}

function showAuthScreen(message: string): void {
  byId("app").classList.add("auth-active");
  elements.authScreen.classList.remove("hidden");
  elements.authStatus.textContent = message;
}

function persistProfile(reason = "profile"): void {
  saveProfile(profile, currentUser?.id);
  if (!currentUser || !isCloudConfigured) {
    cloudSyncText = currentUser ? "云端未配置" : "本地已保存";
    return;
  }

  cloudSyncText = "云端同步中";
  window.clearTimeout(cloudSaveTimer);
  const version = ++cloudSaveVersion;
  cloudSaveTimer = window.setTimeout(() => {
    void flushCloudProfile(version, reason);
  }, 260);
}

async function flushCloudProfile(version: number, reason: string): Promise<void> {
  if (!currentUser || version !== cloudSaveVersion) return;
  const user = currentUser;
  const snapshot = JSON.parse(JSON.stringify(profile)) as Profile;
  try {
    await saveCloudProfile(user, snapshot);
    cloudSyncText = "云端已同步";
    if (activePanel === "account") renderAccount();
  } catch (error) {
    cloudSyncText = `云端同步失败：${friendlyError(error)}`;
    console.warn(`Failed to save profile after ${reason}`, error);
    if (activePanel === "account") renderAccount();
  }
}

function friendlyError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error && "message" in error) return String((error as { message?: unknown }).message);
  return String(error);
}

function bindShotButtons(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-shot]").forEach((button) => {
    const shot = button.dataset.shot as ShotType;
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    button.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });
    const start = (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // Some synthetic/mobile browser events do not expose an active pointer capture target.
      }
      startCharging(button, shot);
    };
    const end = (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore pointer-capture mismatches on mobile browser edge cases.
      }
      releaseCharging(button, shot);
    };
    button.addEventListener("pointerdown", start);
    button.addEventListener("pointerup", end);
    button.addEventListener("pointercancel", end);
    button.addEventListener("pointerleave", (event) => {
      if (chargingShot?.button === button && event.buttons === 0) releaseCharging(button, shot);
    });
  });
}

function startCharging(button: HTMLButtonElement, type: ShotType): void {
  if (chargingShot) releaseCharging(chargingShot.button, chargingShot.type);
  chargingShot = { button, type, startedAt: performance.now(), raf: 0 };
  button.classList.add("charging");
  const update = () => {
    if (!chargingShot || chargingShot.button !== button) return;
    const charge = chargeFromDuration(performance.now() - chargingShot.startedAt);
    button.style.setProperty("--charge", `${Math.round(charge * 100)}%`);
    elements.timing.textContent = `力量 ${Math.round(charge * 100)}%`;
    if (charge >= 0.52) completeTutorialStep("charge");
    chargingShot.raf = requestAnimationFrame(update);
  };
  update();
}

function releaseCharging(button: HTMLButtonElement, type: ShotType): void {
  if (!chargingShot || chargingShot.button !== button) return;
  const charge = chargeFromDuration(performance.now() - chargingShot.startedAt);
  cancelAnimationFrame(chargingShot.raf);
  button.classList.remove("charging");
  button.style.removeProperty("--charge");
  chargingShot = null;
  if (charge >= 0.52) completeTutorialStep("charge");
  game.playerShot(resolveShot(button, type, charge), charge);
  completeTutorialStep("shot");
}

function resolveShot(button: HTMLButtonElement, fallback: ShotType, charge: number): ShotType {
  const alt = button.dataset.shotAlt as ShotType | undefined;
  if (!alt) return fallback;
  if (fallback === "drop" && alt === "net" && charge <= 0.68) return "net";
  const recommended = game.snapshot().recommendedShot;
  if (recommended === fallback || recommended === alt) return recommended;
  return fallback;
}

function chargeFromDuration(duration: number): number {
  return Math.max(0.16, Math.min(1, 0.16 + duration / 850));
}

function bindStick(): void {
  const max = 32;
  let activePointer = -1;

  const update = (event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = elements.stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = event.clientX - cx;
    const dy = event.clientY - cy;
    const length = Math.min(max, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const x = Math.cos(angle) * length;
    const y = Math.sin(angle) * length;
    elements.stickKnob.style.transform = `translate(${x}px, ${y}px)`;
    game.setJoystick(x / max, y / max);
    if (length > max * 0.42) completeTutorialStep("move");
  };

  elements.stick.addEventListener("contextmenu", (event) => event.preventDefault());
  elements.stick.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });
  elements.stick.addEventListener("touchmove", (event) => event.preventDefault(), { passive: false });

  elements.stick.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    activePointer = event.pointerId;
    try {
      elements.stick.setPointerCapture(event.pointerId);
    } catch {
      // Mobile browsers can drop capture during fast multi-touch transitions.
    }
    update(event);
  });

  elements.stick.addEventListener("pointermove", (event) => {
    if (event.pointerId === activePointer) update(event);
  });

  const reset = (event: PointerEvent) => {
    if (event.pointerId !== activePointer) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      if (elements.stick.hasPointerCapture(event.pointerId)) elements.stick.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore capture mismatches from browser gesture cancellation.
    }
    activePointer = -1;
    elements.stickKnob.style.transform = "translate(0, 0)";
    game.setJoystick(0, 0);
  };

  elements.stick.addEventListener("pointerup", reset);
  elements.stick.addEventListener("pointercancel", reset);
}

function bindKeyboard(): void {
  window.addEventListener("keydown", (event) => {
    if (!event.key) return;
    pressed.add(event.key.toLowerCase());
    if (event.repeat) return;

    const shotMap: Record<string, ShotType> = {
      j: "clear",
      k: "smash",
      l: "drop",
      u: "lift",
      i: "net",
      o: "drive",
      "1": "clear",
      "2": "smash",
      "3": "drop",
      "4": "lift",
      "5": "net",
      "6": "drive"
    };

    const shot = shotMap[event.key.toLowerCase()];
    if (shot) {
      event.preventDefault();
      if (currentMode === "pvp" && ["u", "i", "o"].includes(event.key.toLowerCase())) game.opponentShot(shot, 0.68);
      else game.playerShot(shot, event.shiftKey ? 0.95 : 0.68);
    }
  });

  window.addEventListener("keyup", (event) => { if (event.key) pressed.delete(event.key.toLowerCase()); });
  window.setInterval(() => {
    const homeX = (pressed.has("d") ? 1 : 0) - (pressed.has("a") ? 1 : 0);
    const homeY = (pressed.has("s") ? 1 : 0) - (pressed.has("w") ? 1 : 0);
    if (Math.abs(homeX) + Math.abs(homeY) > 0) game.setJoystick(homeX, homeY);
    const awayX = (pressed.has("arrowright") ? 1 : 0) - (pressed.has("arrowleft") ? 1 : 0);
    const awayY = (pressed.has("arrowdown") ? 1 : 0) - (pressed.has("arrowup") ? 1 : 0);
    game.setOpponentInput(awayX, awayY);
    game.setOpponentSprint(pressed.has("shift"));
  }, 33);
}

function applyLoadout(): void {
  const fighter = FIGHTERS.find((item) => item.id === profile.fighterId) ?? FIGHTERS[0];
  game.setLoadout(fighter, getSelectedGear(profile));
  game.setRule(currentRule);
  game.setMode(currentMode);
}

function applySettingsFromProfile(): void {
  currentRule = profile.settings.ruleId;
  currentMode = profile.settings.mode;
  visualQuality = profile.settings.visualQuality ?? "auto";
  courtAssist = profile.settings.courtAssist;
  sprintAssist = profile.settings.sprintAssist;
  game.setVisualQuality(visualQuality);
  game.setAssist(courtAssist);
  game.setSprintAssist(sprintAssist);
}

function writeSettingsToProfile(): void {
  profile.settings = {
    ...profile.settings,
    mode: currentMode,
    ruleId: currentRule,
    visualQuality,
    courtAssist,
    sprintAssist
  };
}

function startConfiguredMatch(mode: GameMode): void {
  if (mode === "tutorial") {
    startTutorial();
    return;
  }
  tutorialActive = false;
  renderTutorialGuide();
  currentMode = mode;
  if (mode === "ai") currentRule = "official21";
  if (mode === "ranked") currentRule = "official21";
  if (mode === "career") currentRule = "future15";
  writeSettingsToProfile();
  persistProfile("mode change");
  applyLoadout();
  elements.settlement.classList.add("hidden");
  setMenuOpen(false);
  closeDrawer();
  game.startMatch();
}

function startTutorial(): void {
  currentMode = "tutorial";
  currentRule = "short11";
  writeSettingsToProfile();
  persistProfile("tutorial mode");
  tutorialActive = true;
  tutorialStepIndex = 0;
  applyLoadout();
  elements.settlement.classList.add("hidden");
  setMenuOpen(false);
  closeDrawer();
  game.startMatch("home");
  renderTutorialGuide();
  showToast("基础教学开始");
}

function startChallenge(challenge: ActivityChallenge): void {
  tutorialActive = false;
  renderTutorialGuide();
  activeChallengeId = challenge.id;
  currentMode = "challenge";
  currentRule = challenge.ruleId;
  writeSettingsToProfile();
  persistProfile("challenge mode");
  applyLoadout();
  elements.settlement.classList.add("hidden");
  setMenuOpen(false);
  closeDrawer();
  game.startMatch();
  showToast(`${challenge.name} · ${challenge.goal}`);
}

function updateHud(snapshot: GameSnapshot): void {
  const homeScored = lastHudHomeScore !== undefined && snapshot.homeScore > lastHudHomeScore;
  const awayScored = lastHudAwayScore !== undefined && snapshot.awayScore > lastHudAwayScore;
  elements.homeName.textContent = snapshot.homeName;
  elements.awayName.textContent = snapshot.awayName;
  elements.homeScore.textContent = String(snapshot.homeScore);
  elements.awayScore.textContent = String(snapshot.awayScore);
  if (homeScored) triggerScorePop(elements.homeScore);
  if (awayScored) triggerScorePop(elements.awayScore);
  lastHudHomeScore = snapshot.homeScore;
  lastHudAwayScore = snapshot.awayScore;
  elements.gameScore.textContent = snapshot.gamesText;
  elements.serveSide.textContent = snapshot.serveText;
  elements.homeStamina.style.width = `${Math.max(0, Math.min(100, snapshot.homeStamina))}%`;
  elements.awayStamina.style.width = `${Math.max(0, Math.min(100, snapshot.awayStamina))}%`;
  if (!chargingShot) elements.timing.textContent = snapshot.timingText;
  const available = game.isPlayerShotAvailable();
  document.querySelectorAll<HTMLButtonElement>("[data-shot]").forEach((button) => {
    button.classList.toggle("recommended", button.dataset.shot === snapshot.recommendedShot || button.dataset.shotAlt === snapshot.recommendedShot);
    button.classList.toggle("available", available);
  });
}

function triggerScorePop(scoreElement: HTMLElement): void {
  const chip = scoreElement.closest<HTMLElement>(".player-chip");
  if (!chip) return;
  chip.classList.remove("score-pop");
  void chip.offsetWidth;
  chip.classList.add("score-pop");
  window.setTimeout(() => chip.classList.remove("score-pop"), 520);
}

function showToast(message: string): void {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle("point-toast", /得分|胜利|惜败|局点|赛点/.test(message));
  elements.toast.classList.add("show");
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("show", "point-toast"), 1500);
}

function renderTutorialGuide(): void {
  if (!tutorialActive) {
    elements.tutorialGuide.classList.add("hidden");
    return;
  }
  const step = TUTORIAL_STEPS[tutorialStepIndex];
  if (!step) return;
  elements.tutorialTitle.textContent = step.title;
  elements.tutorialCopy.textContent = step.copy;
  elements.tutorialProgress.textContent = `${tutorialStepIndex + 1}/${TUTORIAL_STEPS.length}`;
  elements.tutorialGuide.classList.remove("hidden");
}

function completeTutorialStep(stepId: TutorialStepId): void {
  if (!tutorialActive || currentMode !== "tutorial") return;
  const step = TUTORIAL_STEPS[tutorialStepIndex];
  if (!step || step.id !== stepId) return;
  tutorialStepIndex += 1;
  if (tutorialStepIndex >= TUTORIAL_STEPS.length) {
    completeTutorial();
    return;
  }
  renderTutorialGuide();
}

function completeTutorial(): void {
  tutorialActive = false;
  elements.tutorialGuide.classList.add("hidden");
  const state = profile.tasks.tutorial ?? { progress: 0, claimed: false };
  if (!state.claimed) {
    profile.coins += TUTORIAL_REWARD;
    profile.tasks.tutorial = { progress: 1, claimed: true };
    profile.telemetry.tutorial = Math.max(1, profile.telemetry.tutorial ?? 0);
    persistProfile("tutorial reward");
    showToast(`教学完成 +${TUTORIAL_REWARD} 金币`);
    return;
  }
  persistProfile("tutorial complete");
  showToast("教学完成");
}

function openPanel(panel: string): void {
  activePanel = panel;
  setMenuOpen(false);
  const titleMap: Record<string, string> = {
    ranked: "排位赛",
    career: "生涯模式",
    activities: "限时活动",
    tutorial: "新手教学",
    roster: "角色",
    gear: "装备",
    tasks: "任务",
    shop: "商城",
    coach: "AI 教练",
    analytics: "数据",
    rules: "规则",
    account: "账号"
  };
  elements.drawerTitle.textContent = titleMap[panel] ?? "排位赛";
  renderPanel(panel);
  elements.drawer.classList.add("open");
}

function setMenuOpen(open: boolean): void {
  const app = byId("app");
  app.classList.toggle("menu-open", open);
  elements.menuToggle.setAttribute("aria-expanded", String(open));
  elements.menuToggle.setAttribute("aria-label", open ? "收起菜单" : "打开菜单");
}

function closeDrawer(): void {
  elements.drawer.classList.remove("open");
}

function renderPanel(panel: string): void {
  if (panel === "ranked") renderRanked();
  if (panel === "career") renderCareer();
  if (panel === "activities") renderActivities();
  if (panel === "tutorial") renderTutorial();
  if (panel === "roster") renderRoster();
  if (panel === "gear") renderGear();
  if (panel === "tasks") renderTasks();
  if (panel === "shop") renderShop();
  if (panel === "coach") renderCoach();
  if (panel === "analytics") renderAnalytics();
  if (panel === "rules") renderRules();
  if (panel === "account") renderAccount();
}

function renderRanked(): void {
  elements.drawerBody.innerHTML = "";
  const tier = currentTier();
  const next = nextTier();
  const nextNeed = next ? `${next.minPoints - profile.ranked.points} 分后晋级 ${next.name}` : "已到最高段位";
  elements.drawerBody.append(
    infoCard(SEASON_INFO.name, `剩余 ${SEASON_INFO.daysLeft} 天`, `${tier.name} · ${profile.ranked.points} 分 · ${nextNeed}`)
  );
  elements.drawerBody.append(progressCard("赛季奖励", SEASON_INFO.rewardLine, next ? progressToNextTier(tier, next) : 100));
  elements.drawerBody.append(statGrid([
    ["排位胜场", profile.ranked.wins],
    ["排位负场", profile.ranked.losses],
    ["连胜", profile.ranked.streak],
    ["最高积分", profile.ranked.bestPoints]
  ]));

  const card = infoCard("公平竞技", "属性压缩已开启", "排位会压缩装备差距，奖励更偏外观、称号和赛季收藏。");
  const button = card.querySelector<HTMLButtonElement>("button");
  if (button) {
    button.textContent = "开始排位";
    button.addEventListener("click", () => startConfiguredMatch("ranked"));
  }
  elements.drawerBody.append(card);
}

function renderCareer(): void {
  elements.drawerBody.innerHTML = "";
  const current = currentCareerStage();
  for (const stage of CAREER_STAGES) {
    const wins = profile.careerWins[stage.id] ?? 0;
    const locked = stage !== current && wins < stage.requiredWins && CAREER_STAGES.indexOf(stage) > CAREER_STAGES.indexOf(current);
    const card = progressCard(stage.name, `${stage.arena} · 对手：${stage.opponent}`, (wins / stage.requiredWins) * 100);
    card.classList.toggle("selected", stage.id === current.id);
    const button = card.querySelector<HTMLButtonElement>("button");
    if (button) {
      button.textContent = stage.id === current.id ? "挑战" : wins >= stage.requiredWins ? "已完成" : locked ? "未解锁" : "挑战";
      button.disabled = locked || wins >= stage.requiredWins;
      button.addEventListener("click", () => startConfiguredMatch("career"));
    }
    const copy = document.createElement("p");
    copy.className = "small-copy";
    copy.textContent = `进度 ${Math.min(wins, stage.requiredWins)}/${stage.requiredWins} · 奖励 ${stage.rewardCoins} 金币 · 解锁 ${stage.unlock}`;
    card.append(copy);
    elements.drawerBody.append(card);
  }
}

function renderActivities(): void {
  elements.drawerBody.innerHTML = "";
  for (const challenge of ACTIVITY_CHALLENGES) {
    const done = Boolean(profile.completedChallenges[challenge.id]);
    const card = infoCard(challenge.name, challenge.goal, `${challenge.modeHint} · 奖励 ${challenge.rewardCoins} 金币`);
    card.classList.toggle("selected", activeChallengeId === challenge.id);
    const button = card.querySelector<HTMLButtonElement>("button");
    if (button) {
      button.textContent = done ? "再挑战" : "开始";
      button.addEventListener("click", () => startChallenge(challenge));
    }
    elements.drawerBody.append(card);
  }
}

function renderTutorial(): void {
  elements.drawerBody.innerHTML = "";
  elements.drawerBody.append(currencyLine(profile));
  const taskState = profile.tasks.tutorial ?? { progress: 0, claimed: false };
  const claimed = taskState.claimed;
  const card = infoCard(
    "基础教学",
    claimed ? "已完成" : `奖励 ${TUTORIAL_REWARD} 金币`,
    claimed ? "你已经完成移动、蓄力和击球教学，可以直接开始比赛。" : "跟随场内提示完成移动、蓄力和击球，完成后立即发放奖励。"
  );
  const button = card.querySelector<HTMLButtonElement>("button");
  if (button) {
    button.textContent = claimed ? "再练一次" : "开始教学";
    button.addEventListener("click", startTutorial);
  }
  elements.drawerBody.append(card);
}

function renderRoster(): void {
  elements.drawerBody.innerHTML = "";
  const banner = document.createElement("div");
  banner.className = "roster-banner";
  banner.innerHTML = `<img src="${assetUrl("/fighters/roster-banner.jpg")}" alt="角色阵容" draggable="false" /><span>选择你的上场风格</span>`;
  elements.drawerBody.append(banner);
  for (const fighter of FIGHTERS) {
    const card = fighterCard(fighter, profile.fighterId === fighter.id, () => {
      profile.fighterId = fighter.id;
      saveAndRefresh("roster");
    });
    card.classList.toggle("selected", profile.fighterId === fighter.id);
    elements.drawerBody.append(card);
  }
}

function renderGear(): void {
  elements.drawerBody.innerHTML = "";
  for (const slot of GEAR_SLOTS) {
    const title = document.createElement("p");
    title.className = "small-copy category-title";
    title.textContent = slotLabel(slot);
    elements.drawerBody.append(title);
    for (const item of GEAR.filter((gear) => gear.slot === slot && profile.ownedGear.includes(gear.id))) {
      elements.drawerBody.append(gearCard(item, profile.gear[slot] === item.id, () => {
        profile.gear[slot] = item.id;
        saveAndRefresh("gear");
      }));
    }
  }
}

function renderTasks(): void {
  elements.drawerBody.innerHTML = "";
  elements.drawerBody.append(currencyLine(profile));
  for (const task of TASKS) {
    const state = profile.tasks[task.id] ?? { progress: 0, claimed: false };
    const progress = Math.min(task.target, state.progress);
    const card = progressCard(task.label, `金币 +${task.reward}`, (progress / task.target) * 100);
    const button = card.querySelector<HTMLButtonElement>("button");
    if (button) {
      const ready = progress >= task.target && !state.claimed;
      button.textContent = state.claimed ? "已领" : ready ? "领取" : `${progress}/${task.target}`;
      button.disabled = !ready;
      button.addEventListener("click", () => {
        if (!ready) return;
        profile.coins += task.reward;
        profile.tasks[task.id] = { ...state, claimed: true };
        saveAndRefresh("tasks");
      });
    }
    elements.drawerBody.append(card);
  }
}

function renderShop(): void {
  elements.drawerBody.innerHTML = "";
  elements.drawerBody.append(currencyLine(profile));

  const hero = document.createElement("div");
  hero.className = "shop-hero";
  const ownedCount = GEAR.filter((gear) => profile.ownedGear.includes(gear.id)).length;
  hero.innerHTML = `<strong>装备商城</strong><span>${GEAR.length} 件装备 · 已拥有 ${ownedCount} 件</span>`;
  elements.drawerBody.append(hero);

  const tabs = document.createElement("div");
  tabs.className = "shop-tabs";
  for (const slot of GEAR_SLOTS) {
    const count = GEAR.filter((gear) => gear.slot === slot).length;
    const button = document.createElement("button");
    button.type = "button";
    button.className = slot === activeShopSlot ? "active" : "";
    button.innerHTML = `<span>${slotLabel(slot)}</span><b>${count} 件</b>`;
    button.addEventListener("click", () => {
      activeShopSlot = slot;
      renderShop();
    });
    tabs.append(button);
  }
  elements.drawerBody.append(tabs);

  const items = GEAR.filter((gear) => gear.slot === activeShopSlot).sort(compareGear);
  const summary = document.createElement("p");
  summary.className = "small-copy shop-category-summary";
  summary.textContent = `${slotLabel(activeShopSlot)} · 全部 ${items.length} 件，图片按原比例完整显示。`;
  elements.drawerBody.append(summary);

  const list = document.createElement("div");
  list.className = "shop-grid";
  for (const item of items) {
    const owned = profile.ownedGear.includes(item.id);
    const selected = profile.gear[item.slot] === item.id;
    const card = gearCard(item, selected, () => {
      if (owned) {
        if (!selected) {
          profile.gear[item.slot] = item.id;
          saveAndRefresh("shop");
        }
        return;
      }
      if (profile.coins < item.price) return;
      profile.coins -= item.price;
      profile.ownedGear.push(item.id);
      profile.gear[item.slot] = item.id;
      saveAndRefresh("shop");
    });
    card.classList.add("shop-sku-card");
    card.classList.toggle("owned", owned);
    const button = card.querySelector<HTMLButtonElement>("button");
    if (button) {
      if (selected) {
        button.textContent = "已装";
        button.disabled = true;
      } else if (owned) {
        button.textContent = "装备";
      } else {
        button.textContent = profile.coins >= item.price ? "购买" : "不足";
        button.disabled = profile.coins < item.price;
      }
    }
    list.append(card);
  }
  elements.drawerBody.append(list);
}

function renderCoach(): void {
  elements.drawerBody.innerHTML = "";
  const tips = profile.coachTips.length > 0 ? profile.coachTips : defaultCoachTips();
  for (const [index, tip] of tips.entries()) {
    const card = infoCard(`建议 ${index + 1}`, "赛后复盘", tip);
    const button = card.querySelector<HTMLButtonElement>("button");
    if (button) button.remove();
    elements.drawerBody.append(card);
  }
  addMetric(profile, "coach", 1);
  persistProfile("coach view");
}

function renderAnalytics(): void {
  elements.drawerBody.innerHTML = "";
  elements.drawerBody.append(statGrid([
    ["总对局", profile.telemetry.matches ?? 0],
    ["胜场", profile.telemetry.wins ?? 0],
    ["扣杀", profile.telemetry.smashes ?? 0],
    ["最长回合", profile.telemetry.rallies ?? 0],
    ["排位积分", profile.ranked.points],
    ["活动完成", Object.values(profile.completedChallenges).filter(Boolean).length]
  ]));
  elements.drawerBody.append(infoCard("平衡观察", "本地指标", balanceSummary()));
}

function renderRules(): void {
  elements.drawerBody.innerHTML = "";
  const mode = document.createElement("div");
  mode.className = "segmented";
  for (const item of [
    ["ai", "AI 训练"],
    ["ranked", "排位"],
    ["career", "生涯"],
    ["pvp", "本地 PvP"],
    ["tutorial", "教学"],
    ["challenge", "活动"]
  ] as [GameMode, string][]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item[1];
    button.classList.toggle("active", currentMode === item[0]);
    button.addEventListener("click", () => {
      if (item[0] === "challenge") {
        startChallenge(ACTIVITY_CHALLENGES.find((challenge) => challenge.id === activeChallengeId) ?? ACTIVITY_CHALLENGES[0]);
        return;
      }
      startConfiguredMatch(item[0]);
    });
    mode.append(button);
  }
  elements.drawerBody.append(mode);

  const rules = document.createElement("div");
  rules.className = "segmented";
  for (const rule of RULE_CONFIGS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = rule.name.replace("正式制", "");
    button.classList.toggle("active", currentRule === rule.id);
    button.addEventListener("click", () => {
      currentRule = rule.id;
      writeSettingsToProfile();
      persistProfile("rule change");
      applyLoadout();
      renderRules();
    });
    rules.append(button);
  }
  elements.drawerBody.append(rules);

  const quality = document.createElement("div");
  quality.className = "segmented";
  for (const item of [
    ["auto", "自动"],
    ["performance", "性能"],
    ["balanced", "均衡"],
    ["cinematic", "影院"]
  ] as [VisualQuality, string][]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item[1];
    button.classList.toggle("active", visualQuality === item[0]);
    button.addEventListener("click", () => {
      visualQuality = item[0];
      game.setVisualQuality(visualQuality);
      writeSettingsToProfile();
      persistProfile("visual quality");
      renderRules();
    });
    quality.append(button);
  }
  elements.drawerBody.append(quality);

  elements.drawerBody.append(
    toggleCard("辅助跑位", "开启后会轻推到合理击球区，新手默认开启。", courtAssist, (enabled) => {
      courtAssist = enabled;
      game.setAssist(enabled);
      writeSettingsToProfile();
      persistProfile("assist setting");
    })
  );
  elements.drawerBody.append(
    toggleCard("冲刺辅助", "把左下角“疾”收进菜单，开启后在需要补位时自动冲刺。", sprintAssist, (enabled) => {
      sprintAssist = enabled;
      game.setSprintAssist(enabled);
      game.setSprint(false);
      writeSettingsToProfile();
      persistProfile("sprint setting");
    })
  );
}

function renderAccount(): void {
  elements.drawerBody.innerHTML = "";
  const accountCurrency = currencyLine(profile);
  bindMoneyCodeUnlock(accountCurrency);
  elements.drawerBody.append(accountCurrency);

  const userLabel = currentUser?.email ?? "本机试玩";
  const statusCard = infoCard("云端账号", userLabel, cloudSyncText);
  const syncButton = statusCard.querySelector<HTMLButtonElement>("button");
  if (syncButton) {
    syncButton.textContent = currentUser ? "立即同步" : "登录";
    syncButton.addEventListener("click", () => {
      if (!currentUser) {
        closeDrawer();
        showAuthScreen(isCloudConfigured ? "请登录账号后同步云端存档。" : "请先配置 Supabase 后再登录。");
        return;
      }
      persistProfile("manual sync");
      renderAccount();
    });
  }
  elements.drawerBody.append(statusCard);

  const progressCard = infoCard(
    "云端保存范围",
    "装备、购买、配置、进度、任务、统计",
    "当前 Profile 会整体保存到 player_profiles.profile，对局结算会额外写入 match_records。"
  );
  const progressButton = progressCard.querySelector<HTMLButtonElement>("button");
  if (progressButton) progressButton.remove();
  elements.drawerBody.append(progressCard);

  const logoutCard = infoCard("退出账号", "回到登录首页", "退出后本机仍保留最近一次缓存，重新登录会优先读取云端。");
  const logoutButton = logoutCard.querySelector<HTMLButtonElement>("button");
  if (logoutButton) {
    logoutButton.textContent = "退出";
    logoutButton.disabled = !currentUser;
    logoutButton.addEventListener("click", () => {
      void signOutFromGame();
    });
  }
  elements.drawerBody.append(logoutCard);
}

async function signOutFromGame(): Promise<void> {
  try {
    if (isCloudConfigured && currentUser) await signOut();
  } catch (error) {
    showToast(friendlyError(error));
  }
  currentUser = null;
  cloudSyncText = "已退出登录";
  closeDrawer();
  showAuthScreen("已退出登录，请重新登录。");
}

function toggleCard(title: string, copy: string, checked: boolean, onChange: (enabled: boolean) => void): HTMLElement {
  const card = document.createElement("label");
  card.className = "item-card toggle-card";
  card.innerHTML = `<span class="swatch" style="background:#39c7a5"></span><span><h3>${title}</h3><p>${copy}</p></span>`;
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = checked;
  checkbox.addEventListener("change", () => onChange(checkbox.checked));
  card.append(checkbox);
  return card;
}

function itemCard(title: string, meta: string, copy: string): HTMLElement {
  const card = document.createElement("article");
  card.className = "item-card";
  card.innerHTML = `
    <span class="swatch" style="background:#2b433a"></span>
    <span>
      <h3>${title}</h3>
      <p>${meta}</p>
      <p>${copy}</p>
    </span>
    <button type="button">选择</button>
  `;
  return card;
}

function infoCard(title: string, meta: string, copy: string): HTMLElement {
  return itemCard(title, meta, copy);
}

function progressCard(title: string, copy: string, progress: number): HTMLElement {
  const card = itemCard(title, copy, "");
  const body = card.children[1] as HTMLElement;
  const bar = document.createElement("div");
  bar.className = "progress";
  bar.innerHTML = `<b style="width:${Math.max(0, Math.min(100, progress))}%"></b>`;
  body.append(bar);
  return card;
}

function gearCard(item: GearItem, selected: boolean, onClick: () => void): HTMLElement {
  const modifiers = Object.entries(item.modifiers);
  const modifierHtml = modifiers
    .map(
      ([key, value]) =>
        `<b class="${value >= 0 ? "buff" : "nerf"}">${attributeLabel(key)} ${value > 0 ? "+" : ""}${value}</b>`
    )
    .join("");
  const card = document.createElement("article");
  card.className = "item-card gear-card";
  card.classList.toggle("selected", selected);
  card.style.setProperty("--gear-accent", hexColor(item.accent));
  card.innerHTML = `
    <span class="gear-art">
      <img src="${assetUrl(item.image)}" alt="${item.name}" draggable="false" />
      <i>${item.rarity}</i>
    </span>
    <span class="gear-copy">
      <span class="gear-meta"><em>${slotLabel(item.slot)}</em><em>${item.price} 金币</em></span>
      <h3>${item.name}</h3>
      <p class="gear-tagline">${item.tagline}</p>
      <p>${item.note}</p>
      <span class="modifier-row">${modifierHtml}</span>
    </span>
    <button type="button">装备</button>
  `;
  const button = card.querySelector<HTMLButtonElement>("button");
  if (button) {
    button.textContent = selected ? "已装" : "装备";
    button.addEventListener("click", onClick);
  }
  return card;
}

function fighterCard(fighter: (typeof FIGHTERS)[number], selected: boolean, onClick: () => void): HTMLElement {
  const topStats = Object.entries(fighter.attributes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([key, value]) => `<b>${attributeLabel(key)} ${value}</b>`)
    .join("");
  const card = document.createElement("article");
  card.className = "item-card fighter-card";
  card.style.setProperty("--fighter-color", hexColor(fighter.color));
  card.innerHTML = `
    <span class="fighter-avatar">
      <img src="${assetUrl(fighter.portrait)}" alt="${fighter.name}" draggable="false" />
    </span>
    <span class="fighter-copy">
      <span class="gear-meta"><em>${fighter.gender}</em><em>${fighter.archetype}</em><em>${fighter.skill}</em></span>
      <h3>${fighter.name}</h3>
      <p>${fighter.summary}</p>
      <span class="fighter-tags"><b>强项：${fighter.strengths.join(" / ")}</b><b>短板：${fighter.weaknesses.join(" / ")}</b></span>
      <span class="modifier-row">${topStats}</span>
    </span>
    <button type="button">${selected ? "已选" : "选择"}</button>
  `;
  const button = card.querySelector<HTMLButtonElement>("button");
  if (button) button.addEventListener("click", onClick);
  return card;
}

function currencyLine(state: Profile): HTMLElement {
  const line = document.createElement("div");
  line.className = "currency";
  line.innerHTML = `<strong>金币 ${state.coins}</strong><strong>钻石 ${state.gems}</strong>`;
  return line;
}

function bindMoneyCodeUnlock(line: HTMLElement): void {
  const coin = line.querySelector<HTMLElement>("strong");
  if (!coin) return;
  coin.classList.add("coin-code-trigger");
  coin.setAttribute("role", "button");
  coin.tabIndex = 0;
  let lastTapAt = 0;
  coin.addEventListener("pointerup", (event) => {
    const now = performance.now();
    if (now - lastTapAt < 420) {
      event.preventDefault();
      lastTapAt = 0;
      openMoneyCodePrompt();
      return;
    }
    lastTapAt = now;
  });
  coin.addEventListener("dblclick", (event) => {
    event.preventDefault();
    openMoneyCodePrompt();
  });
  coin.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    openMoneyCodePrompt();
  });
}

function openMoneyCodePrompt(): void {
  const now = performance.now();
  if (moneyCodePromptOpen || now - lastMoneyCodeAt < 500) return;
  moneyCodePromptOpen = true;
  lastMoneyCodeAt = now;
  const answer = window.prompt("请输入口令");
  moneyCodePromptOpen = false;
  lastMoneyCodeAt = performance.now();
  if (answer === null) return;
  if (answer.trim().toLowerCase() !== "show me the money") {
    showToast("口令不正确");
    return;
  }
  profile.coins += 1000;
  persistProfile("money code");
  showToast("金币 +1000");
  renderAccount();
}

function statGrid(items: [string, string | number][]): HTMLElement {
  const grid = document.createElement("div");
  grid.className = "stat-grid";
  for (const [label, value] of items) {
    const tile = document.createElement("div");
    tile.className = "stat-tile";
    tile.innerHTML = `<span class="small-copy">${label}</span><strong>${value}</strong>`;
    grid.append(tile);
  }
  return grid;
}

function saveAndRefresh(panel: string): void {
  persistProfile("profile refresh");
  applyLoadout();
  renderPanel(panel);
}

function handleMatchEnd(payload: MatchEndPayload): void {
  addMetric(profile, "matches", 1);
  addMetric(profile, "smashes", payload.stats.smashes);
  addMetric(profile, "rallies", payload.stats.longestRally);
  if (payload.winner === "home") addMetric(profile, "wins", 1);

  const rewardLines: string[] = [];
  const baseCoins = payload.winner === "home" ? 90 : 40;
  profile.coins += baseCoins;
  rewardLines.push(`基础奖励 +${baseCoins} 金币`);

  if (currentMode === "ranked") rewardLines.push(applyRankedResult(payload));
  if (currentMode === "career") rewardLines.push(applyCareerResult(payload));
  if (currentMode === "challenge") rewardLines.push(applyChallengeResult(payload));

  profile.coachTips = coachTipsFromMatch(payload);
  persistProfile("match end");
  if (currentUser && isCloudConfigured) {
    void saveMatchRecord(currentUser, {
      mode: currentMode,
      ruleId: currentRule,
      winner: payload.winner,
      score: payload.state.games.map((game) => `${game.home}:${game.away}`).join(" / "),
      stats: payload.stats,
      rewards: rewardLines
    }).catch((error) => {
      cloudSyncText = `对局记录保存失败：${friendlyError(error)}`;
      console.warn("Failed to save match record", error);
    });
  }

  const games = payload.state.games.map((game) => `${game.home}:${game.away}`).join(" / ");
  elements.settlementTitle.textContent = payload.winner === "home" ? "胜利" : "惜败";
  elements.settlementScore.textContent = games;
  elements.settlementStats.innerHTML = "";
  const statRows: [string, string | number][] = [
    ["最长回合", payload.stats.longestRally],
    ["扣杀次数", payload.stats.smashes],
    ["完美击球", payload.stats.perfects],
    ["非受迫失误", payload.stats.errors],
    ["奖励", rewardLines.join(" · ")]
  ];
  for (const [label, value] of statRows) {
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = String(value);
    elements.settlementStats.append(dt, dd);
  }
  elements.settlement.classList.remove("hidden");
}

function applyRankedResult(payload: MatchEndPayload): string {
  if (payload.winner === "home") {
    profile.ranked.wins += 1;
    profile.ranked.streak += 1;
    const gain = 32 + Math.min(15, profile.ranked.streak * 3);
    profile.ranked.points += gain;
    profile.ranked.bestPoints = Math.max(profile.ranked.bestPoints, profile.ranked.points);
    addMetric(profile, "rankedWins", 1);
    return `排位 +${gain} 分`;
  }
  profile.ranked.losses += 1;
  profile.ranked.streak = 0;
  const loss = Math.min(18, profile.ranked.points);
  profile.ranked.points -= loss;
  return `排位 -${loss} 分`;
}

function applyCareerResult(payload: MatchEndPayload): string {
  if (payload.winner !== "home") return "生涯挑战未推进";
  const stage = currentCareerStage();
  const before = profile.careerWins[stage.id] ?? 0;
  const after = Math.min(stage.requiredWins, before + 1);
  profile.careerWins[stage.id] = after;
  if (after >= stage.requiredWins && before < stage.requiredWins) {
    profile.coins += stage.rewardCoins;
    addMetric(profile, "career", 1);
    return `完成 ${stage.name} +${stage.rewardCoins} 金币`;
  }
  return `${stage.name} 进度 ${after}/${stage.requiredWins}`;
}

function applyChallengeResult(payload: MatchEndPayload): string {
  const challenge = ACTIVITY_CHALLENGES.find((item) => item.id === activeChallengeId) ?? ACTIVITY_CHALLENGES[0];
  const success = challengeSucceeded(challenge, payload);
  if (!success) return `${challenge.name} 未达成`;
  if (!profile.completedChallenges[challenge.id]) {
    profile.completedChallenges[challenge.id] = true;
    profile.coins += challenge.rewardCoins;
    addMetric(profile, "challenges", 1);
    return `${challenge.name} +${challenge.rewardCoins} 金币`;
  }
  profile.coins += Math.round(challenge.rewardCoins * 0.35);
  return `${challenge.name} 重复奖励 +${Math.round(challenge.rewardCoins * 0.35)} 金币`;
}

function challengeSucceeded(challenge: ActivityChallenge, payload: MatchEndPayload): boolean {
  if (challenge.id === "survival") return payload.winner === "home" && payload.stats.errors <= 2 && payload.stats.netFaults === 0;
  if (challenge.metric === "smashes") return payload.stats.smashes >= challenge.target;
  if (challenge.metric === "rallies") return payload.stats.longestRally >= challenge.target;
  if (challenge.metric === "perfects") return payload.stats.perfects >= challenge.target;
  return false;
}

function coachTipsFromMatch(payload: MatchEndPayload): string[] {
  const tips: string[] = [];
  if (payload.stats.smashes >= 8) tips.push("你过度使用扣杀，体力消耗偏快。下一场可以用高远球先压后场，再找更高质量的扣杀窗口。");
  if (payload.stats.errors >= 5) tips.push("非受迫失误偏多，说明击球时机或落点选择太冒险。建议在勉强球时优先挑球和高远球。");
  if (payload.stats.longestRally < 5) tips.push("回合偏短，说明攻防转换还没有完全展开。用吊球和网前小球能更好地调动对手。");
  if (payload.stats.perfects >= 4) tips.push("完美击球数量不错，可以继续练习主动站位，把优势转成更多主动得分。");
  if (payload.winner !== "home") tips.push("输球局优先复盘体力曲线和关键分选择，赛点前的稳健战术通常比强攻更可靠。");
  if (tips.length === 0) tips.push("整体表现稳定。下一步建议尝试排位或精准落点挑战，检验落点控制。");
  return tips.slice(0, 3);
}

function defaultCoachTips(): string[] {
  return [
    "先完成一场比赛，AI 教练会根据扣杀、失误、最长回合和完美击球给出建议。",
    "新手阶段建议开启辅助跑位，把注意力放在击球时机和落点方向上。",
    "排位前优先装备稳定护腕或控制拍，能减少被动球的非受迫失误。"
  ];
}

function balanceSummary(): string {
  const matches = profile.telemetry.matches ?? 0;
  const wins = profile.telemetry.wins ?? 0;
  const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;
  const smashes = profile.telemetry.smashes ?? 0;
  if (matches === 0) return "暂无对局数据。完成几场比赛后，这里会展示胜率、打法倾向和装备公平性提示。";
  if (winRate > 70 && profile.ranked.points < 260) return "当前胜率较高，可以进入排位赛验证强度。";
  if (smashes > matches * 8) return "打法偏强攻，建议补充控制型球拍或练习吊球。";
  return `当前胜率 ${winRate}%。角色与装备暂未出现明显异常倾向。`;
}

function currentTier(): RankTier {
  return [...RANK_TIERS].reverse().find((tier) => profile.ranked.points >= tier.minPoints) ?? RANK_TIERS[0];
}

function nextTier(): RankTier | undefined {
  return RANK_TIERS.find((tier) => tier.minPoints > profile.ranked.points);
}

function progressToNextTier(tier: RankTier, next: RankTier): number {
  const span = next.minPoints - tier.minPoints;
  return ((profile.ranked.points - tier.minPoints) / span) * 100;
}

function currentCareerStage() {
  return CAREER_STAGES.find((stage) => (profile.careerWins[stage.id] ?? 0) < stage.requiredWins) ?? CAREER_STAGES[CAREER_STAGES.length - 1];
}

function slotLabel(slot: GearSlot): string {
  return {
    racket: "球拍",
    shoes: "球鞋",
    wrist: "护腕",
    jersey: "球衣",
    shuttle: "羽毛球"
  }[slot];
}

function attributeLabel(key: string): string {
  return (
    {
      power: "力量",
      speed: "速度",
      agility: "灵巧",
      stamina: "耐力",
      control: "控球",
      defense: "防守",
      reaction: "反应",
      mentality: "心态"
    } as Record<string, string>
  )[key] ?? key;
}

function rarityColor(rarity: GearItem["rarity"]): string {
  return {
    普通: "#6f8178",
    稀有: "#39c7a5",
    史诗: "#b78cff",
    传说: "#f3ca64",
    限定: "#f05f42"
  }[rarity];
}

function hexColor(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function compareGear(a: GearItem, b: GearItem): number {
  const priority: Record<GearItem["rarity"], number> = { 限定: 0, 传说: 1, 史诗: 2, 稀有: 3, 普通: 4 };
  return priority[a.rarity] - priority[b.rarity] || b.price - a.price;
}
