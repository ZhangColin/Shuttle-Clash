export type ShotType = "clear" | "smash" | "drop" | "lift" | "net" | "drive";
export type GearSlot = "racket" | "shoes" | "wrist" | "jersey" | "shuttle";

export interface Attributes {
  power: number;
  speed: number;
  agility: number;
  stamina: number;
  control: number;
  defense: number;
  reaction: number;
  mentality: number;
}

export type FighterGender = "男" | "女";
export type HairStyle = "short" | "undercut" | "bob" | "pony" | "bun" | "braids";

export interface FighterVisual {
  gender: FighterGender;
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  height: number;
  build: number;
  shoulder: number;
  jerseyAccent: number;
  shorts: number;
  headband?: number;
  sleeve?: number;
}

export interface Fighter {
  id: string;
  name: string;
  gender: FighterGender;
  archetype: string;
  color: number;
  portrait: string;
  skill: string;
  strengths: string[];
  weaknesses: string[];
  summary: string;
  visual: FighterVisual;
  attributes: Attributes;
}

export interface GearItem {
  id: string;
  slot: GearSlot;
  name: string;
  rarity: "普通" | "稀有" | "史诗" | "传说" | "限定";
  price: number;
  image: string;
  accent: number;
  tagline: string;
  modifiers: Partial<Attributes>;
  note: string;
}

export interface TaskItem {
  id: string;
  label: string;
  target: number;
  reward: number;
  metric:
    | "matches"
    | "wins"
    | "smashes"
    | "rallies"
    | "tutorial"
    | "rankedWins"
    | "career"
    | "challenges"
    | "coach";
}

export interface RankTier {
  id: string;
  name: string;
  minPoints: number;
  reward: string;
}

export interface CareerStage {
  id: string;
  name: string;
  arena: string;
  opponent: string;
  requiredWins: number;
  rewardCoins: number;
  unlock: string;
}

export interface ActivityChallenge {
  id: string;
  name: string;
  goal: string;
  target: number;
  metric: "smashes" | "rallies" | "perfects" | "netFaults";
  rewardCoins: number;
  ruleId: "short11" | "future15" | "official21";
  modeHint: string;
}

export const SHOT_LABELS: Record<ShotType, string> = {
  clear: "高远",
  smash: "扣杀",
  drop: "吊球",
  lift: "挑球",
  net: "网前",
  drive: "平抽"
};

type FighterSeed = Omit<Fighter, "portrait"> & Partial<Pick<Fighter, "portrait">>;

function defineFighters(items: FighterSeed[]): Fighter[] {
  return items.map((item) => ({
    ...item,
    portrait: item.portrait ?? `/fighters/portraits/${item.id}.jpg`
  }));
}

