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
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';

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
		'check-browser': { type: 'boolean', default: false }
	}
});

const baseUrl = process.env.WEB_URL ?? 'http://localhost:5173';
const url = new URL(positionals[0] ?? '/', baseUrl);
const repoRoot = resolve(import.meta.dirname, '../..');

function devLoginTokens(username: string): { access_token: string; refresh_token: string } {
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
async function launchChromium(): Promise<{ browser: Browser; executable: string }> {
	const override = process.env.BROWSE_CHROMIUM_PATH;
	if (override)
		return { browser: await chromium.launch({ executablePath: override }), executable: override };
	try {
		return { browser: await chromium.launch(), executable: 'playwright default' };
	} catch (error) {
		if (!String(error).includes("Executable doesn't exist")) throw error;
		const executable = preinstalledChromium()[0];
		if (!executable) throw error;
		return { browser: await chromium.launch({ executablePath: executable }), executable };
	}
}

const { browser, executable } = await launchChromium();
if (values['check-browser']) {
	console.log(`chromium: ${executable} (${browser.version()})`);
	await browser.close();
	process.exit(0);
}
const context = await browser.newContext({
	viewport: { width: Number(values.width), height: Number(values.height) }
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

const steps: Step[] = values.steps
	? JSON.parse(readFileSync(values.steps === '-' ? 0 : values.steps, 'utf8'))
	: [];
const outDir = resolve(values['out-dir'] ?? resolve(tmpdir(), `browse-${Date.now()}`));
if (steps.length) mkdirSync(outDir, { recursive: true });
const shotPath = (index: number, name: string) =>
	resolve(
		outDir,
		`${String(index).padStart(2, '0')}-${name.replace(/[^\w.-]+/g, '_').slice(0, 40)}.png`
	);

const response = await page.goto(url.href, { waitUntil: 'networkidle' });
const out = resolve(steps.length ? shotPath(0, 'load') : values.out);
await page.screenshot({ path: out, fullPage: values['full-page'] });

// Wait for the step's network and two animation frames, so a 3D scene has drawn the change.
async function settle(page: Page) {
	await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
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
	if (!on) return [Number(values.width) / 2, Number(values.height) / 2];
	const box = await page.locator(on).first().boundingBox({ timeout });
	if (!box) throw new Error(`${on} has no box`);
	return [box.x + box.width / 2, box.y + box.height / 2];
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
		return void (await page.goto(new URL(step.goto, baseUrl).href, { waitUntil: 'networkidle' }));
	if ('reload' in step) return void (await page.reload({ waitUntil: 'networkidle' }));
	if ('wait' in step)
		return await (typeof step.wait === 'number'
			? page.waitForTimeout(step.wait)
			: page.locator(step.wait).first().waitFor({ state: 'visible', timeout }));
	if ('waitUrl' in step) {
		const part = step.waitUrl;
		return await page.waitForURL((current) => current.href.includes(part), { timeout });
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
	if (error || step.shot !== false) {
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

await browser.close();
process.exit(failed ? 1 : 0);
