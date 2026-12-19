/// <reference types="node" />
// Open a page of the running web app in headless Chromium, signed in as a dev user, and
// report what loaded: status, title, visible text, console errors and warnings, page errors,
// failed requests, and a screenshot. For agents without a browser pane (cloud sessions); see the
// verify-ui skill. Needs the api and web dev servers, `manage.py seed_dev`, and Chromium
// (`vp exec playwright install chromium --only-shell`, or --with-deps on a bare Linux box).
// When Playwright's own browser isn't installed (cloud sessions, where its download host is
// blocked), it uses $BROWSE_CHROMIUM_PATH or a Chromium preinstalled under
// $PLAYWRIGHT_BROWSERS_PATH (default /opt/pw-browsers).
//
//   node scripts/browse.ts /database/characters
//   node scripts/browse.ts /chronicle --as player --out /tmp/chronicle.png --width 390
//   node scripts/browse.ts / --as anon
//   node scripts/browse.ts --check-browser   # launch Chromium, print its path, exit
//
// With --steps it also drives the page: click, type, press keys, drag, wheel, wait and assert,
// saving a screenshot after the load and after every step into --out-dir (00-load.png,
// 01-<step>.png, ...) and printing each step's new console errors and failed requests.
// Steps are a JSON array, from a file or from stdin (`--steps -`); see STEPS below.
//
//   node scripts/browse.ts / --out-dir /tmp/palette --steps - <<'JSON'
//   [{ "press": "Control+k" }, { "type": "Thel" }, { "expect": "role=dialog", "text": "Thel" }]
//   JSON
//
// To see motion: `frames` steps page time (JS timers, requestAnimationFrame, CSS and Web
// Animations) on a paused clock and screenshots each step; `record` captures real-time frames
// with a CDP screencast; `--video` records the whole run. Each frame set gets a contact sheet
// and a GIF. `--device`, `--cpu-throttle` and `--network` emulate a phone, a slow CPU and a
// slow network.
//
//   node scripts/browse.ts /system --device "iPhone 13" --cpu-throttle 4 --out-dir /tmp/orbit \
//     --steps - <<< '[{ "wait": 3000 }, { "frames": 12, "every": 250 }]'
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, devices, type Browser, type CDPSession, type Page } from 'playwright';

// STEPS. Each step is an object with exactly one action key. Selectors are Playwright selectors:
// prefer `role=button[name="Go to…"]`, `text=Overview`, `[placeholder*="SEARCH"]` over CSS paths.
// Points are [x, y] in viewport pixels, or relative to `on` (a selector) when it is given.
// Any step may add `"shot": "<name>"` to name its screenshot (or `false` to skip it: a WebGL
// screenshot costs seconds under SwiftShader), and `"timeout": <ms>`.
type Point = [number, number];
type Step = { shot?: string | false; timeout?: number; on?: string } & (
	| { click: string; button?: 'left' | 'right' | 'middle'; count?: number }
	| { fill: string; value: string } // replace the text of an input
	| { type: string } // type into whatever has focus, key by key
	| { press: string } // a key or chord: Enter, Escape, Control+k, Meta+k; into `on` if given
	| { hover: string }
	| { goto: string } // a path on the app
	| { reload: true } // reload the current URL, e.g. to check what was saved
	| { wait: string | number } // a selector to become visible, or milliseconds
	| { waitUrl: string } // part of the URL to reach
	| { expect: string; text?: string; count?: number } // assert visible; text matches ignoring case
	| { gone: string } // assert a selector is hidden or detached
	| { drag: [Point, Point]; button?: 'left' | 'right' | 'middle' } // mouse drag, e.g. orbit a 3D view
	| { wheel: number; at?: Point } // scroll by deltaY at a point (zoom a 3D view)
	| { eval: string } // a JS expression run in the page; prints its JSON result
	| { aria: string } // print the ARIA snapshot of a selector
	| { shot: string } // only a screenshot
	| { pause: true } // freeze page time: JS clock, timers, rAF, CSS and Web Animations
	| { tick: number } // advance paused time by ms, running the timers and frames due
	| { resume: true } // let page time run again
	| { frames: number; every: number } // pause, then `frames` times: advance `every` ms, screenshot
	| { record: number; fps?: number } // real-time CDP screencast for ms (fps caps saved frames)
);

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		as: { type: 'string', default: 'dm' },
		out: { type: 'string', default: resolve(tmpdir(), 'browse.png') },
		width: { type: 'string', default: '1280' },
		height: { type: 'string', default: '800' },
		'full-page': { type: 'boolean', default: false },
		'max-text': { type: 'string', default: '4000' },
		steps: { type: 'string' },
		'out-dir': { type: 'string' },
		timeout: { type: 'string', default: '5000' },
		device: { type: 'string' },
		'cpu-throttle': { type: 'string' },
		network: { type: 'string' },
		video: { type: 'boolean', default: false },
		'check-browser': { type: 'boolean', default: false }
	}
});