export const FIGHTERS: Fighter[] = defineFighters([
  {
    id: "allround",
    name: "全能新星",
    gender: "男",
    archetype: "均衡型",
    color: 0x39c7a5,
    skill: "关键分专注",
    strengths: ["稳定", "容错", "关键分"],
    weaknesses: ["爆发一般", "特色不极端"],
    summary: "稳定、容错高，适合完整学习单打节奏。",
    visual: {
      gender: "男",
      skin: 0xf0c8a4,
      hair: 0x2a1c16,
      hairStyle: "short",
      height: 1,
      build: 1,
      shoulder: 1,
      jerseyAccent: 0xf4f7ef,
      shorts: 0x16221e,
      headband: 0x39c7a5
    },
    attributes: { power: 68, speed: 70, agility: 69, stamina: 72, control: 70, defense: 68, reaction: 70, mentality: 76 }
  },
  {
    id: "storm",
    name: "暴风杀手",
    gender: "男",
    archetype: "扣杀型",
    color: 0xf05f42,
    skill: "暴风扣杀",
    strengths: ["力量", "扣杀", "压制"],
    weaknesses: ["体力消耗", "控球容错"],
    summary: "强攻压制，扣杀威力高但体力消耗明显。",
    visual: {
      gender: "男",
      skin: 0xd9a071,
      hair: 0x18100d,
      hairStyle: "undercut",
      height: 1.05,
      build: 1.12,
      shoulder: 1.16,
      jerseyAccent: 0xffd0c6,
      shorts: 0x201412,
      headband: 0xf05f42,
      sleeve: 0xf05f42
    },
    attributes: { power: 88, speed: 67, agility: 62, stamina: 64, control: 58, defense: 58, reaction: 66, mentality: 70 }
  },
  {
    id: "fox",
    name: "闪电狐",
    gender: "女",
    archetype: "灵巧型",
    color: 0xf5b84b,
    skill: "影步",
    strengths: ["速度", "网前", "救球"],
    weaknesses: ["杀球威力", "硬碰硬"],
    summary: "启动快，网前灵活，适合调动与救球。",
    visual: {
      gender: "女",
      skin: 0xf2c6a1,
      hair: 0x4a2512,
      hairStyle: "pony",
      height: 0.96,
      build: 0.88,
      shoulder: 0.88,
      jerseyAccent: 0xffefc0,
      shorts: 0x241a11,
      headband: 0xf5b84b
    },
    attributes: { power: 57, speed: 88, agility: 90, stamina: 69, control: 72, defense: 66, reaction: 82, mentality: 68 }
  },
  {
    id: "wall",
    name: "铁壁守卫",
    gender: "男",
    archetype: "防守型",
    color: 0x5f8ff2,
    skill: "钢铁接杀",
    strengths: ["防守", "耐力", "长回合"],
    weaknesses: ["启动速度", "主动得分"],
    summary: "接杀稳、耐力高，能把比赛拖进长回合。",
    visual: {
      gender: "男",
      skin: 0xc78f68,
      hair: 0x12100f,
      hairStyle: "short",
      height: 1.08,
      build: 1.16,
      shoulder: 1.2,
      jerseyAccent: 0xd6e4ff,
      shorts: 0x131b2b,
      sleeve: 0x5f8ff2
    },
    attributes: { power: 60, speed: 64, agility: 63, stamina: 88, control: 66, defense: 90, reaction: 78, mentality: 74 }
  },
  {
    id: "tactician",
    name: "战术大师",
    gender: "女",
    archetype: "控制型",
    color: 0xb78cff,
    skill: "精准落点",
    strengths: ["控球", "变线", "心态"],
    weaknesses: ["直接爆发", "被动硬防"],
    summary: "吊球、假动作和调动能力强，适合策略型打法。",
    visual: {
      gender: "女",
      skin: 0xf1bc92,
      hair: 0x2a1510,
      hairStyle: "bob",
      height: 0.99,
      build: 0.92,
      shoulder: 0.92,
      jerseyAccent: 0xe5d6ff,
      shorts: 0x22172f,
      headband: 0xb78cff
    },
    attributes: { power: 61, speed: 70, agility: 76, stamina: 70, control: 90, defense: 66, reaction: 75, mentality: 82 }
  },
  {
    id: "support",
    name: "双打指挥",
    gender: "女",
    archetype: "辅助型",
    color: 0x62d5f7,
    skill: "补位预判",
    strengths: ["反应", "防守", "预判"],
    weaknesses: ["单拍终结", "力量"],
    summary: "反应和防守出色，为后续双打模式保留成长空间。",
    visual: {
      gender: "女",
      skin: 0xe8b68f,
      hair: 0x24140f,
      hairStyle: "braids",
      height: 0.98,
      build: 0.94,
      shoulder: 0.94,
      jerseyAccent: 0xdaf7ff,
      shorts: 0x10232a,
      headband: 0x62d5f7,
      sleeve: 0x62d5f7
    },
    attributes: { power: 58, speed: 73, agility: 72, stamina: 78, control: 74, defense: 82, reaction: 86, mentality: 78 }
  },
  {
    id: "blade",
    name: "赤刃突击手",
    gender: "女",
    archetype: "突击型",
    color: 0xff6b7a,
    skill: "抢点突袭",
    strengths: ["上网", "平抽", "速度"],
    weaknesses: ["后场防守", "耐力"],
    summary: "前中场抢点快，擅长把平抽挡转成突然进攻。",
    visual: {
      gender: "女",
      skin: 0xe7a77f,
      hair: 0x2b0d12,
      hairStyle: "bun",
      height: 0.95,
      build: 0.9,
      shoulder: 0.9,
      jerseyAccent: 0xffccd3,
      shorts: 0x2b1216,
      headband: 0xff6b7a,
      sleeve: 0xff6b7a
    },
    attributes: { power: 66, speed: 86, agility: 84, stamina: 62, control: 70, defense: 59, reaction: 84, mentality: 72 }
  },
  {
    id: "anchor",
    name: "深蓝稳控者",
    gender: "男",
    archetype: "稳控型",
    color: 0x3f7cff,
    skill: "底线调度",
    strengths: ["高远", "防守", "控节奏"],
    weaknesses: ["网前灵动", "终结速度"],
    summary: "后场拉吊稳，能把对手锁在体能消耗的节奏里。",
    visual: {
      gender: "男",
      skin: 0xb98262,
      hair: 0x12151a,
      hairStyle: "undercut",
      height: 1.04,
      build: 1.08,
      shoulder: 1.1,
      jerseyAccent: 0xd8e4ff,
      shorts: 0x111a33,
      headband: 0x3f7cff
    },
    attributes: { power: 64, speed: 62, agility: 61, stamina: 86, control: 82, defense: 84, reaction: 74, mentality: 80 }
  },
  {
    id: "spark",
    name: "荧光节奏师",
    gender: "女",
    archetype: "节奏型",
    color: 0x9df05a,
    skill: "连拍加速",
    strengths: ["连续进攻", "反应", "体能"],
    weaknesses: ["单次重杀", "落点极限"],
    summary: "越打越快，适合喜欢多拍压迫和连续变速的玩家。",
    visual: {
      gender: "女",
      skin: 0xf3c2a0,
      hair: 0x5a331c,
      hairStyle: "pony",
      height: 1.01,
      build: 0.96,
      shoulder: 0.96,
      jerseyAccent: 0xeaffd1,
      shorts: 0x14240d,
      headband: 0x9df05a
    },
    attributes: { power: 62, speed: 78, agility: 79, stamina: 84, control: 74, defense: 70, reaction: 82, mentality: 74 }
  },
  {
    id: "zen",
    name: "白羽禅心",
    gender: "男",
    archetype: "心态型",
    color: 0xeef4ec,
    skill: "赛点冷静",
    strengths: ["心态", "控球", "关键分"],
    weaknesses: ["冲刺", "强攻爆发"],
    summary: "关键分极稳，适合用落点和耐心拆解对手。",
    visual: {
      gender: "男",
      skin: 0xe2ad87,
      hair: 0x1c1c1c,
      hairStyle: "short",
      height: 1.02,
      build: 0.98,
      shoulder: 0.98,
      jerseyAccent: 0xf3ca64,
      shorts: 0x252927,
      headband: 0xeef4ec
    },
    attributes: { power: 59, speed: 66, agility: 68, stamina: 76, control: 86, defense: 74, reaction: 76, mentality: 92 }
  }
]);

