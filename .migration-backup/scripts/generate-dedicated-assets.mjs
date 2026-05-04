import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outGear = "public/gear/sku";
const outFighters = "public/fighters/portraits";
mkdirSync(outGear, { recursive: true });
mkdirSync(outFighters, { recursive: true });

const rarityMeta = {
  普通: { key: "common", glow: 0.22, detail: 1, rim: "#839188" },
  稀有: { key: "rare", glow: 0.36, detail: 2, rim: "#39c7a5" },
  史诗: { key: "epic", glow: 0.5, detail: 3, rim: "#b78cff" },
  传说: { key: "legendary", glow: 0.66, detail: 4, rim: "#f3ca64" },
  限定: { key: "limited", glow: 0.78, detail: 5, rim: "#f05f42" }
};

const gear = [
  ["starter-racket", "racket", "均衡训练拍", "普通", 0x6f8178],
  ["storm-racket", "racket", "裂风进攻拍", "稀有", 0xf05f42],
  ["control-racket", "racket", "星线控制拍", "稀有", 0x62d5f7],
  ["shield-racket", "racket", "磐石防守拍", "史诗", 0x5f8ff2],
  ["champion-racket", "racket", "冠军金线拍", "传说", 0xf3ca64],
  ["arcblade-racket", "racket", "弧刃截击拍", "稀有", 0x39c7a5],
  ["nebula-racket", "racket", "星云控场拍", "史诗", 0xb78cff],
  ["comet-racket", "racket", "彗星爆杀拍", "传说", 0xff824f],
  ["abyss-racket", "racket", "曜黑深渊拍", "限定", 0xd94cff],
  ["festival-racket", "racket", "春节限定拍", "限定", 0xf3ca64],
  ["starter-shoes", "shoes", "球馆轻步鞋", "普通", 0x6f8178],
  ["dash-shoes", "shoes", "疾影球鞋", "史诗", 0xf5b84b],
  ["anchor-shoes", "shoes", "稳踏球鞋", "稀有", 0x5f8ff2],
  ["glide-shoes", "shoes", "凌步滑切鞋", "稀有", 0x39c7a5],
  ["mirror-shoes", "shoes", "镜面反应鞋", "史诗", 0x62d5f7],
  ["titan-shoes", "shoes", "泰坦稳守鞋", "传说", 0x5f8ff2],
  ["nebula-shoes", "shoes", "星轨限定鞋", "限定", 0xb78cff],
  ["starter-wrist", "wrist", "稳定护腕", "普通", 0x6f8178],
  ["focus-wrist", "wrist", "专注护腕", "稀有", 0x39c7a5],
  ["power-wrist", "wrist", "爆发护腕", "史诗", 0xf05f42],
  ["ice-wrist", "wrist", "冰蓝控球护腕", "稀有", 0x62d5f7],
  ["pulse-wrist", "wrist", "脉冲反应护腕", "史诗", 0xb78cff],
  ["guardian-wrist", "wrist", "守护者金环", "传说", 0xf3ca64],
  ["starter-jersey", "jersey", "训练球衣", "普通", 0x6f8178],
  ["cool-jersey", "jersey", "速干战衣", "稀有", 0x39c7a5],
  ["final-jersey", "jersey", "决赛披挂", "传说", 0xf3ca64],
  ["city-jersey", "jersey", "城市赛速攻衣", "稀有", 0xf5b84b],
  ["aero-jersey", "jersey", "风翼机能战衣", "史诗", 0x62d5f7],
  ["aurora-jersey", "jersey", "极光冠军战衣", "传说", 0xb78cff],
  ["eclipse-jersey", "jersey", "日蚀限定战衣", "限定", 0xf05f42],
  ["starter-shuttle", "shuttle", "标准训练球", "普通", 0x6f8178],
  ["speed-shuttle", "shuttle", "高速比赛球", "稀有", 0xf5b84b],
  ["feather-shuttle", "shuttle", "精羽控制球", "史诗", 0x62d5f7],
  ["heavy-shuttle", "shuttle", "稳重防守球", "稀有", 0x5f8ff2],
  ["arc-shuttle", "shuttle", "弧线精准球", "史诗", 0x39c7a5],
  ["turbo-shuttle", "shuttle", "涡轮竞速球", "传说", 0xf05f42],
  ["aurora-shuttle", "shuttle", "极光限定球", "限定", 0xb78cff]
];