const baseUrl = process.env.WEB_URL ?? 'http://localhost:5173';
const url = new URL(positionals[0] ?? '/', baseUrl);
const repoRoot = resolve(import.meta.dirname, '../..');

function devLoginTokens(username: string): {
	access_token: string;
	refresh_token: string;
} {
	const output = execFileSync(
		resolve(repoRoot, 'api/.venv/bin/python'),
		[resolve(repoRoot, 'api/manage.py'), 'dev_login', username, '--json'],
		{ encoding: 'utf8' }
	);
	return JSON.parse(output.trim().split('\n').at(-1) ?? '');
}

// Preinstalled Chromium builds, newest first: headless shells, then full Chromium.
function preinstalledChromium(): string[] {
	const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
	if (!existsSync(root)) return [];
	const builds = (prefix: string, binary: string) =>
		readdirSync(root)
			.filter((name) => new RegExp(`^${prefix}-\\d+$`).test(name))
			.sort((a, b) => Number(b.split('-').at(-1)) - Number(a.split('-').at(-1)))
			.map((name) => resolve(root, name, binary))
			.filter((path) => existsSync(path));
	return [
		...builds('chromium_headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell'),
		...builds('chromium', 'chrome-linux64/chrome')
	];
}

// $BROWSE_CHROMIUM_PATH, else Playwright's own browser, else a preinstalled one.
async function launchChromium(): Promise<{
	browser: Browser;
	executable: string;
}> {
	const override = process.env.BROWSE_CHROMIUM_PATH;
	if (override)
		return {
			browser: await chromium.launch({ executablePath: override }),
			executable: override
		};
	try {
		return {
			browser: await chromium.launch(),
			executable: 'playwright default'
		};
	} catch (error) {
		if (!String(error).includes("Executable doesn't exist")) throw error;
		const executable = preinstalledChromium()[0];
		if (!executable) throw error;
		return {
			browser: await chromium.launch({ executablePath: executable }),
			executable
		};
	}
}

const { browser, executable } = await launchChromium();
if (values['check-browser']) {
	console.log(`chromium: ${executable} (${browser.version()})`);
	await browser.close();
	process.exit(0);
}
const device = values.device ? devices[values.device] : undefined;
if (values.device && !device) {
	const words = values.device.toLowerCase().split(/\s+/);
	const near = Object.keys(devices).filter((name) =>
		words.some((word) => name.toLowerCase().includes(word))
	);
	console.error(
		`unknown --device ${JSON.stringify(values.device)}; try: ${near.slice(0, 12).join(', ')}`
	);
	process.exit(2);
}
const { defaultBrowserType: _browserType, ...deviceOptions } = device ?? {};
const viewport = device?.viewport ?? {
	width: Number(values.width),
	height: Number(values.height)
};

const steps: Step[] = values.steps
	? JSON.parse(readFileSync(values.steps === '-' ? 0 : values.steps, 'utf8'))
	: [];
const outDir = resolve(values['out-dir'] ?? resolve(tmpdir(), `browse-${Date.now()}`));
if (steps.length || values.video) mkdirSync(outDir, { recursive: true });

const context = await browser.newContext({
	...deviceOptions,
	viewport
});

if (values.as !== 'anon') {
	const tokens = devLoginTokens(values.as);
	await context.addCookies(
		Object.entries(tokens).map(([name, value]) => ({
			name,
			value,
			url: url.origin,
			httpOnly: true,
			sameSite: 'Strict' as const
		}))
	);
}

