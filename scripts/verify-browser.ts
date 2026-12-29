#!/usr/bin/env bun
/**
 * Headless extension smoke harness using mocked VTOP HTML responses.
 * Verifies `#retop-host` mounting, M3E custom element registration, and zero
 * browser extension runtime errors without requiring live VTOP credentials.
 *
 * Usage:
 *   bun run verify:browser -- --browser=firefox --route=content
 *   bun run verify:browser -- --browser=firefox --route=both --screenshot=/tmp/retop.png
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

type BrowserKind = 'firefox' | 'chromium';
type RouteKind = 'content' | 'login' | 'both';

const ROOT = resolve(import.meta.dir, '..');
const DIST = resolve(ROOT, 'dist');

const MOCK_CONTENT_HTML = `<!DOCTYPE html>
<html>
<head><title>VTOP</title></head>
<body>
  <input id="authorizedIDX" value="24BDS0155" />
  <input name="_csrf" value="mock-csrf-token" />
  <div id="expandedSideBar">
    <div class="menuFontStyle">
      <a data-url="academics/common/StudentTimeTable">Timetable</a>
    </div>
  </div>
  <div id="page_outline"></div>
</body>
</html>`;

const MOCK_LOGIN_HTML = `<!DOCTYPE html>
<html>
<head><title>VTOP Login</title></head>
<body>
  <form id="vtopLoginForm" action="/vtop/login" method="post">
    <input id="username" name="username" type="text" />
    <input id="password" name="password" type="password" />
    <input id="captchaStr" name="captchaStr" type="text" />
    <button id="submitBtn" type="submit">Submit</button>
  </form>
</body>
</html>`;

function parseArgs(argv: string[]) {
  let browser: BrowserKind = 'firefox';
  let route: RouteKind = 'content';
  let screenshot: string | undefined;
  let port = 9246;

  for (const arg of argv) {
    if (arg.startsWith('--browser=')) {
      const val = arg.split('=')[1];
      if (val === 'firefox' || val === 'chromium') browser = val;
    } else if (arg.startsWith('--route=')) {
      const val = arg.split('=')[1];
      if (val === 'content' || val === 'login' || val === 'both') route = val;
    } else if (arg.startsWith('--screenshot=')) {
      screenshot = arg.slice('--screenshot='.length);
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.split('=')[1]) || port;
    }
  }
  return { browser, route, screenshot, port };
}

async function waitForWebSocket(url: string, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const ws = new WebSocket(url);
      await new Promise<void>((res, rej) => {
        ws.addEventListener('open', () => res(), { once: true });
        ws.addEventListener('error', () => rej(new Error('ws connect')), {
          once: true,
        });
      });
      return ws;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error(`Timed out connecting to BiDi endpoint ${url}`);
}

async function runFirefoxCheck(
  route: RouteKind,
  port: number,
  screenshot?: string,
) {
  if (!existsSync('/usr/bin/firefox')) {
    throw new Error('Firefox binary not found at /usr/bin/firefox');
  }
  const tmpBase = mkdtempSync(join(tmpdir(), 'retop-verify-ff-'));
  const extDir = join(tmpBase, 'ext');
  const profDir = join(tmpBase, 'prof');
  mkdirSync(profDir, { recursive: true });
  cpSync(DIST, extDir, { recursive: true });
  cpSync(resolve(ROOT, 'manifest.firefox.json'), join(extDir, 'manifest.json'));

  const proc = Bun.spawn(
    [
      '/usr/bin/firefox',
      '--headless',
      '--profile',
      profDir,
      `--remote-debugging-port=${port}`,
      'about:blank',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );

  let stdio = '';
  const drain = async (stream: ReadableStream<Uint8Array>) => {
    for await (const chunk of stream) {
      stdio += new TextDecoder().decode(chunk);
    }
  };
  void drain(proc.stdout);
  void drain(proc.stderr);

  let ws: WebSocket | undefined;
  try {
    ws = await waitForWebSocket(`ws://127.0.0.1:${port}/session`);
    let msgId = 1;
    const call = (method: string, params: Record<string, any> = {}) =>
      new Promise<any>((resolveCall, rejectCall) => {
        const cid = msgId++;
        const onMsg = (ev: MessageEvent) => {
          const m = JSON.parse(String(ev.data));
          if (m.id === cid) {
            ws!.removeEventListener('message', onMsg);
            if (m.type === 'error') rejectCall(new Error(m.message || method));
            else resolveCall(m.result);
          }
        };
        ws!.addEventListener('message', onMsg);
        ws!.send(JSON.stringify({ id: cid, method, params }));
      });

    await call('session.new', { capabilities: {} });
    await call('session.subscribe', {
      events: ['network.beforeRequestSent', 'log.entryAdded'],
    });
    await call('webExtension.install', {
      extensionData: { type: 'path', path: extDir },
    });

    const routesToCheck: Array<'login' | 'content'> =
      route === 'both' ? ['login', 'content'] : [route];

    await call('network.addIntercept', {
      phases: ['beforeRequestSent'],
      urlPatterns: [
        {
          type: 'pattern',
          protocol: 'https',
          hostname: 'vtop.vit.ac.in',
          pathname: '/vtop/content',
        },
        {
          type: 'pattern',
          protocol: 'https',
          hostname: 'vtop.vit.ac.in',
          pathname: '/vtop/login',
        },
      ],
    });

    const pageLogs: string[] = [];
    ws.addEventListener('message', (ev: MessageEvent) => {
      const m = JSON.parse(String(ev.data));
      if (m.method === 'log.entryAdded') {
        pageLogs.push(`[${m.params.level}] ${m.params.text}`);
      } else if (
        m.method === 'network.beforeRequestSent' &&
        m.params.isBlocked
      ) {
        const reqUrl = String(m.params.request?.url || '');
        const body = reqUrl.includes('/vtop/login')
          ? MOCK_LOGIN_HTML
          : MOCK_CONTENT_HTML;
        void call('network.provideResponse', {
          request: m.params.request.request,
          statusCode: 200,
          headers: [
            {
              name: 'Content-Type',
              value: { type: 'string', value: 'text/html; charset=utf-8' },
            },
          ],
          body: { type: 'string', value: body },
        }).catch(() => {});
      }
    });

    for (const r of routesToCheck) {
      // A fresh tab per route: re-navigating the tab that just served the
      // login page aborts with NS_BINDING_ABORTED on the next route.
      const { context: ctx } = await call('browsingContext.create', {
        type: 'tab',
      });
      await call('browsingContext.navigate', {
        context: ctx,
        url: `https://vtop.vit.ac.in/vtop/${r}`,
        wait: 'complete',
      });

      const deadline = Date.now() + 12_000;
      let diag: { host: boolean; loader: boolean; m3e: boolean } = {
        host: false,
        loader: false,
        m3e: false,
      };
      while (Date.now() < deadline) {
        const res = await call('script.evaluate', {
          expression: `JSON.stringify({
            host: !!document.getElementById('retop-host'),
            loader: !!document.getElementById('retop-open-loader'),
            m3e: typeof customElements !== 'undefined' && !!customElements.get('m3e-nav-rail')
          })`,
          target: { context: ctx },
          awaitPromise: false,
        });
        diag = JSON.parse(res.result?.value || '{}');
        if (diag.host && (r === 'login' || (!diag.loader && diag.m3e))) break;
        await new Promise((resWait) => setTimeout(resWait, 300));
      }

      console.log(`[verify:firefox:${r}]`, diag);
      if (!diag.host) {
        throw new Error(`#retop-host failed to mount on /vtop/${r}`);
      }
      if (r === 'content' && (!diag.m3e || diag.loader)) {
        throw new Error(
          `Dashboard stalled or M3E failed to register on /vtop/${r}: ${JSON.stringify(diag)}`,
        );
      }

      if (screenshot && (route !== 'both' || r === 'content')) {
        const shot = await call('browsingContext.captureScreenshot', {
          context: ctx,
        });
        if (shot?.data) {
          writeFileSync(screenshot, Buffer.from(shot.data, 'base64'));
          console.log(`[verify:firefox] saved screenshot -> ${screenshot}`);
        }
      }
    }

    const extErrors = stdio
      .split('\n')
      .filter(
        (l) =>
          l.includes('Extension error:') ||
          l.includes('NS_ERROR_ILLEGAL_VALUE') ||
          l.includes('Warning processing oauth2'),
      );
    if (extErrors.length > 0) {
      throw new Error(
        `Firefox extension errors detected:\n${extErrors.join('\n')}`,
      );
    }
    console.log('[verify:firefox] PASSED (0 extension/manifest errors)');
  } finally {
    ws?.close();
    proc.kill();
    rmSync(tmpBase, { recursive: true, force: true });
  }
}

async function runChromiumCheck(screenshot?: string) {
  const bin = existsSync('/usr/bin/chromium-browser')
    ? '/usr/bin/chromium-browser'
    : '/usr/bin/google-chrome';
  if (!existsSync(bin)) {
    throw new Error('Chromium/Chrome binary not found');
  }
  const tmpBase = mkdtempSync(join(tmpdir(), 'retop-verify-cr-'));
  const args = [
    '--headless=new',
    '--no-sandbox',
    `--user-data-dir=${tmpBase}`,
    `--load-extension=${DIST}`,
    '--dump-dom',
    `file://${resolve(DIST, 'offline.html')}`,
  ];
  if (screenshot) args.splice(3, 0, `--screenshot=${screenshot}`);
  try {
    const res = Bun.spawnSync([bin, ...args], {
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const dom = res.stdout.toString();
    if (res.exitCode !== 0 || !dom.includes('retop')) {
      throw new Error(
        `Chromium smoke failed (exit=${res.exitCode}): ${res.stderr.toString().slice(0, 400)}`,
      );
    }
    console.log('[verify:chromium] PASSED offline surface load');
  } finally {
    rmSync(tmpBase, { recursive: true, force: true });
  }
}

const opts = parseArgs(process.argv.slice(2));
if (!existsSync(DIST)) {
  throw new Error('dist/ not found — run `bun run build` first.');
}

if (opts.browser === 'firefox') {
  await runFirefoxCheck(opts.route, opts.port, opts.screenshot);
} else {
  await runChromiumCheck(opts.screenshot);
}