const fighters = [
  ["allround", "全能新星", "男", 0x39c7a5, 0xf0c8a4, 0x2a1c16, "short", 1, 1],
  ["storm", "暴风杀手", "男", 0xf05f42, 0xd9a071, 0x18100d, "undercut", 1.08, 1.12],
  ["fox", "闪电狐", "女", 0xf5b84b, 0xf2c6a1, 0x4a2512, "pony", 0.96, 0.88],
  ["wall", "铁壁守卫", "男", 0x5f8ff2, 0xc78f68, 0x12100f, "short", 1.12, 1.18],
  ["tactician", "战术大师", "女", 0xb78cff, 0xf1bc92, 0x2a1510, "bob", 1, 0.92],
  ["support", "双打指挥", "女", 0x62d5f7, 0xe8b68f, 0x24140f, "braids", 0.98, 0.94],
  ["blade", "赤刃突击手", "女", 0xff6b7a, 0xe7a77f, 0x2b0d12, "bun", 0.95, 0.9],
  ["anchor", "深蓝稳控者", "男", 0x3f7cff, 0xb98262, 0x12151a, "undercut", 1.06, 1.08],
  ["spark", "荧光节奏师", "女", 0x9df05a, 0xf3c2a0, 0x5a331c, "pony", 1.01, 0.96],
  ["zen", "白羽禅心", "男", 0xeef4ec, 0xe2ad87, 0x1c1c1c, "short", 1.02, 0.98]
];

