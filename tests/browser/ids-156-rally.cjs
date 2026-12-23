// Start Vite on 127.0.0.1:41731, then run with Node and an installed Chromium browser.
// Pass --setup-only to run just the Setup characterization.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync, mkdtempSync, realpathSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { basename, dirname, join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const origin = 'http://127.0.0.1:41731';
const fixture = origin + '/tests/browser/ids-156-rally.html';
const args = process.argv.slice(2);
const setupOnly = args.includes('--setup-only');
const executable =
  args.find((arg) => arg !== '--setup-only') ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const tempRoot = realpathSync(tmpdir());
const profilePrefix = 'ids-156-r3a-chromium-';
const profile = mkdtempSync(join(tempRoot, profilePrefix));
process.exitCode = 1;
const flags = [
  '--headless',
  '--remote-debugging-pipe',
  '--disable-background-networking',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-component-update',
  '--proxy-server=http://127.0.0.1:1',
  '--proxy-bypass-list=<-loopback>;127.0.0.1:41731',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--user-data-dir=' + profile,
  'about:blank',
];
console.log('Chromium launch:', JSON.stringify({ executable, flags, at: new Date().toISOString() }));
const browser = spawn(executable, flags, {
  windowsHide: true,
  stdio: ['ignore', 'inherit', 'inherit', 'pipe', 'pipe'],
});

let command = 0;
const awaiting = new Map();
const pageErrors = [];
let closed = false;
let processFailed = false;
function browserFailure(error) {
  processFailed = true;
  console.error(error);
  for (const pending of awaiting.values()) pending.fail(error);
}
browser.on('error', browserFailure);
browser.stdio[3].on('error', browserFailure);
browser.stdio[4].on('error', browserFailure);
const browserClosed = new Promise((resolve) => {
  browser.once('close', (code, signal) => {
    closed = true;
    console.log('Chromium exit: ' + code + (signal ? ' (' + signal + ')' : ''));
    if (code !== 0 || signal !== null || awaiting.size > 0) {
      browserFailure(
        new Error('Unexpected Chromium close: ' + JSON.stringify({ code, signal, pending: awaiting.size })),
      );
    }
    resolve({ code, signal });
  });
});

function send(method, params = {}, sessionId) {
  if (closed || !browser.stdio[3].writable) return Promise.reject(new Error('Chromium pipe closed: ' + method));
  const id = ++command;
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      awaiting.delete(id);
    };
    const fail = (error) => {
      finish();
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error('Chromium command timed out: ' + method)), 12000);
    awaiting.set(id, {
      fail,
      complete(response) {
        finish();
        if (response.error) reject(new Error(method + ': ' + response.error.message));
        else resolve(response.result);
      },
    });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0', (error) => {
      if (error) browserFailure(error);
    });
  });
}

let incoming = '';
browser.stdio[4].setEncoding('utf8');
browser.stdio[4].on('data', (chunk) => {
  incoming += chunk;
  const messages = incoming.split('\0');
  incoming = messages.pop();
  for (const raw of messages) {
    let response;
    try {
      response = JSON.parse(raw);
    } catch (error) {
      browserFailure(error);
      return;
    }
    if (response.method === 'Log.entryAdded' && response.params.entry.level === 'error') {
      const entry = response.params.entry;
      if (entry.source === 'javascript') pageErrors.push(entry.text);
    }
    if (response.method === 'Runtime.exceptionThrown') {
      const details = response.params.exceptionDetails;
      pageErrors.push(details.exception?.description ?? details.text);
    }
    if (response.method === 'Network.responseReceived' && response.params.response.status >= 400) {
      const { status, url } = response.params.response;
      if (url.startsWith(origin)) pageErrors.push(`${status} ${url}`);
    }
    awaiting.get(response.id)?.complete(response);
  }
});