type GearSeed = Omit<GearItem, "image" | "accent" | "tagline"> & Partial<Pick<GearItem, "image" | "accent" | "tagline">>;

const SLOT_IMAGE_PREFIX: Record<GearSlot, string> = {
  racket: "racket",
  shoes: "shoes",
  wrist: "wrist",
  jersey: "jersey",
  shuttle: "shuttle"
};

const RARITY_IMAGE_KEY: Record<GearItem["rarity"], string> = {
  普通: "common",
  稀有: "rare",
  史诗: "epic",
  传说: "legendary",
  限定: "limited"
};

const RARITY_ACCENTS: Record<GearItem["rarity"], number> = {
  普通: 0x6f8178,
  稀有: 0x39c7a5,
  史诗: 0xb78cff,
  传说: 0xf3ca64,
  限定: 0xf05f42
};

function gearAccent(item: GearSeed): number {
  if (item.accent) return item.accent;
  const id = item.id;
  if (id.includes("storm") || id.includes("power") || id.includes("comet") || id.includes("turbo") || id.includes("eclipse")) return 0xf05f42;
  if (id.includes("control") || id.includes("ice") || id.includes("mirror") || id.includes("aero") || id.includes("feather")) return 0x62d5f7;
  if (id.includes("shield") || id.includes("anchor") || id.includes("titan") || id.includes("heavy")) return 0x5f8ff2;
  if (id.includes("champion") || id.includes("final") || id.includes("festival") || id.includes("guardian")) return 0xf3ca64;
  if (id.includes("dash") || id.includes("speed") || id.includes("city")) return 0xf5b84b;
  if (id.includes("nebula") || id.includes("pulse") || id.includes("aurora")) return 0xb78cff;
  if (id.includes("arc") || id.includes("glide") || id.includes("cool") || id.includes("focus")) return 0x39c7a5;
  if (id.includes("abyss")) return 0xd94cff;
  return RARITY_ACCENTS[item.rarity];
}