function hash(input) {
  let h = 2166136261;
  for (const char of input) {
    h ^= char.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hex(color) {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function shade(color, amount) {
  const r = clamp(((color >> 16) & 255) + amount, 0, 255);
  const g = clamp(((color >> 8) & 255) + amount, 0, 255);
  const b = clamp((color & 255) + amount, 0, 255);
  return hex((r << 16) | (g << 8) | b);
}

function bg(id, accent, rarity) {
  const meta = rarityMeta[rarity];
  const h = hash(id);
  const x = 28 + (h % 40);
  const y = 24 + ((h >> 4) % 34);
  const stars = Array.from({ length: meta.detail + 2 }, (_, i) => {
    const sx = 72 + ((h >> (i + 1)) % 480);
    const sy = 70 + ((h >> (i + 5)) % 430);
    const r = 2 + ((h >> (i + 9)) % 4);
    return `<circle cx="${sx}" cy="${sy}" r="${r}" fill="${shade(accent, 70)}" opacity="${0.12 + meta.glow * 0.22}" />`;
  }).join("");
  return `
    <defs>
      <radialGradient id="core" cx="${x}%" cy="${y}%">
        <stop offset="0%" stop-color="${shade(accent, 32)}" stop-opacity="${0.55 + meta.glow * 0.28}" />
        <stop offset="50%" stop-color="${hex(accent)}" stop-opacity="${0.18 + meta.glow * 0.18}" />
        <stop offset="100%" stop-color="#060908" stop-opacity="1" />
      </radialGradient>
      <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#000" flood-opacity="0.46" />
      </filter>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="0" stdDeviation="${8 + meta.detail * 2}" flood-color="${hex(accent)}" flood-opacity="${meta.glow}" />
      </filter>
      <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92" />
        <stop offset="45%" stop-color="${shade(accent, 44)}" stop-opacity="0.82" />
        <stop offset="100%" stop-color="#101614" stop-opacity="0.9" />
      </linearGradient>
    </defs>
    <rect width="640" height="640" rx="42" fill="url(#core)" />
    <path d="M48 546 C160 484 242 592 356 516 S510 452 594 506" fill="none" stroke="${hex(accent)}" stroke-width="${2 + meta.detail}" opacity="${0.2 + meta.glow * 0.2}" />
    ${stars}
    <rect x="18" y="18" width="604" height="604" rx="34" fill="none" stroke="${meta.rim}" stroke-width="${4 + meta.detail}" opacity="${0.64 + meta.glow * 0.26}" />
  `;
}

function racketSvg(item) {
  const [id, , , rarity, accent] = item;
  const h = hash(id);
  const meta = rarityMeta[rarity];
  const headW = 210 + (h % 38) + meta.detail * 8;
  const headH = 268 + ((h >> 4) % 32) + meta.detail * 7;
  const cx = 286 + ((h >> 8) % 28);
  const cy = 220 + ((h >> 12) % 18);
  const stringStep = 24 - meta.detail;
  const strings = Array.from({ length: 12 }, (_, i) => {
    const x = cx - headW / 2 + 28 + i * stringStep;
    return `<line x1="${x}" y1="${cy - headH / 2 + 22}" x2="${x + 36}" y2="${cy + headH / 2 - 22}" />`;
  }).join("") + Array.from({ length: 9 }, (_, i) => {
    const y = cy - headH / 2 + 36 + i * (stringStep + 2);
    return `<line x1="${cx - headW / 2 + 18}" y1="${y}" x2="${cx + headW / 2 - 18}" y2="${y - 18}" />`;
  }).join("");
  const blade = meta.detail >= 3 ? `<path d="M${cx - 118} ${cy + 12} C${cx - 158} ${cy + 52} ${cx - 128} ${cy + 104} ${cx - 82} ${cy + 70}" fill="none" stroke="${shade(accent, 52)}" stroke-width="${8 + meta.detail}" opacity=".88" />` : "";
  return svgWrap(id, accent, rarity, `
    <g filter="url(#soft)" transform="rotate(-22 320 320)">
      <ellipse cx="${cx}" cy="${cy}" rx="${headW / 2}" ry="${headH / 2}" fill="rgba(255,255,255,.035)" stroke="url(#metal)" stroke-width="${18 + meta.detail * 2}" />
      <ellipse cx="${cx}" cy="${cy}" rx="${headW / 2 - 22}" ry="${headH / 2 - 24}" fill="none" stroke="${hex(accent)}" stroke-width="${3 + meta.detail}" opacity=".78" filter="url(#glow)" />
      <g stroke="${shade(accent, 74)}" stroke-width="3" opacity=".84">${strings}</g>
      ${blade}
      <path d="M${cx + 8} ${cy + headH / 2 - 8} C${cx + 26} ${cy + headH / 2 + 48} ${cx + 54} ${cy + headH / 2 + 94} ${cx + 84} ${cy + headH / 2 + 152}" stroke="url(#metal)" stroke-width="${22 + meta.detail * 2}" stroke-linecap="round" />
      <path d="M${cx + 86} ${cy + headH / 2 + 150} L${cx + 148} ${cy + headH / 2 + 288}" stroke="#151a18" stroke-width="${34 + meta.detail}" stroke-linecap="round" />
      ${Array.from({ length: 6 + meta.detail }, (_, i) => `<line x1="${cx + 94 + i * 9}" y1="${cy + headH / 2 + 166 + i * 17}" x2="${cx + 121 + i * 9}" y2="${cy + headH / 2 + 154 + i * 17}" stroke="${shade(accent, 30)}" stroke-width="4" opacity=".9" />`).join("")}
    </g>
  `);
}

function shoesSvg(item) {
  const [id, , , rarity, accent] = item;
  const h = hash(id);
  const meta = rarityMeta[rarity];
  const spoiler = meta.detail >= 3 ? `<path d="M196 372 C160 336 154 294 202 276" fill="none" stroke="${hex(accent)}" stroke-width="${10 + meta.detail}" opacity=".72" filter="url(#glow)" />` : "";
  const shoe = (x, flip = 1) => `
    <g transform="translate(${x} 0) scale(${flip} 1)" filter="url(#soft)">
      <path d="M-128 360 C-112 300 -44 254 52 264 C126 272 168 314 188 368 C126 408 -22 410 -128 360Z" fill="#eef4ec" stroke="url(#metal)" stroke-width="${7 + meta.detail}" />
      <path d="M-118 360 C-56 386 104 384 188 368 L200 398 C78 440 -74 428 -154 386Z" fill="#121817" stroke="${hex(accent)}" stroke-width="${4 + meta.detail}" />
      <path d="M-52 286 C-10 326 58 330 130 300" fill="none" stroke="${shade(accent, 24)}" stroke-width="${10 + meta.detail}" opacity=".82" />
      <path d="M-78 330 C-22 342 50 344 112 326" fill="none" stroke="#18211f" stroke-width="7" opacity=".58" />
      ${Array.from({ length: 4 + meta.detail }, (_, i) => `<line x1="${-26 + i * 24}" y1="${304 + i * 2}" x2="${8 + i * 20}" y2="${338 - i * 2}" stroke="${hex(accent)}" stroke-width="4" opacity=".8" />`).join("")}
    </g>`;
  return svgWrap(id, accent, rarity, `
    ${spoiler}
    ${shoe(230)}
    ${shoe(420, -1)}
    <g opacity=".75">${Array.from({ length: 6 + meta.detail }, (_, i) => `<rect x="${160 + i * 52}" y="${458 + (i % 2) * 8}" width="28" height="9" rx="5" fill="${hex(accent)}" />`).join("")}</g>
  `);
}

function wristSvg(item) {
  const [id, , , rarity, accent] = item;
  const h = hash(id);
  const meta = rarityMeta[rarity];
  const module = ["circle", "hex", "bar", "core"][h % 4];
  const moduleSvg = module === "circle"
    ? `<circle cx="320" cy="320" r="${46 + meta.detail * 3}" fill="${hex(accent)}" filter="url(#glow)" />`
    : module === "hex"
      ? `<path d="M320 248 L388 286 L388 354 L320 392 L252 354 L252 286Z" fill="${hex(accent)}" filter="url(#glow)" />`
      : module === "bar"
        ? `<rect x="242" y="286" width="156" height="68" rx="28" fill="${hex(accent)}" filter="url(#glow)" />`
        : `<path d="M256 320 C272 260 368 260 384 320 C368 380 272 380 256 320Z" fill="${hex(accent)}" filter="url(#glow)" />`;
  return svgWrap(id, accent, rarity, `
    <g filter="url(#soft)">
      <ellipse cx="320" cy="320" rx="184" ry="118" fill="#161d1b" stroke="url(#metal)" stroke-width="${20 + meta.detail}" />
      <ellipse cx="320" cy="320" rx="114" ry="62" fill="#070a09" stroke="${shade(accent, 30)}" stroke-width="${7 + meta.detail}" />
      ${Array.from({ length: 8 + meta.detail }, (_, i) => `<path d="M${156 + i * 34} 226 C${180 + i * 22} 294 ${172 + i * 30} 366 ${142 + i * 38} 420" fill="none" stroke="${shade(accent, i % 2 ? 10 : 46)}" stroke-width="${3 + (i % 3)}" opacity=".66" />`).join("")}
      ${moduleSvg}
      <circle cx="320" cy="320" r="16" fill="#f4f7ef" opacity=".78" />
    </g>
  `);
}

function jerseySvg(item) {
  const [id, , , rarity, accent] = item;
  const h = hash(id);
  const meta = rarityMeta[rarity];
  const sleeveless = h % 2 === 0;
  const collar = h % 3 === 0 ? "M292 152 L320 198 L348 152" : "M286 156 C302 188 338 188 354 156";
  const sleeves = sleeveless ? "" : `<path d="M210 182 L142 256 L174 304 L230 250Z" fill="${shade(accent, -24)}" /><path d="M430 182 L498 256 L466 304 L410 250Z" fill="${shade(accent, -24)}" />`;
  return svgWrap(id, accent, rarity, `
    <g filter="url(#soft)">
      ${sleeves}
      <path d="M246 154 L294 132 L320 186 L346 132 L394 154 C432 236 438 390 414 514 C350 540 290 540 226 514 C202 390 208 236 246 154Z" fill="#f4f7ef" stroke="url(#metal)" stroke-width="${7 + meta.detail}" />
      <path d="${collar}" fill="none" stroke="#111715" stroke-width="${12 + meta.detail}" stroke-linecap="round" />
      <path d="M236 178 C282 238 334 300 424 340 L414 418 C340 386 270 300 218 226Z" fill="${hex(accent)}" opacity=".82" />
      <path d="M224 472 C292 500 348 500 416 472" fill="none" stroke="${hex(accent)}" stroke-width="${8 + meta.detail}" opacity=".76" />
      ${Array.from({ length: 2 + meta.detail }, (_, i) => `<path d="M${248 + i * 26} 190 C${286 + i * 18} 278 ${300 + i * 15} 392 ${280 + i * 34} 510" fill="none" stroke="${shade(accent, i * 12)}" stroke-width="${3 + i}" opacity=".56" />`).join("")}
      ${meta.detail >= 4 ? `<circle cx="320" cy="260" r="28" fill="${shade(accent, 50)}" filter="url(#glow)" opacity=".75" />` : ""}
    </g>
  `);
}

function shuttleSvg(item) {
  const [id, , , rarity, accent] = item;
  const h = hash(id);
  const meta = rarityMeta[rarity];
  const featherCount = 10 + (h % 4) + meta.detail;
  const feathers = Array.from({ length: featherCount }, (_, i) => {
    const angle = -50 + (100 / (featherCount - 1)) * i;
    const opacity = 0.72 + (i % 3) * 0.07;
    return `<g transform="rotate(${angle} 320 348)"><path d="M300 142 C320 110 350 112 364 146 L340 378 L302 378Z" fill="#edf5ee" opacity="${opacity}" stroke="${shade(accent, 38)}" stroke-width="${2 + (i % 2)}" /></g>`;
  }).join("");
  return svgWrap(id, accent, rarity, `
    <g filter="url(#soft)" transform="rotate(-16 320 320)">
      ${feathers}
      <ellipse cx="320" cy="394" rx="84" ry="42" fill="#e8d4ad" stroke="url(#metal)" stroke-width="${8 + meta.detail}" />
      <ellipse cx="320" cy="416" rx="64" ry="28" fill="${shade(accent, 22)}" opacity=".78" filter="url(#glow)" />
      <path d="M220 500 C270 444 376 444 426 500" fill="none" stroke="${hex(accent)}" stroke-width="${8 + meta.detail}" opacity=".72" />
      ${meta.detail >= 3 ? `<path d="M420 160 C500 214 518 306 464 388" fill="none" stroke="${hex(accent)}" stroke-width="${5 + meta.detail}" opacity=".42" filter="url(#glow)" />` : ""}
    </g>
  `);
}

function svgWrap(id, accent, rarity, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640" role="img" aria-label="${id}">
    ${bg(id, accent, rarity)}
    ${body}
  </svg>`;
}

const renderGear = { racket: racketSvg, shoes: shoesSvg, wrist: wristSvg, jersey: jerseySvg, shuttle: shuttleSvg };

for (const item of gear) {
  const [id, slot] = item;
  writeFileSync(join(outGear, `${id}.svg`), renderGear[slot](item));
}

function fighterPortraitSvg(fighter) {
  const [id, name, gender, color, skin, hair, hairStyle, height, build] = fighter;
  const isFemale = gender === "女";
  const shoulder = 128 * build;
  const torsoW = isFemale ? 124 * build : 142 * build;
  const torsoH = 178 * height;
  const hairBack = hairStyle === "pony"
    ? `<path d="M338 146 C388 192 396 276 352 334 C326 292 326 224 338 146Z" fill="${hex(hair)}" opacity=".95" />`
    : hairStyle === "bun"
      ? `<circle cx="318" cy="122" r="38" fill="${hex(hair)}" />`
      : hairStyle === "braids"
        ? `<path d="M250 176 C212 240 218 304 250 364" fill="none" stroke="${hex(hair)}" stroke-width="22" stroke-linecap="round" /><path d="M390 176 C428 240 422 304 390 364" fill="none" stroke="${hex(hair)}" stroke-width="22" stroke-linecap="round" />`
        : "";
  const hairFront = hairStyle === "bob"
    ? `<path d="M230 168 C246 84 390 84 410 168 C406 234 380 274 320 276 C260 274 234 234 230 168Z" fill="${hex(hair)}" />`
    : hairStyle === "undercut"
      ? `<path d="M238 164 C258 90 390 96 404 164 C350 132 292 132 238 164Z" fill="${hex(hair)}" /><path d="M380 154 C414 178 420 226 398 260" fill="${shade(hair, 16)}" />`
      : `<path d="M236 166 C254 96 384 94 406 166 C356 142 292 142 236 166Z" fill="${hex(hair)}" />`;
  const armPose = id === "storm" || id === "blade" ? -18 : id === "wall" || id === "anchor" ? 12 : -6;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="640" viewBox="0 0 512 640" role="img" aria-label="${name}">
    <defs>
      <radialGradient id="bg" cx="52%" cy="30%">
        <stop offset="0%" stop-color="${shade(color, 70)}" stop-opacity=".72" />
        <stop offset="52%" stop-color="${hex(color)}" stop-opacity=".24" />
        <stop offset="100%" stop-color="#08110e" />
      </radialGradient>
      <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="20" stdDeviation="18" flood-color="#000" flood-opacity=".48" />
      </filter>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="0" stdDeviation="10" flood-color="${hex(color)}" flood-opacity=".56" />
      </filter>
    </defs>
    <rect width="512" height="640" rx="42" fill="url(#bg)" />
    <path d="M64 552 C154 482 342 482 448 552" fill="none" stroke="${hex(color)}" stroke-width="10" opacity=".26" />
    <g filter="url(#shadow)">
      ${hairBack}
      <path d="M${256 - shoulder} 340 C${206 - shoulder / 5} 382 ${196 - shoulder / 4} 498 ${214 - torsoW / 2} 590 C250 612 330 612 370 590 C388 498 ${378 + shoulder / 4} 382 ${256 + shoulder} 340 Z" fill="${hex(color)}" />
      <path d="M${256 - torsoW / 2} 382 C292 430 334 490 382 546 L368 594 C318 614 260 614 214 592 C218 506 228 438 ${256 - torsoW / 2} 382Z" fill="${shade(color, 40)}" opacity=".86" />
      <path d="M180 370 C136 424 124 492 160 548" fill="none" stroke="${hex(skin)}" stroke-width="30" stroke-linecap="round" transform="rotate(${armPose} 180 370)" />
      <path d="M334 358 C406 394 424 470 386 548" fill="none" stroke="${hex(skin)}" stroke-width="30" stroke-linecap="round" transform="rotate(${-armPose} 334 358)" />
      <path d="M376 310 L448 152" stroke="#171d1b" stroke-width="14" stroke-linecap="round" />
      <ellipse cx="462" cy="124" rx="42" ry="64" fill="none" stroke="${hex(color)}" stroke-width="12" filter="url(#glow)" transform="rotate(22 462 124)" />
      <path d="M224 264 C238 322 274 342 320 342 C366 342 402 322 416 264 L398 392 C356 430 284 430 242 392Z" fill="${hex(skin)}" />
      <ellipse cx="320" cy="196" rx="${isFemale ? 72 : 78}" ry="${isFemale ? 88 : 92}" fill="${hex(skin)}" />
      ${hairFront}
      <path d="M276 200 L302 194" stroke="#16100e" stroke-width="6" stroke-linecap="round" />
      <path d="M338 194 L366 200" stroke="#16100e" stroke-width="6" stroke-linecap="round" />
      <circle cx="292" cy="218" r="5" fill="#17110f" />
      <circle cx="350" cy="218" r="5" fill="#17110f" />
      <path d="M306 260 C320 268 340 266 354 256" fill="none" stroke="#7f3b31" stroke-width="5" stroke-linecap="round" />
      <path d="M254 180 C286 148 354 148 388 180" fill="none" stroke="${hex(color)}" stroke-width="11" stroke-linecap="round" opacity=".9" />
      <rect x="208" y="336" width="224" height="46" rx="23" fill="#07100d" opacity=".5" />
      <text x="320" y="368" text-anchor="middle" font-size="28" font-weight="800" fill="#f4f7ef" font-family="Microsoft YaHei, Arial">${name}</text>
    </g>
  </svg>`;
}

for (const fighter of fighters) {
  writeFileSync(join(outFighters, `${fighter[0]}.svg`), fighterPortraitSvg(fighter));
}

console.log(`Generated ${gear.length} SKU images and ${fighters.length} fighter portraits.`);