const page = await context.newPage();
const cdp: CDPSession = await context.newCDPSession(page);
const emulation: string[] = [];
if (device) emulation.push(`device ${values.device} (${viewport.width}x${viewport.height})`);
if (values['cpu-throttle']) {
	const rate = Number(values['cpu-throttle']);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate });
	emulation.push(`CPU ${rate}x slower`);
}
// DevTools' presets; throughput in bytes per second.
const NETWORKS: Record<string, { latency: number; down: number; up: number }> = {
	'slow-3g': {
		latency: 2000,
		down: (500 * 1000 * 0.8) / 8,
		up: (500 * 1000 * 0.8) / 8
	},
	'fast-3g': {
		latency: 562.5,
		down: (1.6 * 1e6 * 0.9) / 8,
		up: (750 * 1000 * 0.9) / 8
	},
	'4g': {
		latency: 150,
		down: (9 * 1e6 * 0.9) / 8,
		up: (1.5 * 1e6 * 0.9) / 8
	}
};
if (values.network) {
	const name = values.network;
	const preset = NETWORKS[name];
	if (!preset && name !== 'offline') {
		console.error(`unknown --network ${name}; use ${Object.keys(NETWORKS).join(', ')} or offline`);
		process.exit(2);
	}
	await cdp.send('Network.enable');
	await cdp.send('Network.emulateNetworkConditions', {
		offline: name === 'offline',
		latency: preset?.latency ?? 0,
		downloadThroughput: preset?.down ?? -1,
		uploadThroughput: preset?.up ?? -1
	});
	emulation.push(`network ${name}`);
}
// Steps that page time need Playwright's fake clock, which must be in place before the load.
const usesClock = steps.some((step) => 'pause' in step || 'tick' in step || 'frames' in step);
if (usesClock) await page.clock.install();
let paused = false;

const consoleErrors: string[] = [];
const consoleWarnings: string[] = [];
const failedRequests: string[] = [];
page.on('console', (message) => {
	if (message.type() === 'error') consoleErrors.push(message.text());
	if (message.type() === 'warning') consoleWarnings.push(message.text());
});
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
page.on('requestfailed', (request) =>
	failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText}`)
);
page.on('response', (response) => {
	if (response.status() >= 400)
		failedRequests.push(`${response.status()} ${response.request().method()} ${response.url()}`);
});

const shotPath = (index: number, name: string) =>
	resolve(
		outDir,
		`${String(index).padStart(2, '0')}-${name.replace(/[^\w.-]+/g, '_').slice(0, 40)}.png`
	);

// The dev server sends hundreds of unbundled modules, which a slow network makes take minutes.
page.setDefaultNavigationTimeout(values.network ? 300_000 : 60_000);
const videoDir = resolve(outDir, 'video-frames');
if (values.video) mkdirSync(videoDir, { recursive: true });
const stopVideo = values.video ? await screencast(videoDir) : undefined;
const response = await page.goto(url.href, { waitUntil: 'networkidle' });
const out = resolve(steps.length ? shotPath(0, 'load') : values.out);
await page.screenshot({ path: out, fullPage: values['full-page'] });

// Wait for the step's network and two animation frames, so a 3D scene has drawn the change.
// On a paused clock no frame comes until a tick, so only the network is awaited.
async function settle(page: Page) {
	await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
	if (paused) return;
	await page.evaluate(
		() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
	);
}

function describe(step: Step): string {
	const { shot: _shot, timeout: _timeout, ...rest } = step;
	return Object.entries(rest)
		.map(([key, value]) => `${key} ${JSON.stringify(value)}`)
		.join(' ');
}

async function point(at: Point, on: string | undefined, timeout: number): Promise<Point> {
	if (!on) return at;
	const box = await page.locator(on).first().boundingBox({ timeout });
	if (!box) throw new Error(`${on} has no box`);
	return [box.x + at[0], box.y + at[1]];
}

// A wheel goes to `at` (relative to `on` if given), else the middle of `on`, else of the viewport.
async function wheelPoint(
	at: Point | undefined,
	on: string | undefined,
	timeout: number
): Promise<Point> {
	if (at) return point(at, on, timeout);
	if (!on) return [viewport.width / 2, viewport.height / 2];
	const box = await page.locator(on).first().boundingBox({ timeout });
	if (!box) throw new Error(`${on} has no box`);
	return [box.x + box.width / 2, box.y + box.height / 2];
}

// Pause or step the page's CSS and Web Animations, which Playwright's clock doesn't drive.
// Animations started since the last call are paused too.
async function stepAnimations(ms: number | 'pause' | 'play') {
	await page.evaluate((ms) => {
		for (const animation of document.getAnimations()) {
			if (ms === 'play') animation.play();
			else {
				animation.pause();
				if (typeof ms === 'number') animation.currentTime = Number(animation.currentTime ?? 0) + ms;
			}
		}
	}, ms);
}

async function pause() {
	if (paused) return;
	// Playwright pauses only at a set time, and page time runs on until then, so aim just ahead.
	for (let ahead = 50; ; ahead *= 2) {
		const at = (await page.evaluate(() => Date.now())) + ahead;
		try {
			await page.clock.pauseAt(at);
			break;
		} catch (error) {
			if (!String(error).includes('to the past') || ahead > 2000) throw error;
		}
	}
	await stepAnimations('pause');
	paused = true;
}

async function tick(ms: number) {
	if (!paused) await pause();
	await page.clock.runFor(ms);
	await stepAnimations(ms);
}

type Frame = { file: string; ms: number };

// A grid of the frames, labelled with their time, as one PNG, drawn by the browser itself.
async function contactSheet(frames: Frame[], dir: string): Promise<string> {
	const shown =
		frames.length <= 48
			? frames
			: Array.from({ length: 48 }, (_, i) => frames[Math.round((i * (frames.length - 1)) / 47)]);
	const columns = Math.min(
		shown.length,
		shown.length <= 4 ? shown.length : shown.length <= 9 ? 3 : 4
	);
	const sheetPage = await browser.newPage({
		viewport: { width: columns * 330 + 10, height: 200 }
	});
	const cells = shown
		.map((frame) => {
			const type = frame.file.endsWith('.jpg') ? 'jpeg' : 'png';
			const data = readFileSync(resolve(dir, frame.file)).toString('base64');
			return `<figure><img src="data:image/${type};base64,${data}"><figcaption>${frame.file} · ${frame.ms.toFixed(0)} ms</figcaption></figure>`;
		})
		.join('');
	await sheetPage.setContent(
		`<style>body{margin:0;padding:5px;background:#111;color:#ddd;font:12px monospace;display:grid;grid-template-columns:repeat(${columns},320px);gap:10px}figure{margin:0}img{width:320px;display:block;border:1px solid #333}</style>${cells}`
	);
	const path = resolve(dir, 'contact-sheet.png');
	await sheetPage.screenshot({ path, fullPage: true });
	await sheetPage.close();
	return path;
}

