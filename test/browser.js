// Real pages against the real server: npm run test:browser. Uses installed Chrome, or the one at CHROME_PATH.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { createApp } from '../server/app.js';

let app;
let url;
let browser;
const newPerson = async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  // Lets the tests see whether the real microphone track is running.
  await context.addInitScript(() => {
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (x) => { const s = await ask(x); [window.micTrack] = s.getAudioTracks(); return s; };
  });
  context.setDefaultTimeout(10000);
  return context.newPage();
};
const createTable = async (page, name) => {
  await page.goto(url);
  await page.click('#friends');
  await page.fill('#name', name);
  await page.click('#create');
  await page.waitForSelector('#start');
  return page.url();
};
const joinTable = async (page, link, name) => {
  await page.goto(link);
  await page.fill('#name', name);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
};

before(async () => {
  app = createApp();
  await new Promise((r) => { app.http.listen(0, '127.0.0.1', r); });
  url = `http://127.0.0.1:${app.http.address().port}/`;
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
});
after(async () => { await browser?.close(); await app.close(); });

test('friends join, talk, and come back after leaving', async () => {
  const [omar, ali] = [await newPerson(), await newPerson()];
  const link = await createTable(omar, 'omar');
  await joinTable(ali, link, 'ali');
  await omar.click('#start:enabled');
  await ali.waitForSelector('#menu');

  await omar.click('#mic');
  await ali.waitForSelector('[aria-label="Mute omar for yourself"]');
  await ali.waitForSelector('.seat.talking');

  const leave = async () => {
    await ali.click('#menu');
    await ali.getByRole('button', { name: 'Leave table' }).click();
    await ali.waitForSelector('#friends');
    await omar.waitForSelector('text=bot playing');
  };
  await leave();
  await ali.click('#friends');
  await ali.waitForSelector('#code'); // leaving is respected until they use the code or link
  await ali.fill('#code', link.split('#')[1].toLowerCase());
  await ali.getByRole('button', { name: 'Join table' }).click();
  await ali.waitForSelector('#menu');
  await leave();
  await ali.evaluate((to) => { location.href = to; }, link); // a link pasted into the open page
  await ali.waitForSelector('#menu');

  const second = await omar.context().newPage();
  await second.goto(link);
  await omar.waitForSelector('text=Open somewhere else');
  await omar.waitForFunction(() => window.micTrack.readyState === 'ended');
});

test('the round-end window cannot be lost', async () => {
  const page = await newPerson();
  await page.goto(url);
  await page.click('button[type=submit]');
  await page.waitForSelector('#menu');
  const saved = await page.evaluate(() => {
    const game = JSON.parse(localStorage.getItem('turuf-match-v1'));
    Object.assign(game.match, { phase: 'roundOver', turn: null, roundWinner: 0, turufs: [7, 3], rounds: [1, 0] });
    return JSON.stringify(game);
  });
  await page.goto('about:blank');
  await page.addInitScript((g) => { if (location.protocol === 'http:') localStorage.setItem('turuf-match-v1', g); }, saved);
  await page.goto(url);
  await page.click('text=Continue game');
  const next = page.getByRole('button', { name: 'Next round' });
  await next.waitFor();
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(100); }
  assert.equal(await next.isVisible(), true);
  await next.click();
  await next.waitFor({ state: 'detached' });
});

test('the friends screen works in wide and short windows', async () => {
  for (const [width, height] of [[1560, 800], [740, 360]]) {
    const [host, friend] = [await newPerson(), await newPerson()];
    await Promise.all([host, friend].map((p) => p.setViewportSize({ width, height })));
    await host.goto(url);
    await host.click('#friends');
    await host.click('label:has(#players-2)'); // a click fails if anything covers its target
    await host.click('label:has(#roundsToWin-3)');
    await host.goto('about:blank');
    await joinTable(friend, await createTable(host, 'omar'), 'ali');
    await host.click('#start:enabled');
    await friend.waitForSelector('#menu');
  }
});