async function check() {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const response = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? expression);
    return response.result.value;
  };
  const until = async (expression, attempts = 150) => {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (await evaluate(expression)) return;
      if (pageErrors.length) throw new Error(pageErrors.join('\n'));
      await delay(80);
    }
    const pageUrl = await evaluate('location.href');
    throw new Error(`Condition did not become true at ${pageUrl}: ${expression}`);
  };
  const element = (selector, label) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(
    el => el.getClientRects().length && !el.disabled${label === undefined ? '' : ` && (el.textContent.trim() === ${JSON.stringify(label)} || (el.closest("[data-setup-actions]") && ["Next", "Back", ""].some(direction => el.textContent.trim().startsWith((direction ? direction + " \u00b7 " : "") + ${JSON.stringify(label)} + " \u00b7 "))))`}
  )`;
  const tap = async (selector, label) => {
    const target = element(selector, label);
    await until(`!!(${target})`);
    const touch = await evaluate(`(() => {
      const el = ${target};
      el.scrollIntoView({block: 'center', inline: 'center'});
      const box = el.getBoundingClientRect();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Touch target covered: ' + el.outerHTML);
      return { x, y };
    })()`);
    await page('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] });
    await page('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const state = () => evaluate('rallyCheck.then(check => check.state())');
  const writes = () => evaluate('rallyCheck.then(check => check.writes())');
  const saved = (condition) => until('rallyCheck.then(check => (' + condition + ')(check.state()))');
  const heading = async (title) =>
    until(
      `[...document.querySelectorAll('h2')].some(el => el.getClientRects().length && el.textContent === ${JSON.stringify(title)})`,
    );
  const rating = (code) => `button[data-code="${code}"]`;
  const score = (own, opponent) =>
    until(`JSON.stringify([...document.querySelectorAll(
    'header .tabular-nums.leading-none'
  )].map(el => el.textContent)) === ${JSON.stringify(JSON.stringify([String(own), String(opponent)]))}`);
  const expectEvents = (actual, expected) => {
    assert.equal(actual.length, expected.length);
    for (const [i, fields] of expected.entries()) {
      assert.deepEqual(Object.fromEntries(Object.keys(fields).map((key) => [key, actual[i][key]])), fields);
      assert.match(actual[i].id, /^e-[0-9a-z]+-[0-9a-z]*$/);
      assert.ok(Number.isInteger(actual[i].timestamp));
      assert.equal(actual[i].set, 1);
    }
    assert.equal(new Set(actual.map((event) => event.id)).size, actual.length);
  };

  await page('Runtime.enable');
  await page('Network.enable');
  await page('Log.enable');
  await page('Network.setBlockedURLs', { urls: ['https://*', 'http://localhost/*', origin + '/favicon.ico'] });
  await page('Emulation.setDeviceMetricsOverride', { width: 820, height: 900, deviceScaleFactor: 1, mobile: true });
  await page('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const navigation = await page('Page.navigate', { url: fixture });
  assert.equal(navigation.errorText, undefined);
  await until('!!window.rallyCheck', 750);

  await checkSetup({ page, evaluate, until, tap, state, writes });
  assert.deepEqual(pageErrors, []);
  if (setupOnly) return;

  for (const lang of ['en', 'de']) {
    for (const scout of [false, true]) {
      const de = lang === 'de';
      console.log(`Checking ${lang}, opponent scouting ${scout ? 'on' : 'off'}`);
      await evaluate(`rallyCheck.then(check => check.start('${lang}', ${scout}))`);
      await tap('[data-resume-btn]');
      await heading(de ? 'Gegnerische Annahme' : 'Their pass');
      assert.equal(await evaluate('!!document.querySelector("[data-opp-court]")'), scout);
      if (scout) await tap('[data-opp-num="12"]');
      await tap(rating('!'));
      await saved('s => s.pending?.step === "opp_attack"');
      const afterServe = (await state()).pending;
      assert.equal(afterServe.id, 'r-1-0');
      assert.deepEqual(afterServe.trail, [de ? 'Annahme Gegner !' : 'Their pass !']);
      assert.deepEqual(afterServe.history, [{ step: 'our_serve', actionCount: 0, trailCount: 0 }]);
      expectEvents(afterServe.actions, [
        {
          kind: 'stat',
          skill: 'serve',
          code: '!',
          playerId: 'A',
          pos: 1,
          rot: 1,
          rallyId: 'r-1-0',
          point: null,
          oppPass: '!',
          oppPassNum: scout ? '12' : undefined,
        },
      ]);

      await tap(rating('rec'));
      await saved('s => s.pending?.history.length === 2');
      const recycle = (await state()).pending;
      assert.equal(recycle.step, 'opp_attack');
      if (scout) expectEvents(recycle.actions.slice(1), [{ kind: 'oppAttack', code: 'rec', slot: null, pass: '!' }]);
      else assert.deepEqual(recycle.actions, afterServe.actions);
      await tap('[data-back]');
      await saved('s => s.pending?.history.length === 1');
      assert.deepEqual((await state()).pending.actions, afterServe.actions);
      assert.deepEqual((await state()).pending.trail, afterServe.trail);

      if (scout) await tap('[data-opp-num="12"]');
      await tap(rating('play'));
      await heading(de ? 'Unser Angriff' : 'Our attack');
      await saved('s => s.pending?.step === "our_attack"');
      const beforeKill = (await state()).pending;
      if (scout)
        expectEvents(beforeKill.actions.slice(1), [{ kind: 'oppAttack', code: 'play', slot: 1, num: '12', pass: '!' }]);
      else assert.deepEqual(beforeKill.actions, afterServe.actions);

      await tap('[data-slot="B"]');
      await tap('[data-nav="home"]');
      await saved('s => s.resume?.location?.selection?.own?.id === "B"');
      assert.equal((await state()).resume.version, 1);
      await evaluate('rallyCheck.then(check => check.reload())');
      await tap('[data-resume-btn]');
      await heading(de ? 'Unser Angriff' : 'Our attack');
      assert.deepEqual((await state()).pending, beforeKill);

      // Kill is enabled immediately after resume only if the selected attacker was restored.
      await tap(rating('kill'));
      await saved(`s => s.events.length === ${beforeKill.actions.length + 2}`);
      const won = await state();
      await score(1, 0);
      assert.equal(won.pending, null);
      assert.deepEqual(won.lastRally.pending, beforeKill);
      assert.deepEqual(won.events.slice(0, -2), beforeKill.actions);
      expectEvents(won.events.slice(-2), [
        { kind: 'stat', skill: 'set', code: 'kill', playerId: 'A', pos: 1, rot: 1, rallyId: 'r-1-0', point: null },
        { kind: 'stat', skill: 'attack', code: 'kill', playerId: 'B', pos: 2, rot: 1, rallyId: 'r-1-0', point: 'own' },
      ]);
      assert.ok(won.events.at(-2).timestamp <= won.events.at(-1).timestamp);

      await tap('[data-back]');
      await saved('s => s.events.length === 0 && s.pending?.step === "our_attack"');
      await score(0, 0);
      assert.deepEqual((await state()).pending, beforeKill);
      await tap('[data-slot="B"]');
      await tap(rating('err'));
      await heading(de ? 'Unsere Annahme' : 'Our pass');
      await saved('s => s.events.at(-1)?.point === "opponent"');
      const lost = await state();
      assert.deepEqual(lost.events.slice(0, -2), beforeKill.actions);
      expectEvents(lost.events.slice(-2), [
        { kind: 'stat', skill: 'set', code: 'err', playerId: 'A', point: null, rallyId: 'r-1-0' },
        { kind: 'stat', skill: 'attack', code: 'err', playerId: 'B', point: 'opponent', rallyId: 'r-1-0' },
      ]);
      await tap('[data-slot="B"]');
      await tap(rating('='));
      await saved('s => s.events.at(-1)?.reason === "opp_ace"');
      const end = await state();
      expectEvents(end.events.slice(-2), [
        { kind: 'stat', skill: 'pass', code: '=', playerId: 'B', point: null, rallyId: `r-1-${lost.events.length}` },
        { kind: 'point', team: 'opponent', reason: 'opp_ace', rallyId: `r-1-${lost.events.length}` },
      ]);
      assert.deepEqual(
        end.events.flatMap((event) => event.team ?? event.point ?? []),
        ['opponent', 'opponent'],
      );
      await score(0, 2);

      // IDS-156 R3b: characterize the real header callbacks and displayed score.
      const undo = '[data-undo-rally]';
      const redo = '[data-redo-rally]';
      await tap(undo);
      await saved(`s => s.events.length === ${lost.events.length}`);
      assert.deepEqual((await state()).events, lost.events);
      await score(0, 1);
      await tap(undo);
      await saved('s => s.events.length === 0 && s.pending === null && s.lastRally === null');
      await score(0, 0);
      await tap(redo);
      await saved(`s => s.events.length === ${lost.events.length}`);
      assert.deepEqual((await state()).events, lost.events);
      await score(0, 1);
      await tap(redo);
      await saved(`s => s.events.length === ${end.events.length}`);
      assert.deepEqual((await state()).events, end.events);
      await score(0, 2);
      await until(`!(${element(redo)})`);

      await tap(undo);
      await saved(`s => s.events.length === ${lost.events.length}`);
      await tap('[data-slot="B"]');
      await tap(rating('='));
      await saved(`s => s.events.length === ${end.events.length}`);
      await until(`!(${element(redo)})`);
      const replacement = await state();
      await score(0, 2);
      assert.deepEqual(replacement.events.slice(0, lost.events.length), lost.events);
      expectEvents(replacement.events.slice(lost.events.length), [
        { kind: 'stat', skill: 'pass', code: '=', playerId: 'B', point: null },
        { kind: 'point', team: 'opponent', reason: 'opp_ace' },
      ]);

      // Count distinct generated events across the whole scenario, including discarded
      // branches. Reused actions must keep their IDs through Back, resume, and Redo.
      const generated = [
        ...afterServe.actions,
        ...recycle.actions.slice(afterServe.actions.length),
        ...beforeKill.actions.slice(afterServe.actions.length),
        ...won.events.slice(beforeKill.actions.length),
        ...end.events.slice(beforeKill.actions.length),
        ...replacement.events.slice(lost.events.length),
      ];
      expectEvents(
        generated,
        generated.map(() => ({})),
      );
      for (const snapshot of [won, lost, end, replacement]) {
        expectEvents(
          snapshot.events,
          snapshot.events.map(() => ({})),
        );
      }

      await tap(undo);
      await saved(`s => s.events.length === ${lost.events.length}`);
      await until(`!!(${element(redo)})`);
      await evaluate('rallyCheck.then(check => check.reload())');
      await tap('[data-resume-btn]');
      await score(0, 1);
      await until(`!(${element(redo)})`);
      assert.deepEqual((await state()).events, lost.events);

      // Activate an archived match in the same App instance with a nonempty Redo stack.
      await tap(undo);
      await saved('s => s.events.length === 0');
      await until(`!!(${element(redo)})`);
      await tap('[data-nav="home"]');
      await tap('[data-recent]:not([data-current]) [data-recent-resume]');
      await tap('[aria-labelledby="app-confirm-message"] button:last-child');
      await saved('s => s.matchId === "synthetic-archive"');
      await score(0, 0);
      await until(`!(${element(redo)})`);
      assert.deepEqual((await state()).events, []);

      await tap('button', de ? 'Gegner schlägt auf' : 'They serve');
      await saved('s => s.lineups[1].firstServe === "opponent"');
      await tap(undo);
      await saved('s => s.lineups[1].firstServe === null');
      await tap(redo);
      await saved('s => s.lineups[1].firstServe === "opponent"');

      await tap('[data-court-bar="own"] button[aria-label^="+1 "]');
      await saved('s => s.events.length === 1 && s.events[0].kind === "rotate"');
      await until('document.querySelector("[data-rotation]")?.textContent === "R6"');
      await tap(`button[aria-label$="${de ? 'Eigene Auszeit' : 'Our timeout'}"]`);
      await saved('s => s.events.length === 2 && s.events[1].kind === "timeout"');
      const afterTimeout = await state();
      expectEvents(afterTimeout.events, [
        { kind: 'rotate', delta: 1 },
        { kind: 'timeout', team: 'own' },
      ]);
      await tap('[data-nav="track"]');
      await tap(undo);
      await saved('s => s.events.length === 1');
      assert.deepEqual((await state()).events, afterTimeout.events.slice(0, 1));
      await tap(redo);
      await saved('s => s.events.length === 2');
      assert.deepEqual((await state()).events, afterTimeout.events);
      await score(0, 0);

      const beforeFailure = await writes();
      // Live commits are state-first: a failed autosave leaves the new display and
      // the previous stored history until the App's retry persists that same rally.
      await evaluate('rallyCheck.then(check => check.failWrites(true))');
      await tap('[data-slot="B"]');
      await tap(rating('='));
      await score(0, 1);
      await until(`!!(${element('[role="alert"] button')})`);
      assert.deepEqual((await state()).events, afterTimeout.events);
      await evaluate('rallyCheck.then(check => check.failWrites(false))');
      await tap('[role="alert"] button');
      await saved('s => s.events.length === 4 && s.events.at(-1)?.reason === "opp_ace"');
      const afterRetry = await state();
      const retryWrites = await writes();
      const attempts = retryWrites.attempts.slice(beforeFailure.attempts.length);
      const successful = retryWrites.successful.slice(beforeFailure.successful.length);
      assert.equal(attempts.length, 2);
      assert.deepEqual(successful, [attempts[0]]);
      assert.equal(attempts[1], attempts[0]);
      assert.deepEqual(afterRetry.events.slice(0, 2), afterTimeout.events);
      expectEvents(afterRetry.events, [
        { kind: 'rotate', delta: 1 },
        { kind: 'timeout', team: 'own' },
        { kind: 'stat', skill: 'pass', code: '=', playerId: 'B', point: null },
        { kind: 'point', team: 'opponent', reason: 'opp_ace' },
      ]);
      await score(0, 1);
      console.log(
        JSON.stringify({
          serve: afterServe,
          recycle,
          resumed: beforeKill,
          won: won.events,
          afterReplayAndAce: end.events,
          finalPoints: [0, 2],
        }),
      );
      console.log(
        'PASS: reception, recycle, in-rally Back, Resume V1, setter/kill, post-point Back, attack error, ace',
      );
      console.log(
        `PASS: two Undo/Redo levels, new-event invalidation, remount reset, visible and stored score, ${generated.length} generated event IDs`,
      );
      console.log(
        'PASS: archived match switch resets Redo, First Serve Undo/Redo, rotation, timeout Undo/Redo, visible 0:0 and both side-event IDs',
      );
      console.log(
        'PASS: live autosave failure leaves 0:1 visible and 0:0 stored, then retry writes one rally with all IDs intact',
      );
    }
  }

  await evaluate("rallyCheck.then(check => check.start('en', false, true))");
  assert.deepEqual(await writes(), { attempts: [], successful: [] });
  await tap('[data-resume-btn]');
  await evaluate('rallyCheck.then(check => check.rotateTwice())');
  await saved('s => s.events.length === 2');
  const batched = await writes();
  assert.equal(batched.attempts.length, 1);
  assert.deepEqual(batched.successful, batched.attempts);
  const twoRotations = await state();
  expectEvents(twoRotations.events, [
    { kind: 'rotate', delta: 1 },
    { kind: 'rotate', delta: 1 },
  ]);

  const rotate = '[data-court-bar="own"] button[aria-label^="+1 "]';
  await evaluate('rallyCheck.then(check => check.failWrites(true))');
  await tap(rotate);
  await until(`!!(${element('[role="alert"] button')})`);
  assert.deepEqual(await state(), twoRotations);
  await tap(rotate);
  await until('rallyCheck.then(check => check.writes().attempts.length === 3)');
  assert.deepEqual(await state(), twoRotations);
  await evaluate('rallyCheck.then(check => check.failWrites(false))');
  await tap('[role="alert"] button');
  await saved('s => s.events.length === 4');
  const recovered = await writes();
  assert.equal(recovered.attempts.length - batched.attempts.length, 3);
  assert.equal(recovered.successful.length - batched.successful.length, 1);
  const firstFailure = JSON.parse(recovered.attempts[1]);
  const secondFailure = JSON.parse(recovered.attempts[2]);
  assert.deepEqual(firstFailure.events.slice(0, 2), twoRotations.events);
  assert.equal(firstFailure.events.length, 3);
  assert.deepEqual(secondFailure.events.slice(0, 3), firstFailure.events);
  expectEvents(
    secondFailure.events,
    Array.from({ length: 4 }, () => ({ kind: 'rotate', delta: 1 })),
  );
  assert.equal(recovered.attempts[3], recovered.attempts[2]);
  assert.equal(recovered.successful[1], recovered.attempts[2]);
  console.log('PASS: StrictMode mount, two batched actions, two failures with new actions, and byte-identical retry');

  assert.equal(await evaluate('rallyCheck.then(check => check.externalDelete())'), true);
  assert.equal(await evaluate('rallyCheck.then(check => check.noActiveMatch())'), true);
  const deletedBytes = await evaluate('rallyCheck.then(check => check.matchBytes())');
  const deleted = await state();
  const afterDelete = await writes();
  await tap(rotate);
  await until(`!!(${element('[role="alert"] button')})`);
  assert.deepEqual(await state(), deleted);
  assert.deepEqual(await writes(), afterDelete);
  await tap('[role="alert"] button');
  assert.deepEqual(await state(), deleted);
  assert.deepEqual(await writes(), afterDelete);
  assert.equal(await evaluate('rallyCheck.then(check => check.noActiveMatch())'), true);
  assert.equal(await evaluate('rallyCheck.then(check => check.matchBytes())'), deletedBytes);
  console.log('PASS: another storage session deleted the active match, and neither autosave nor retry restored it');

  await evaluate("rallyCheck.then(check => check.start('en', false))");
  await tap('[data-resume-btn]');
  await tap(rating('!'));
  await tap(rating('play'));
  await heading('Our attack');
  await tap('[data-slot="B"]');
  await tap('[data-nav="home"]');
  await saved('s => s.resume?.location?.selection?.own?.id === "B"');
  const paused = await state();
  assert.equal(paused.resume.version, 1);
  await evaluate('rallyCheck.then(check => { check.preserveForPageReload(); window.beforePageReload = true; })');
  await page('Page.reload', {});
  await until('!window.beforePageReload && !!window.rallyCheck');
  assert.equal(await evaluate('performance.getEntriesByType("navigation")[0].type'), 'reload');
  assert.deepEqual(await state(), paused);
  assert.deepEqual(await writes(), { attempts: [], successful: [] });
  await tap('[data-resume-btn]');
  await heading('Our attack');
  await tap(rating('kill'));
  await saved('s => s.lastRally?.pending?.step === "our_attack"');
  const afterReload = await state();
  assert.deepEqual(afterReload.lastRally.pending, paused.pending);
  const attack = afterReload.events.filter((event) => event.kind === 'stat' && event.skill === 'attack');
  assert.equal(attack.length, 1);
  assert.equal(attack[0].playerId, 'B');
  await score(1, 0);
  console.log('PASS: document reload with a synthetic Resume V1 snapshot, pending rally and player selection');

  const confirmButton = '[aria-labelledby="app-confirm-message"] button:last-child';
  const dismissOk = async () => {
    await tap(confirmButton, 'OK');
    await until(`!document.querySelector(${JSON.stringify(confirmButton)})`);
  };
  const archivedResume = '[data-recent]:not([data-current]) [data-recent-resume]';
  const activeDelete = '[data-recent][data-current] [data-recent-delete]';
  const bytes = () => evaluate('rallyCheck.then(check => check.matchBytes())');
  const switchMatch = async (id) => {
    await tap(archivedResume);
    await tap(confirmButton, 'Resume');
    await saved(`s => s.matchId === ${JSON.stringify(id)}`);
  };

  await evaluate("rallyCheck.then(check => check.start('en', false))");
  const original = await state();
  await switchMatch('synthetic-archive');
  assert.deepEqual(
    (await state()).archivedMatches.map((match) => match.id),
    ['synthetic-r3a'],
  );
  await tap('[data-nav="home"]');
  await switchMatch('synthetic-r3a');
  const returned = await state();
  assert.deepEqual(
    returned.archivedMatches.map((match) => match.id),
    ['synthetic-archive'],
  );
  assert.deepEqual(returned.events, original.events);
  assert.deepEqual(returned.lineups, original.lineups);
  assert.equal(returned.opponentName, original.opponentName);
  console.log('PASS: modern archive A–B–A retains one owner per ID and the original canonical match data');

  await evaluate("rallyCheck.then(check => check.start('en', false, false, 'legacy'))");
  const legacy = () => evaluate('rallyCheck.then(check => check.legacy())');
  const beforeAdoption = await bytes();
  const legacySource = (await legacy()).bytes;
  await evaluate('rallyCheck.then(check => check.failWrites(true))');
  await tap(archivedResume);
  await tap(confirmButton, 'Resume');
  await until(`!!(${element(confirmButton, 'OK')})`);
  assert.equal(await bytes(), beforeAdoption);
  assert.deepEqual(await legacy(), { bytes: legacySource, attempts: [] });
  assert.equal((await writes()).attempts.length, 1);
  assert.equal((await writes()).successful.length, 0);
  await dismissOk();
  await evaluate('rallyCheck.then(check => { check.failWrites(false); check.failLegacy(true); })');
  await switchMatch('synthetic-archive');
  assert.equal((await writes()).successful.length, 1);
  assert.deepEqual(await legacy(), { bytes: legacySource, attempts: ['[]'] });
  assert.deepEqual(
    (await state()).archivedMatches.map((match) => match.id),
    ['synthetic-r3a'],
  );
  await tap('[data-nav="home"]');
  await tap('button', 'Retry cleanup');
  assert.deepEqual(await legacy(), { bytes: legacySource, attempts: ['[]', '[]'] });
  await evaluate('rallyCheck.then(check => check.failLegacy(false))');
  await tap('button', 'Retry cleanup');
  await until('rallyCheck.then(check => check.legacy().bytes === "[]")');
  assert.deepEqual((await legacy()).attempts, ['[]', '[]', '[]']);
  const beforeDelete = await bytes();
  const beforeDeleteWrites = await writes();
  await evaluate('rallyCheck.then(check => check.failWrites(true))');
  await tap(activeDelete);
  await tap(confirmButton, 'Delete');
  await until(`!!(${element(confirmButton, 'OK')})`);
  assert.equal(await bytes(), beforeDelete);
  assert.equal((await writes()).successful.length, beforeDeleteWrites.successful.length);
  await dismissOk();
  await evaluate('rallyCheck.then(check => check.failWrites(false))');
  await tap(activeDelete);
  await tap(confirmButton, 'Delete');
  await until('rallyCheck.then(check => check.noActiveMatch())');
  const deleteWrites = await writes();
  assert.equal(deleteWrites.attempts.length - beforeDeleteWrites.attempts.length, 2);
  assert.equal(deleteWrites.successful.length - beforeDeleteWrites.successful.length, 1);
  assert.deepEqual(
    (await state()).archivedMatches.map((match) => match.id),
    ['synthetic-r3a'],
  );
  console.log(
    'PASS: legacy adoption failure, canonical adoption before cleanup, failed/successful cleanup retry and failed/successful deletion',
  );

  await evaluate("rallyCheck.then(check => check.start('en', false, false, 'completed'))");
  assert.equal(await evaluate(`!!(${element(archivedResume)})`), false);
  await tap('[data-recent]:not([data-current]) [data-recent-open]');
  await until('!!document.querySelector(\'[data-nav="detail"][aria-current="page"]\')');
  assert.equal((await state()).matchId, 'synthetic-r3a');
  assert.deepEqual(await writes(), { attempts: [], successful: [] });
  console.log('PASS: completed archive opens analysis without activation or writes');

  await evaluate("rallyCheck.then(check => check.start('en', false))");
  const existing = await state();
  await tap('[data-new-match]');
  await evaluate(`(() => {
    const ownTeam = document.querySelector('[data-team-select="own"]');
    ownTeam.value = ownTeam.options[1].value;
    ownTeam.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  assert.equal(await evaluate('document.querySelector("[data-setup-go]").disabled'), true);
  assert.deepEqual(await writes(), { attempts: [], successful: [] });
  await evaluate(`(() => {
    const field = document.querySelector('[data-setup-opp]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'Synthetic next match');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await tap('[data-pause-home]');
  await until('!!document.querySelector("[data-creation-draft]")');
  const withDraft = await state();
  const draft = withDraft.creationDraft;
  assert.equal(draft.manualOpponent, 'Synthetic next match');
  assert.notEqual(draft.id, existing.matchId);
  assert.deepEqual(withDraft, { ...existing, creationDraft: draft });
  const draftBytes = await bytes();
  await tap('[data-creation-draft] button', 'Resume setup');
  await tap('[data-setup-go]');
  await evaluate('rallyCheck.then(check => check.failWrites(true))');
  await tap('[data-setup-actions] button', 'Own starting lineup');
  await until(`!!(${element(confirmButton, 'OK')})`);
  assert.equal(await bytes(), draftBytes);
  const failedCreation = await writes();
  assert.equal(failedCreation.attempts.length, 2);
  assert.equal(failedCreation.successful.length, 1);
  await dismissOk();
  await evaluate('rallyCheck.then(check => { check.failWrites(false); check.confirmSetupTwice(); })');
  await until('!!document.querySelector("[data-set-preparation]")');
  const prepared = await state();
  assert.equal(prepared.matchId, draft.id);
  assert.equal(prepared.opponentName, draft.manualOpponent);
  assert.equal(prepared.creationDraft, undefined);
  assert.deepEqual(prepared.events, []);
  assert.deepEqual(
    prepared.archivedMatches.map((match) => match.id),
    [existing.matchId, 'synthetic-archive'],
  );
  const creationWrites = await writes();
  assert.equal(creationWrites.attempts.length, 3);
  assert.equal(creationWrites.successful.length, 2);
  console.log(
    'PASS: separate unfinished setup, rejected invalid details, failed confirmation and one successful write on repeated confirmation',
  );

  const roster = '[aria-labelledby="live-roster-title"]';
  const rosterStatus = roster + ' [role="status"]';
  const rosterSaved = () =>
    until(`document.querySelector(${JSON.stringify(rosterStatus)})?.textContent === "Roster saved"`);
  const plus = roster + ' button[aria-label="+"]';
  await evaluate("rallyCheck.then(check => check.start('en', false))");
  await tap('[data-resume-btn]');
  await tap('[data-nav="team"]');
  await rosterSaved();
  await tap(roster + ' button', 'Done');
  await until(`!document.querySelector(${JSON.stringify(roster)})`);
  assert.deepEqual(await writes(), { attempts: [], successful: [] });
  await tap('[data-nav="team"]');
  await rosterSaved();
  await evaluate('rallyCheck.then(check => check.increaseLimitTwice())');
  await saved('s => s.subLimit === 8');
  await rosterSaved();
  const savedRoster = await writes();
  assert.equal(savedRoster.attempts.length, 2);
  assert.deepEqual(savedRoster.successful, savedRoster.attempts);
  const expectedSeven = JSON.parse(savedRoster.attempts[0]);
  assert.equal(expectedSeven.subLimit, 7);
  const eightBytes = await bytes();
  assert.equal(eightBytes, savedRoster.successful[1]);
  assert.deepEqual(JSON.parse(eightBytes), { ...expectedSeven, subLimit: 8 });

  await evaluate('rallyCheck.then(check => check.failWrites(true))');
  await tap(plus);
  await until(`!!(${element(roster + ' button', 'Retry')})`);
  assert.equal(
    await evaluate(`document.querySelector(${JSON.stringify(rosterStatus)})?.textContent`),
    'Roster not saved',
  );
  assert.equal(await bytes(), eightBytes);
  const failedRoster = await writes();
  assert.equal(failedRoster.attempts.length, 3);
  assert.equal(failedRoster.successful.length, 2);
  assert.deepEqual(JSON.parse(failedRoster.attempts[2]), { ...expectedSeven, subLimit: 9 });
  await evaluate('rallyCheck.then(check => check.failWrites(false))');
  await tap(roster + ' button', 'Retry');
  await rosterSaved();
  const retriedRoster = await writes();
  assert.equal(retriedRoster.attempts.length, 4);
  assert.equal(retriedRoster.successful.length, 3);
  assert.equal(retriedRoster.successful[2], failedRoster.attempts[2]);
  assert.equal(await bytes(), failedRoster.attempts[2]);

  assert.equal(await evaluate('rallyCheck.then(check => check.externalUpdate())'), true);
  const externalBytes = await bytes();
  assert.deepEqual(JSON.parse(externalBytes), { ...expectedSeven, subLimit: 19 });
  const externalWrites = await writes();
  await tap(plus);
  await until(`!!(${element(roster + ' button', 'Retry')})`);
  assert.equal(
    await evaluate(`document.querySelector(${JSON.stringify(rosterStatus)})?.textContent`),
    'Roster not saved',
  );
  await tap(roster + ' button', 'Retry');
  await until(`!!(${element(roster + ' button', 'Retry')})`);
  assert.equal(
    await evaluate(`document.querySelector(${JSON.stringify(rosterStatus)})?.textContent`),
    'Roster not saved',
  );
  assert.equal(await bytes(), externalBytes);
  assert.deepEqual(await writes(), externalWrites);
  console.log(
    'PASS: App roster expected snapshots, no-op, two saves in one batch, quota/retry and external stale write protection',
  );

  const confirmation = await page('Page.navigate', { url: origin + '/tests/browser/ids-146-set-end.html' });
  assert.equal(confirmation.errorText, undefined);
  await until('/BROWSER GREEN PASS|STOP/.test(document.querySelector("#result")?.textContent ?? "")');
  const confirmations = await evaluate('document.querySelector("#result").textContent');
  console.log(confirmations);
  assert.match(confirmations, /BROWSER GREEN PASS: 10 pass, 0 fail/);
  assert.deepEqual(pageErrors, []);

  for (const [fixtureName, verdict] of [
    ['resume', /PATCH GREEN PASS: 12 pass, 0 expected red, 0 unexpected/],
    ['resume-live', /20 PASS \/ 0 EXPECTED RED \/ 0 UNEXPECTED/],
    ['team-resume', /14 PASS \/ 0 EXPECTED RED \/ 0 UNEXPECTED/],
    ['draft-protection', /24 PASS \/ 0 EXPECTED RED \/ 0 UNEXPECTED/],
    ['final-fix', /28 PASS \/ 0 EXPECTED RED \/ 0 UNEXPECTED/],
    ['opponent-next-set', /12 PASS \/ 0 EXPECTED RED \/ 0 UNEXPECTED/],
    ['opponent-swap', /BROWSER GREEN PASS: 8 pass, 0 fail/],
  ]) {
    const route = origin + '/tests/browser/ids-146-' + fixtureName + '.html';
    const result = await page('Page.navigate', { url: route });
    assert.equal(result.errorText, undefined);
    await until(`/GREEN PASS|STOP/.test(document.querySelector("#result")?.textContent ?? "")`, 1500);
    const results = await evaluate('document.querySelector("#result").textContent');
    console.log(fixtureName, results);
    assert.match(results, verdict, fixtureName);
    assert.deepEqual(pageErrors, [], fixtureName);
  }
}

// IDS-156 R5a AK3–5/7: drive the real Setup and assert its persistence boundaries.
async function checkSetup({ page, evaluate, until, tap, state, writes }) {
  const fixtureCall = (expression) => evaluate('rallyCheck.then(check => ' + expression + ')');
  const matchBytes = () => fixtureCall('check.matchBytes()');
  const teamWrites = () => fixtureCall('check.teamWrites()');
  const ownSelect = '[data-team-select="own"]';
  const opponentSelect = '[data-team-select="opponent"]';
  const nameInput = 'input[aria-label="Team name"]';
  const confirmation = '[aria-labelledby="setup-confirmation-title"]';
  const actions = '[data-setup-actions] button';
  const goToRoster = () => tap('[data-setup-go]');
  const home = () => tap('[data-pause-home]');
  const back = (step) => tap(actions, step);
  const select = (selector, value) =>
    evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(selector)});
    select.value = ${JSON.stringify(value)};
    if (!select.value) throw new Error('Missing Setup option');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  const input = (selector, value) =>
    evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    field.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  const value = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  const scout = () => tap('[data-setup] input[type="checkbox"]');
  const start = async () => {
    await fixtureCall('check.startSetup()');
    await tap('[data-new-match]');
  };
  const opponentNames = () =>
    evaluate('[...document.querySelectorAll("[data-opponent-roster] [data-roster-name]")].map(field => field.value)');
  const ownPlayer = '[data-roster-row="own-1"] [data-roster-name]';
  const assertUnwritten = async () => assert.deepEqual(await writes(), { attempts: [], successful: [] });

  await start();
  await scout();
  await select(opponentSelect, 'team:rival');
  await goToRoster();
  await input(ownPlayer, 'Own match edit');
  await tap(actions, 'Opponent match roster');
  await input('[data-opponent-roster] [data-roster-name]', 'Opponent match edit');
  await back('Own match roster');
  await back('Match details');
  await select(opponentSelect, 'team:other');
  await tap(confirmation + ' button', 'Cancel');
  assert.equal(await value(opponentSelect), 'team:rival');
  await goToRoster();
  assert.equal(await value(ownPlayer), 'Own match edit');
  await tap(actions, 'Opponent match roster');
  assert.equal((await opponentNames())[0], 'Opponent match edit');
  await back('Own match roster');
  await back('Match details');
  await select(opponentSelect, 'team:other');
  await tap(confirmation + ' button', 'Change opponent');
  assert.equal(await value(opponentSelect), 'team:other');
  await goToRoster();
  assert.equal(await value(ownPlayer), 'Own match edit');
  await tap(actions, 'Opponent match roster');
  assert.deepEqual(await opponentNames(), ['other 1', 'other 2', 'other 3', 'other 4', 'other 5', 'other 6']);
  await input('[data-opponent-roster] [data-roster-name]', 'Second opponent edit');
  await back('Own match roster');
  await back('Match details');
  await select(ownSelect, 'other');
  await until(`!!document.querySelector('${confirmation}')`);
  assert.equal(
    await evaluate(`document.elementFromPoint(4, 4) === document.querySelector('${confirmation}').parentElement`),
    true,
  );
  await page('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x: 4, y: 4 });
  await page('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: 4, y: 4 });
  await until(`!document.querySelector('${confirmation}')`);
  assert.equal(await value(ownSelect), 'own');
  assert.equal(await value(opponentSelect), 'team:other');
  await goToRoster();
  assert.equal(await value(ownPlayer), 'Own match edit');
  await tap(actions, 'Opponent match roster');
  assert.equal((await opponentNames())[0], 'Second opponent edit');
  await back('Own match roster');
  await back('Match details');
  await select(ownSelect, 'other');
  await tap(confirmation + ' button', 'Change team');
  assert.equal(await value(ownSelect), 'other');
  assert.equal(await value(opponentSelect), '');
  assert.equal(await evaluate('document.querySelector("[data-setup-go]").disabled'), true);
  await select(opponentSelect, 'team:rival');
  await goToRoster();
  assert.equal(await value('[data-roster-row="other-1"] [data-roster-name]'), 'other 1');
  await tap(actions, 'Opponent match roster');
  assert.deepEqual(await opponentNames(), ['rival 1', 'rival 2', 'rival 3', 'rival 4', 'rival 5', 'rival 6']);
  await assertUnwritten();
  assert.deepEqual((await teamWrites()).attempts, []);
  console.log(
    'PASS: Setup team and opponent changes preserve both drafts on Cancel/backdrop and reset dependent rosters on confirmation',
  );

  await start();
  const originalTeams = (await teamWrites()).bytes;
  await scout();
  await select(opponentSelect, 'new');
  await input('[data-setup] input[required]', '  Synthetic new opponent  ');
  await goToRoster();
  await tap(actions, 'Team roster');
  const newTeam = '[data-opponent-team-roster]';
  await tap(newTeam + ' [data-roster-add]');
  assert.equal(
    await evaluate(`[...document.querySelectorAll('${newTeam} ${actions}')]
    .find(button => button.textContent.trim() === 'Save team').disabled`),
    true,
  );
  assert.deepEqual((await teamWrites()).attempts, []);
  await input(newTeam + ' [data-roster-number]', '41');
  await input(newTeam + ' [data-roster-name]', 'New roster player');
  await fixtureCall('check.failTeamWrites(true)');
  await tap(actions, 'Save team');
  await until(`!!document.querySelector('${newTeam} [role="alert"]')`);
  assert.equal(await value(newTeam + ' [data-roster-name]'), 'New roster player');
  const failedTeam = await teamWrites();
  assert.equal(failedTeam.bytes, originalTeams);
  assert.equal(failedTeam.attempts.length, 1);
  await fixtureCall('{ check.failTeamWrites(false); check.saveSetupTeamTwice(); }');
  await until('!!document.querySelector("[data-opponent-roster]")');
  const createdTeam = await teamWrites();
  assert.equal(createdTeam.attempts.length, 2);
  const teams = JSON.parse(createdTeam.bytes);
  assert.deepEqual(teams.slice(0, -1), JSON.parse(originalTeams));
  assert.deepEqual(createdTeam.attempts[1], teams);
  const added = teams.at(-1);
  assert.equal(added.name, 'Synthetic new opponent');
  assert.equal(added.subLimit, 8);
  assert.equal(added.players.length, 1);
  assert.deepEqual(
    [added.players[0].number, added.players[0].name, added.players[0].role],
    ['41', 'New roster player', 'outside'],
  );
  assert.deepEqual(await opponentNames(), ['New roster player']);
  await assertUnwritten();
  console.log(
    'PASS: Setup opponent creation blocks invalid roster, retains failed draft, and appends exactly one team on retry',
  );

  await start();
  const beforeRename = (await teamWrites()).bytes;
  await input('[data-setup-opp]', 'Synthetic manual opponent');
  await goToRoster();
  await input(nameInput, '   ');
  await evaluate(`document.querySelector('${nameInput}').blur()`);
  assert.equal(await evaluate('document.querySelector("#setup-name-error").textContent'), 'Enter a team name.');
  assert.deepEqual((await teamWrites()).attempts, []);
  await input(nameInput, '  Synthetic renamed  ');
  const enter = (isComposing) =>
    evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent(
    'keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: ${isComposing} }
  ))`);
  await enter(true);
  assert.equal(await evaluate(`document.activeElement === document.querySelector('${nameInput}')`), true);
  assert.deepEqual((await teamWrites()).attempts, []);
  await fixtureCall('check.failTeamWrites(true)');
  await enter(false);
  await until('!!document.querySelector("#setup-name-error")');
  assert.equal(await value(nameInput), '  Synthetic renamed  ');
  const failedRename = await teamWrites();
  assert.equal(failedRename.bytes, beforeRename);
  const expectedTeams = JSON.parse(beforeRename);
  expectedTeams[0].name = 'Synthetic renamed';
  assert.deepEqual(failedRename.attempts, [expectedTeams]);
  await fixtureCall('check.failTeamWrites(false)');
  await evaluate(`document.querySelector('${nameInput}').focus(); document.querySelector('${nameInput}').blur()`);
  await until('!document.querySelector("#setup-name-error")');
  assert.equal(await value(nameInput), 'Synthetic renamed');
  assert.deepEqual(await teamWrites(), {
    bytes: JSON.stringify(expectedTeams),
    attempts: [expectedTeams, expectedTeams],
  });
  await assertUnwritten();
  console.log(
    'PASS: Setup rename rejects blank input, handles composition, and retries the trimmed save after a write failure',
  );

  await start();
  await input('[data-setup-opp]', 'Synthetic preparation opponent');
  await goToRoster();
  await input(ownPlayer, 'Confirmed roster edit');
  await tap(actions, 'Own starting lineup');
  await tap('[data-preparation-team="own"]');
  await tap('[data-own-lineup] [data-pos="1"]');
  await tap('[data-lineup-player-card="own"]:has([title="Confirmed roster edit"])');
  const prepared = await state();
  const preparedBytes = await matchBytes();
  assert.equal(prepared.opponentName, 'Synthetic preparation opponent');
  assert.deepEqual(
    prepared.players.map((player) => player.name),
    ['Confirmed roster edit', 'own 2', 'own 3', 'own 4', 'own 5', 'own 6'],
  );
  assert.deepEqual(prepared.events, []);
  assert.deepEqual(prepared.lineups, {});
  await tap('[data-set-overview]');
  await tap('[data-preparation-roster-back] button', 'Own match roster');
  assert.equal(await value(ownPlayer), 'Confirmed roster edit');
  assert.equal(await matchBytes(), preparedBytes);
  await fixtureCall('check.failWrites(true)');
  await home();
  const retry = '[aria-labelledby="app-confirm-message"] button:last-child';
  await until('document.querySelector(' + JSON.stringify(retry) + ')?.textContent === "Retry"');
  assert.equal(await evaluate('!!document.querySelector("[data-creation-draft], [data-resume-btn]")'), false);
  assert.equal(await matchBytes(), preparedBytes);
  const failedPause = await writes();
  assert.equal(failedPause.attempts.length, 2);
  assert.equal(failedPause.successful.length, 1);
  await fixtureCall('check.failWrites(false)');
  await tap(retry, 'Retry');
  await until(`!document.querySelector(${JSON.stringify(retry)})`);
  await tap('[data-resume-btn]');
  await until(`!!document.querySelector('${ownPlayer}')`);
  assert.equal(await value(ownPlayer), 'Confirmed roster edit');
  const resumed = await state();
  const { resume, ...confirmed } = resumed;
  const { resume: originalResume, ...originalConfirmed } = prepared;
  assert.deepEqual(confirmed, originalConfirmed);
  assert.equal(resume.version, 1);
  assert.equal(resume.location.page, 'setup');
  assert.equal(resume.location.draft.step, 2);
  assert.deepEqual(resume.location.draft.own.lineup.positions, ['own-1', null, null, null, null, null]);
  const pause = await writes();
  assert.equal(pause.attempts.length, 3);
  assert.deepEqual(pause.successful, [preparedBytes, pause.attempts[2]]);
  assert.equal(pause.attempts[1], pause.attempts[2]);
  console.log(
    'PASS: Setup Back and Home/Retry/Resume retain the incomplete lineup and the confirmed roster without starting play',
  );
}

function cleanProfile() {
  const resolvedProfile = realpathSync(profile);
  if (dirname(resolvedProfile) !== tempRoot || !basename(resolvedProfile).startsWith(profilePrefix)) {
    throw new Error('Temporary profile failed the path check');
  }
  rmSync(resolvedProfile, { recursive: true, maxRetries: 5, retryDelay: 100 });
  assert.equal(existsSync(resolvedProfile), false, 'Temporary Chromium profile still exists');
  console.log('Cleanup: PASS');
}

const waitForClose = () => Promise.race([browserClosed, delay(12000, null, { ref: false })]);

async function run() {
  let assertionsPassed = false;
  try {
    await check();
    assertionsPassed = true;
    console.log('Assertions: PASS');
  } catch (error) {
    console.error(error);
  }

  let shutdownPassed = false;
  try {
    await send('Browser.close');
    shutdownPassed = true;
    console.log('Shutdown: PASS');
  } catch (error) {
    console.error('Chromium shutdown failed:', error);
    if (!closed) browser.kill();
  }

  let result = await waitForClose();
  if (!result) {
    shutdownPassed = false;
    console.error('Chromium close event timed out');
    browser.kill();
    result = await waitForClose();
    if (!result) {
      throw new Error('Chromium close evidence missing after termination request');
    }
  }

  try {
    cleanProfile();
  } catch (error) {
    console.error('Could not remove the temporary Chromium profile:', error);
    return;
  }
  if (assertionsPassed && shutdownPassed && !processFailed && result.code === 0 && result.signal === null) {
    process.exitCode = 0;
  }
}

run().catch((error) => console.error(error));