// Encode frames with ffmpeg, holding each for the time until the next one: a GIF to look at, or
// an MP4 for the whole run. Playwright's own video recorder needs a binary cloud sessions can't
// download, so the system ffmpeg does it.
function encode(frames: Frame[], dir: string, lastMs: number, file: string): string {
	const list = frames
		.map((frame, i) => {
			const next = frames[i + 1]?.ms ?? frame.ms + lastMs;
			return `file '${frame.file}'\nduration ${Math.max(0.02, (next - frame.ms) / 1000).toFixed(3)}`;
		})
		.join('\n');
	writeFileSync(resolve(dir, 'frames.txt'), `${list}\nfile '${frames.at(-1)!.file}'\n`);
	const filter = file.endsWith('.gif')
		? ['-vf', 'scale=640:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse']
		: ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264'];
	const path = resolve(dir, file);
	const result = spawnSync(
		'ffmpeg',
		['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'frames.txt', ...filter, path],
		{ cwd: dir, encoding: 'utf8' }
	);
	const kind = file.split('.').at(-1);
	if (result.error) return `no ${kind}: ffmpeg not found`;
	if (result.status !== 0)
		return `no ${kind}: ffmpeg failed: ${result.stderr.trim().split('\n').at(-1)}`;
	return `${kind}: ${path}`;
}

async function frameOutputs(frames: Frame[], dir: string, lastMs: number): Promise<string> {
	if (!frames.length) return `no frames captured in ${dir}`;
	return [
		`${frames.length} frames in ${dir} (${frames.map((f) => f.ms.toFixed(0)).join(', ')} ms)`,
		`contact sheet: ${await contactSheet(frames, dir)}`,
		encode(frames, dir, lastMs, 'animation.gif')
	].join('\n');
}

let currentStep = 0;
const frameDir = (name: string) => {
	const dir = shotPath(currentStep, name).replace(/\.png$/, '');
	mkdirSync(dir, { recursive: true });
	return dir;
};

async function captureFrames(count: number, every: number, name: string): Promise<string> {
	const dir = frameDir(name);
	await pause();
	const frames: Frame[] = [];
	for (let i = 0; i <= count; i++) {
		if (i > 0) await tick(every);
		const file = `frame-${String(i).padStart(3, '0')}.png`;
		await page.screenshot({
			path: resolve(dir, file),
			fullPage: values['full-page']
		});
		frames.push({ file, ms: i * every });
	}
	return frameOutputs(frames, dir, every);
}

// Real time: Chromium sends a frame whenever the page repaints, so a slow page gives fewer.
// Each screencast has its own CDP session, so a `record` step can run inside `--video`.
async function screencast(dir: string, fps?: number) {
	const session = await context.newCDPSession(page);
	const frames: Frame[] = [];
	const started = Date.now();
	let first: number | undefined;
	const pending: Promise<unknown>[] = [];
	session.on('Page.screencastFrame', (event) => {
		pending.push(
			session.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {})
		);
		const at = (event.metadata.timestamp ?? Date.now() / 1000) * 1000;
		first ??= at;
		const last = frames.at(-1);
		if (fps && last && at - first - last.ms < 1000 / fps) return;
		const file = `frame-${String(frames.length).padStart(4, '0')}.jpg`;
		writeFileSync(resolve(dir, file), Buffer.from(event.data, 'base64'));
		frames.push({ file, ms: at - first });
	});
	await session.send('Page.startScreencast', { format: 'jpeg', quality: 85 });
	return async () => {
		await session.send('Page.stopScreencast').catch(() => {});
		await Promise.all(pending);
		await session.detach().catch(() => {});
		const elapsed = Date.now() - started;
		const lastMs = Math.max(elapsed - (frames.at(-1)?.ms ?? 0), 1000 / (fps ?? 30));
		return { frames, lastMs };
	};
}