function defineGear(items: GearSeed[]): GearItem[] {
  return items.map((item) => ({
    ...item,
    image: item.image ?? `/gear/sku/${item.id}.jpg`,
    accent: gearAccent(item),
    tagline: item.tagline ?? item.note
  }));
}

export const GEAR: GearItem[] = defineGear([
  {
    id: "starter-racket",
    slot: "racket",
    name: "均衡训练拍",
    rarity: "普通",
    price: 0,
    modifiers: { power: 3, control: 3 },
    note: "稳定手感，适合新手局。"
  },
  {
    id: "storm-racket",
    slot: "racket",
    name: "裂风进攻拍",
    rarity: "稀有",
    price: 360,
    modifiers: { power: 12, control: -5, stamina: -2 },
    note: "杀球更快，落点更考验时机。"
  },
  {
    id: "control-racket",
    slot: "racket",
    name: "星线控制拍",
    rarity: "稀有",
    price: 360,
    modifiers: { control: 13, power: -4 },
    note: "吊球与网前更精准。"
  },
  {
    id: "shield-racket",
    slot: "racket",
    name: "磐石防守拍",
    rarity: "史诗",
    price: 780,
    modifiers: { defense: 14, reaction: 8, power: -3 },
    note: "接杀质量更高，反击更稳。"
  },
  {
    id: "champion-racket",
    slot: "racket",
    name: "冠军金线拍",
    rarity: "传说",
    price: 1280,
    modifiers: { power: 10, control: 10, mentality: 6 },
    note: "进攻与控球兼顾，适合高段位。"
  },
  {
    id: "arcblade-racket",
    slot: "racket",
    name: "弧刃截击拍",
    rarity: "稀有",
    price: 520,
    modifiers: { control: 8, reaction: 5, power: 2 },
    tagline: "平抽挡和中前场截击更干脆。",
    note: "拍框回弹快，适合主动压网。"
  },
  {
    id: "nebula-racket",
    slot: "racket",
    name: "星云控场拍",
    rarity: "史诗",
    price: 860,
    modifiers: { control: 16, mentality: 5, power: -2 },
    tagline: "把吊球、小球和变线打成武器。",
    note: "高控制低暴力，适合战术型玩家。"
  },
  {
    id: "comet-racket",
    slot: "racket",
    name: "彗星爆杀拍",
    rarity: "传说",
    price: 1360,
    modifiers: { power: 16, speed: 5, control: 3, defense: -4 },
    tagline: "把半高球直接变成得分机会。",
    note: "极强进攻拍，防守容错略低。"
  },
  {
    id: "abyss-racket",
    slot: "racket",
    name: "曜黑深渊拍",
    rarity: "限定",
    price: 1680,
    modifiers: { power: 11, control: 11, mentality: 9 },
    tagline: "限定黑金外观，攻防全能收藏款。",
    note: "高端收藏装备，属性被排位压缩。"
  },
  {
    id: "starter-shoes",
    slot: "shoes",
    name: "球馆轻步鞋",
    rarity: "普通",
    price: 0,
    modifiers: { speed: 4, agility: 3 },
    note: "启动轻快，耐力消耗均衡。"
  },
  {
    id: "dash-shoes",
    slot: "shoes",
    name: "疾影球鞋",
    rarity: "史诗",
    price: 680,
    modifiers: { speed: 15, agility: 7, stamina: -5 },
    note: "冲刺补位更强，长回合压力更高。"
  },
  {
    id: "anchor-shoes",
    slot: "shoes",
    name: "稳踏球鞋",
    rarity: "稀有",
    price: 420,
    modifiers: { defense: 7, control: 5, speed: -2 },
    note: "降低急停失误，防守站位更稳。"
  },
  {
    id: "glide-shoes",
    slot: "shoes",
    name: "凌步滑切鞋",
    rarity: "稀有",
    price: 520,
    modifiers: { speed: 8, agility: 8, stamina: -2 },
    tagline: "启动第一步更快，抢网更舒服。",
    note: "提升小范围变向和上网速度。"
  },
  {
    id: "mirror-shoes",
    slot: "shoes",
    name: "镜面反应鞋",
    rarity: "史诗",
    price: 820,
    modifiers: { agility: 10, reaction: 8, control: 4 },
    tagline: "更适合接杀、反抽和连续防守。",
    note: "提升反应和脚下调整质量。"
  },
  {
    id: "titan-shoes",
    slot: "shoes",
    name: "泰坦稳守鞋",
    rarity: "传说",
    price: 1160,
    modifiers: { defense: 14, stamina: 10, speed: -3 },
    tagline: "把被动防守拖成你的节奏。",
    note: "长回合更稳，爆发速度略降。"
  },
  {
    id: "nebula-shoes",
    slot: "shoes",
    name: "星轨限定鞋",
    rarity: "限定",
    price: 1420,
    modifiers: { speed: 10, agility: 8, mentality: 6 },
    tagline: "限定星轨灯效，移动轨迹更醒目。",
    note: "综合移动强化，适合排位和活动收藏。"
  },
  {
    id: "starter-wrist",
    slot: "wrist",
    name: "稳定护腕",
    rarity: "普通",
    price: 0,
    modifiers: { control: 4, defense: 3 },
    note: "降低被动球失误。"
  },
  {
    id: "focus-wrist",
    slot: "wrist",
    name: "专注护腕",
    rarity: "稀有",
    price: 420,
    modifiers: { mentality: 10, reaction: 5 },
    note: "关键分更稳，接高速球窗口更宽。"
  },
  {
    id: "power-wrist",
    slot: "wrist",
    name: "爆发护腕",
    rarity: "史诗",
    price: 720,
    modifiers: { power: 8, reaction: 5, control: -2 },
    note: "提升强攻威胁，容错稍低。"
  },
  {
    id: "ice-wrist",
    slot: "wrist",
    name: "冰蓝控球护腕",
    rarity: "稀有",
    price: 460,
    modifiers: { control: 8, stamina: 4 },
    tagline: "小球手感更细，长按蓄力更稳。",
    note: "适合新手从控球路线过渡。"
  },
  {
    id: "pulse-wrist",
    slot: "wrist",
    name: "脉冲反应护腕",
    rarity: "史诗",
    price: 760,
    modifiers: { reaction: 12, agility: 6, mentality: 3 },
    tagline: "来球再快，也多给你一点窗口。",
    note: "提升高速球应对和连续反抽。"
  },
  {
    id: "guardian-wrist",
    slot: "wrist",
    name: "守护者金环",
    rarity: "传说",
    price: 1120,
    modifiers: { defense: 12, mentality: 8, control: 5 },
    tagline: "关键分稳住手，防守质量更硬。",
    note: "防守和心态双强化，适合胶着局。"
  },
  {
    id: "starter-jersey",
    slot: "jersey",
    name: "训练球衣",
    rarity: "普通",
    price: 0,
    modifiers: { stamina: 4 },
    note: "基础体能恢复。"
  },
  {
    id: "cool-jersey",
    slot: "jersey",
    name: "速干战衣",
    rarity: "稀有",
    price: 450,
    modifiers: { stamina: 9, speed: 3 },
    note: "长回合恢复更舒服。"
  },
  {
    id: "final-jersey",
    slot: "jersey",
    name: "决赛披挂",
    rarity: "传说",
    price: 1180,
    modifiers: { mentality: 12, stamina: 8, control: 4 },
    note: "赛点局更稳定。"
  },
  {
    id: "city-jersey",
    slot: "jersey",
    name: "城市赛速攻衣",
    rarity: "稀有",
    price: 560,
    modifiers: { speed: 5, stamina: 7 },
    tagline: "轻量速干，适合高频跑动。",
    note: "兼顾移动和体力恢复。"
  },
  {
    id: "aero-jersey",
    slot: "jersey",
    name: "风翼机能战衣",
    rarity: "史诗",
    price: 840,
    modifiers: { agility: 8, stamina: 10, control: 2 },
    tagline: "拉吊跑动更轻，长回合更耐打。",
    note: "适合多拍和调动型打法。"
  },
  {
    id: "aurora-jersey",
    slot: "jersey",
    name: "极光冠军战衣",
    rarity: "传说",
    price: 1320,
    modifiers: { mentality: 12, stamina: 10, reaction: 4 },
    tagline: "赛点发光，关键分不手软。",
    note: "心态、体能和反应均衡强化。"
  },
  {
    id: "eclipse-jersey",
    slot: "jersey",
    name: "日蚀限定战衣",
    rarity: "限定",
    price: 1500,
    modifiers: { speed: 7, control: 7, mentality: 9 },
    tagline: "限定黑金涂装，上场就有压迫感。",
    note: "兼顾外观收藏和实战属性。"
  },
  {
    id: "starter-shuttle",
    slot: "shuttle",
    name: "标准训练球",
    rarity: "普通",
    price: 0,
    modifiers: { control: 2 },
    note: "飞行曲线稳定。"
  },
  {
    id: "speed-shuttle",
    slot: "shuttle",
    name: "高速比赛球",
    rarity: "稀有",
    price: 380,
    modifiers: { power: 5, reaction: 3, control: -2 },
    note: "节奏更快，攻防压力更大。"
  },
  {
    id: "feather-shuttle",
    slot: "shuttle",
    name: "精羽控制球",
    rarity: "史诗",
    price: 760,
    modifiers: { control: 9, agility: 4 },
    note: "网前和吊球反馈更细腻。"
  },
  {
    id: "heavy-shuttle",
    slot: "shuttle",
    name: "稳重防守球",
    rarity: "稀有",
    price: 420,
    modifiers: { defense: 6, reaction: 5, power: -1 },
    tagline: "飞行更稳，适合练防守和多拍。",
    note: "降低节奏爆点，增加接球稳定性。"
  },
  {
    id: "arc-shuttle",
    slot: "shuttle",
    name: "弧线精准球",
    rarity: "史诗",
    price: 820,
    modifiers: { control: 11, power: 3, agility: 3 },
    tagline: "高远、吊球和落点控制更清晰。",
    note: "强化球路弧线反馈。"
  },
  {
    id: "turbo-shuttle",
    slot: "shuttle",
    name: "涡轮竞速球",
    rarity: "传说",
    price: 1260,
    modifiers: { power: 8, speed: 6, reaction: 8, control: -3 },
    tagline: "节奏被点燃，攻防都更快。",
    note: "适合熟练玩家挑战高节奏。"
  },
  {
    id: "aurora-shuttle",
    slot: "shuttle",
    name: "极光限定球",
    rarity: "限定",
    price: 1380,
    modifiers: { control: 9, mentality: 8, agility: 5 },
    tagline: "限定拖尾外观，落点判断更有仪式感。",
    note: "控制与心态强化的活动收藏球。"
  },
  {
    id: "festival-racket",
    slot: "racket",
    name: "春节限定拍",
    rarity: "限定",
    price: 1480,
    modifiers: { power: 8, control: 8, mentality: 8 },
    note: "活动收藏装备，属性被排位压缩。"
  }
]);

