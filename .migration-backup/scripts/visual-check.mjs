import { chromium } from "playwright";
import { spawn, spawnSync } from "node:child_process";
import { inflateSync } from "node:zlib";

const port = Number(process.env.VISUAL_CHECK_PORT ?? 5180);
const serverCommand = process.platform === "win32" ? "cmd.exe" : "npm";
const serverArgs =
  process.platform === "win32"
    ? ["/d", "/s", "/c", `npm.cmd run preview -- --host 127.0.0.1 --port ${port}`]
    : ["run", "preview", "--", "--host", "127.0.0.1", "--port", String(port)];

const server = spawn(serverCommand, serverArgs, {
  stdio: "pipe",
  shell: false,
  env: { ...process.env, npm_config_cache: `${process.cwd()}\\.npm-cache`, npm_config_prefix: `${process.cwd()}\\.npm-global` }
});

async function stopServer() {
  if (!server.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
  } else {
    server.kill("SIGTERM");
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}

let output = "";
server.stdout.on("data", (chunk) => {
  output += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  output += chunk.toString();
});

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 15000) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}`);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error(`Preview server did not start.\n${output}`);
}

function brightness(buffer, width, height) {
  let lit = 0;
  let samples = 0;
  for (let y = Math.floor(height * 0.18); y < Math.floor(height * 0.82); y += 12) {
    for (let x = Math.floor(width * 0.12); x < Math.floor(width * 0.88); x += 12) {
      const i = (y * width + x) * 4;
      const v = buffer[i] + buffer[i + 1] + buffer[i + 2];
      if (v > 48) lit += 1;
      samples += 1;
    }
  }
  return lit / samples;
}

function signalRatio(buffer, width, height, region, predicate, step = 8) {
  let hits = 0;
  let samples = 0;
  const x0 = Math.floor(width * region.x0);
  const x1 = Math.floor(width * region.x1);
  const y0 = Math.floor(height * region.y0);
  const y1 = Math.floor(height * region.y1);
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * width + x) * 4;
      if (predicate(buffer[i], buffer[i + 1], buffer[i + 2], buffer[i + 3])) hits += 1;
      samples += 1;
    }
  }
  return samples === 0 ? 0 : hits / samples;
}

function visualSignals(buffer, width, height) {
  const playArea = { x0: 0.12, x1: 0.88, y0: 0.22, y1: 0.9 };
  const topArena = { x0: 0.08, x1: 0.92, y0: 0.02, y1: 0.34 };
  return {
    courtGreen: signalRatio(buffer, width, height, playArea, (r, g, b) => g > 64 && g > r * 1.18 && g > b * 0.82),
    courtLines: signalRatio(buffer, width, height, playArea, (r, g, b) => r + g + b > 610),
    arenaGlow: signalRatio(buffer, width, height, topArena, (r, g, b) => r + g + b > 390 || (g > 100 && b > 92), 10),
    darkCrowd: signalRatio(buffer, width, height, topArena, (r, g, b) => r + g + b > 36 && r + g + b < 320, 10)
  };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buffer) {
  const signature = "89504e470d0a1a0a";
  if (buffer.subarray(0, 8).toString("hex") !== signature) throw new Error("Invalid PNG screenshot");
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || ![2, 6].includes(colorType)) throw new Error(`Unsupported PNG format ${bitDepth}/${colorType}`);
    }
    if (type === "IDAT") idat.push(data);
    if (type === "IEND") break;
    offset += length + 12;
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = inflateSync(Buffer.concat(idat));
  const pixels = new Uint8Array(width * height * 4);
  let src = 0;
  let previous = new Uint8Array(stride);

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[src];
    src += 1;
    const row = new Uint8Array(stride);
    for (let x = 0; x < stride; x += 1) {
      const raw = inflated[src + x];
      const left = x >= bpp ? row[x - bpp] : 0;
      const up = previous[x] ?? 0;
      const upperLeft = x >= bpp ? previous[x - bpp] : 0;
      if (filter === 0) row[x] = raw;
      else if (filter === 1) row[x] = (raw + left) & 255;
      else if (filter === 2) row[x] = (raw + up) & 255;
      else if (filter === 3) row[x] = (raw + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) row[x] = (raw + paeth(left, up, upperLeft)) & 255;
      else throw new Error(`Unsupported PNG filter ${filter}`);
    }
    src += stride;
    for (let x = 0; x < width; x += 1) {
      const from = x * bpp;
      const to = (y * width + x) * 4;
      pixels[to] = row[from];
      pixels[to + 1] = row[from + 1];
      pixels[to + 2] = row[from + 2];
      pixels[to + 3] = colorType === 6 ? row[from + 3] : 255;
    }
    previous = row;
  }
  return { pixels, width, height };
}

try {
  await waitForServer();
  const executablePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
  const browser = await chromium.launch({ executablePath, headless: true });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1280, height: 720 }
  ]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: "networkidle" });
    const authScreen = page.locator("#auth-screen:not(.hidden)");
    if ((await authScreen.count()) > 0) {
      const offlineEntry = page.locator("#auth-offline:not(.hidden)");
      if ((await offlineEntry.count()) > 0) {
        await offlineEntry.click();
      } else {
        await page.evaluate(() => {
          document.getElementById("app")?.classList.remove("auth-active");
          document.getElementById("auth-screen")?.classList.add("hidden");
        });
      }
    }
    await page.locator("#menu-toggle").click();
    await page.locator("#start-match").click();
    await page.waitForTimeout(900);
    const canvas = page.locator("#game-canvas");
    const png = await canvas.screenshot({ path: `dist/visual-${viewport.width}x${viewport.height}.png` });
    const sample = decodePng(png);
    const ratio = brightness(sample.pixels, sample.width, sample.height);
    if (ratio < 0.18) {
      throw new Error(`Canvas appears blank at ${viewport.width}x${viewport.height}: ${ratio}`);
    }
    const signals = visualSignals(sample.pixels, sample.width, sample.height);
    if (signals.courtGreen < 0.1) {
      throw new Error(`Court surface is not visible enough at ${viewport.width}x${viewport.height}: ${JSON.stringify(signals)}`);
    }
    if (signals.courtLines < 0.006) {
      throw new Error(`Court lines / bright brand marks are too weak at ${viewport.width}x${viewport.height}: ${JSON.stringify(signals)}`);
    }
    if (signals.arenaGlow < 0.012 || signals.darkCrowd < 0.04) {
      throw new Error(`Arena ads/crowd are not visible enough at ${viewport.width}x${viewport.height}: ${JSON.stringify(signals)}`);
    }
    const fps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          const started = performance.now();
          const tick = () => {
            frames += 1;
            const elapsed = performance.now() - started;
            if (elapsed >= 1200) resolve((frames * 1000) / elapsed);
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        })
    );
    if (fps < 28) throw new Error(`Preview frame rate too low at ${viewport.width}x${viewport.height}: ${fps}`);

    if (viewport.width === 390) {
      for (const panel of ["shop", "gear", "roster", "account"]) {
        if ((await page.locator("#drawer.open").count()) > 0) await page.locator("#drawer-close").click();
        if ((await page.locator("#app.menu-open").count()) === 0) await page.locator("#menu-toggle").click();
        await page.locator(`[data-panel="${panel}"]`).click();
        await page.waitForTimeout(220);
        const issues = await page.evaluate(() => {
          const body = document.querySelector("#drawer-body");
          if (!body) return [{ text: "drawer missing", overflow: true, outside: true }];
          const bodyRect = body.getBoundingClientRect();
          const textSelector = "button,h3,p,em,b,strong,.gear-tagline,.small-copy";
          const textIssues = [...body.querySelectorAll(textSelector)].flatMap((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            if (rect.width < 1 || rect.height < 1 || style.visibility === "hidden" || style.display === "none") return [];
            const overflow = element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2;
            const outside = rect.left < bodyRect.left - 2 || rect.right > bodyRect.right + 2;
            if (!overflow && !outside) return [];
            return [{ text: (element.textContent || "").trim().slice(0, 36), overflow, outside }];
          });
          const brokenImages = [...body.querySelectorAll("img")].flatMap((image) => {
            const rect = image.getBoundingClientRect();
            if (image.complete && image.naturalWidth > 0 && rect.width > 0 && rect.height > 0) return [];
            return [{ text: image.getAttribute("alt") || image.getAttribute("src") || "image", overflow: true, outside: false }];
          });
          return [...textIssues, ...brokenImages];
        });
        if (issues.length > 0) throw new Error(`Mobile panel ${panel} has overflow: ${JSON.stringify(issues.slice(0, 5))}`);
      }
    }
    await page.close();
  }

  await browser.close();
} finally {
  await stopServer();
}