async function record(ms: number, fps: number | undefined, name: string): Promise<string> {
	const dir = frameDir(name);
	const stop = await screencast(dir, fps);
	await page.waitForTimeout(ms);
	const { frames, lastMs } = await stop();
	return frameOutputs(frames, dir, Math.min(lastMs, 1000));
}

async function run(step: Step, timeout: number): Promise<string | void> {
	if ('click' in step)
		return await page
			.locator(step.click)
			.first()
			.click({ timeout, button: step.button, clickCount: step.count });
	if ('fill' in step) return await page.locator(step.fill).first().fill(step.value, { timeout });
	if ('type' in step) return await page.keyboard.type(step.type, { delay: 20 });
	if ('press' in step)
		return await (step.on
			? page.locator(step.on).first().press(step.press, { timeout })
			: page.keyboard.press(step.press));
	if ('hover' in step) return await page.locator(step.hover).first().hover({ timeout });
	if ('goto' in step)
		return void (await page.goto(new URL(step.goto, baseUrl).href, {
			waitUntil: 'networkidle'
		}));
	if ('reload' in step) return void (await page.reload({ waitUntil: 'networkidle' }));
	if ('wait' in step)
		return await (typeof step.wait === 'number'
			? page.waitForTimeout(step.wait)
			: page.locator(step.wait).first().waitFor({ state: 'visible', timeout }));
	if ('waitUrl' in step) {
		const part = step.waitUrl;
		return await page.waitForURL((current) => current.href.includes(part), {
			timeout
		});
	}
	if ('expect' in step) {
		const locator = page.locator(step.expect);
		await locator.first().waitFor({ state: 'visible', timeout });
		if (step.count !== undefined) {
			const count = await locator.count();
			if (count !== step.count)
				throw new Error(`expected ${step.count} of ${step.expect}, found ${count}`);
		}
		if (step.text !== undefined) {
			const deadline = Date.now() + timeout;
			let text = '';
			while (Date.now() < deadline) {
				text = (await locator.allInnerTexts()).join('\n');
				if (text.toLowerCase().includes(step.text.toLowerCase())) return; // CSS may uppercase it
				await page.waitForTimeout(100);
			}
			throw new Error(
				`${step.expect} does not contain ${JSON.stringify(step.text)}; it reads:\n${text.slice(0, 500)}`
			);
		}
		return;
	}
	if ('gone' in step)
		return await page.locator(step.gone).first().waitFor({ state: 'hidden', timeout });
	if ('drag' in step) {
		const [from, to] = await Promise.all(step.drag.map((p) => point(p, step.on, timeout)));
		await page.mouse.move(...from);
		await page.mouse.down({ button: step.button });
		for (let i = 1; i <= 10; i++)
			await page.mouse.move(
				from[0] + ((to[0] - from[0]) * i) / 10,
				from[1] + ((to[1] - from[1]) * i) / 10
			);
		return await page.mouse.up({ button: step.button });
	}
	if ('wheel' in step) {
		await page.mouse.move(...(await wheelPoint(step.at, step.on, timeout)));
		return await page.mouse.wheel(0, step.wheel);
	}
	if ('eval' in step) return JSON.stringify(await page.evaluate(step.eval));
	if ('aria' in step) return await page.locator(step.aria).first().ariaSnapshot({ timeout });
	if ('pause' in step) return await pause();
	if ('tick' in step) return await tick(step.tick);
	if ('resume' in step) {
		paused = false;
		await stepAnimations('play');
		return await page.clock.resume();
	}
	if ('frames' in step)
		return await captureFrames(step.frames, step.every, step.shot || `frames-${step.every}ms`);
	if ('record' in step) return await record(step.record, step.fps, step.shot || 'record');
	if ('shot' in step) return;
	throw new Error(`unknown step: ${JSON.stringify(step)}`);
}