export const DEFAULT_OWNED_GEAR = ["starter-racket", "starter-shoes", "starter-wrist", "starter-jersey", "starter-shuttle"];

export const TASKS: TaskItem[] = [
  { id: "first-match", label: "完成 1 场单打", target: 1, reward: 120, metric: "matches" },
  { id: "smash-5", label: "完成 5 次扣杀", target: 5, reward: 160, metric: "smashes" },
  { id: "long-rally", label: "打出 8 拍回合", target: 8, reward: 200, metric: "rallies" },
  { id: "first-win", label: "赢下 1 场比赛", target: 1, reward: 260, metric: "wins" },
  { id: "tutorial", label: "完成基础教学", target: 1, reward: 100, metric: "tutorial" },
  { id: "ranked-win", label: "赢下 1 场排位", target: 1, reward: 280, metric: "rankedWins" },
  { id: "career-clear", label: "推进 2 个生涯阶段", target: 2, reward: 320, metric: "career" },
  { id: "challenge-clear", label: "完成 1 个活动挑战", target: 1, reward: 240, metric: "challenges" },
  { id: "coach-read", label: "查看 3 次 AI 教练建议", target: 3, reward: 180, metric: "coach" }
];

export const RANK_TIERS: RankTier[] = [
  { id: "bronze", name: "青铜", minPoints: 0, reward: "金币 100" },
  { id: "silver", name: "白银", minPoints: 120, reward: "头像框：银羽" },
  { id: "gold", name: "黄金", minPoints: 260, reward: "球拍皮肤：晨光" },
  { id: "platinum", name: "铂金", minPoints: 460, reward: "称号：球馆主力" },
  { id: "diamond", name: "钻石", minPoints: 720, reward: "服装：城市赛" },
  { id: "master", name: "大师", minPoints: 1040, reward: "击球特效：金色拖尾" },
  { id: "grandmaster", name: "宗师", minPoints: 1420, reward: "限定球拍：宗师之弦" },
  { id: "king", name: "羽坛王者", minPoints: 1880, reward: "赛季典藏徽章" }
];

export const CAREER_STAGES: CareerStage[] = [
  { id: "club", name: "社区球馆赛", arena: "社区羽毛球馆", opponent: "热身陪练", requiredWins: 1, rewardCoins: 160, unlock: "校园体育馆" },
  { id: "school", name: "校园赛", arena: "校园体育馆", opponent: "校队主力", requiredWins: 2, rewardCoins: 220, unlock: "城市公开赛" },
  { id: "city", name: "城市公开赛", arena: "城市综合馆", opponent: "城市种子", requiredWins: 3, rewardCoins: 320, unlock: "全国巡回赛" },
  { id: "tour", name: "全国巡回赛", arena: "职业赛事馆", opponent: "巡回赛老将", requiredWins: 4, rewardCoins: 420, unlock: "国际冠军赛" },
  { id: "champion", name: "国际冠军赛", arena: "国际冠军赛馆", opponent: "冠军 AI", requiredWins: 5, rewardCoins: 680, unlock: "赛季大师挑战" }
];

export const ACTIVITY_CHALLENGES: ActivityChallenge[] = [
  {
    id: "smash60",
    name: "60 秒扣杀挑战",
    goal: "本场至少完成 6 次扣杀",
    target: 6,
    metric: "smashes",
    rewardCoins: 220,
    ruleId: "short11",
    modeHint: "高球必抢，体力留给完美扣杀。"
  },
  {
    id: "net-streak",
    name: "网前小球连击",
    goal: "本场打出 10 拍以上最长回合",
    target: 10,
    metric: "rallies",
    rewardCoins: 260,
    ruleId: "short11",
    modeHint: "用吊球和网前反复调动对手。"
  },
  {
    id: "survival",
    name: "接杀生存挑战",
    goal: "本场减少非受迫失误并赢下比赛",
    target: 0,
    metric: "netFaults",
    rewardCoins: 300,
    ruleId: "future15",
    modeHint: "优先挑球和高远球，别急着强攻。"
  },
  {
    id: "precision",
    name: "精准落点挑战",
    goal: "本场至少 4 次完美击球",
    target: 4,
    metric: "perfects",
    rewardCoins: 320,
    ruleId: "short11",
    modeHint: "靠近落点后再出手，稳定高于冒险。"
  }
];

export const SEASON_INFO = {
  id: "s1",
  name: "S1 城市球馆季",
  daysLeft: 38,
  rewardLine: "赛季结束按最高段位发放头像框、球拍皮肤和限定称号。"
};