const stepLines: string[] = [];
let failed = false;
let lastUrl = page.url();
let seenErrors = consoleErrors.length;
let seenFailed = failedRequests.length;
for (const [index, step] of steps.entries()) {
	const number = index + 1;
	currentStep = number;
	const label = describe(step);
	let result: string | void = undefined;
	let error: unknown;
	const started = Date.now();
	try {
		result = await run(step, step.timeout ?? Number(values.timeout));
		await settle(page);
	} catch (caught) {
		error = caught;
	}
	const seconds = ((Date.now() - started) / 1000).toFixed(1);
	stepLines.push(`${error ? 'FAIL' : 'ok  '} ${number}. ${label} (${seconds}s)`);
	const makesFrames = 'frames' in step || 'record' in step;
	if (error || (step.shot !== false && !makesFrames)) {
		const shot = shotPath(number, error ? 'FAILED' : step.shot || label);
		await page.screenshot({ path: shot, fullPage: values['full-page'] });
		stepLines.push(`     screenshot: ${shot}`);
	}
	if (page.url() !== lastUrl) stepLines.push(`     url: ${(lastUrl = page.url())}`);
	if (typeof result === 'string')
		stepLines.push(...result.split('\n').map((line) => `     ${line}`));
	for (const line of consoleErrors.slice(seenErrors)) stepLines.push(`     console error: ${line}`);
	for (const line of failedRequests.slice(seenFailed))
		stepLines.push(`     failed request: ${line}`);
	seenErrors = consoleErrors.length;
	seenFailed = failedRequests.length;
	if (error) {
		stepLines.push(
			`     error: ${(error instanceof Error ? error.message : JSON.stringify(error))
				.split('\n')
				.slice(0, 6)
				.join('\n     ')}`
		);
		failed = true;
		break;
	}
}

const text = (await page.locator('body').innerText()).replace(/\n{3,}/g, '\n\n');
const maxText = Number(values['max-text']);

console.log(
	[
		`url: ${page.url()}`,
		`status: ${response?.status() ?? 'none'}`,
		`title: ${await page.title()}`,
		`signed in as: ${values.as}`,
		...(emulation.length ? [`emulating: ${emulation.join(', ')}`] : []),
		`screenshot: ${out}`,
		...(steps.length
			? [
					`steps (${stepLines.filter((l) => /^(ok|FAIL)/.test(l)).length} of ${steps.length} run${failed ? ', FAILED' : ''}):`,
					...stepLines
				]
			: []),
		`console errors (${consoleErrors.length}):`,
		...consoleErrors.map((line) => `  ${line}`),
		`console warnings (${consoleWarnings.length}):`,
		...consoleWarnings.map((line) => `  ${line}`),
		`failed requests (${failedRequests.length}):`,
		...failedRequests.map((line) => `  ${line}`),
		`text${text.length > maxText ? ` (first ${maxText} of ${text.length} chars)` : ''}:`,
		text.slice(0, maxText)
	].join('\n')
);

if (stopVideo) {
	const { frames, lastMs } = await stopVideo();
	console.log(
		frames.length
			? `video (${frames.length} frames): ${encode(frames, videoDir, lastMs, 'video.mp4')}`
			: 'video: no frames captured'
	);
}
await browser.close();
process.exit(failed ? 1 : 0);
