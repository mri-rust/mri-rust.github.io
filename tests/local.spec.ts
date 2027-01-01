import { expect, test, type Page } from '@playwright/test';
import { readFileSync, truncateSync, writeFileSync } from 'node:fs';

const source = (ext: string) => readFileSync('tests/fixtures/marker.' + ext);
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const output = (page: Page) => page.locator('#viewer output b');
const picker = (page: Page) => page.locator('#viewer input[type=file]');
async function ready(page: Page) {
  await page.goto('/');
  await expect(button(page, 'Open local file')).toBeEnabled();
  await expect(output(page).last()).toHaveText('97.69');
  // Firefox can request the static site icon after first paint.
  await page.waitForLoadState('networkidle');
}
for (const ext of ['nii', 'nii.gz']) {
  test('local ' + ext + ' keeps the flipped landmark private and correctly oriented', async ({page, context}) => {
    await ready(page);
    const url = page.url();
    const requests: string[] = [];
    const logs: string[] = [];
    // Chromium reports the inline worker script as a browser-local blob URL.
    // Count every request that can leave the browser, including failed attempts.
    context.on('request', req => {
      if (!req.url().startsWith('blob:')) requests.push(req.url());
    });
    page.on('websocket', socket => requests.push(socket.url()));
    await context.setOffline(true);
    page.on('console', msg => logs.push(msg.text()));
    const name = 'private-identifier.' + ext;
    await picker(page).setInputFiles({name, mimeType:'application/octet-stream', buffer:source(ext)});
    await expect(button(page, 'Close file')).toBeVisible();
    await expect(output(page).first()).toHaveText('4, 4, 3');
    await expect(output(page).nth(1)).toHaveText('0, 0, 0 mm');
    await expect(page.locator('#inspect pre')).toHaveCount(0);
    const axial = button(page,'Axial view');
    await axial.press('ArrowRight');
    await axial.press('ArrowRight');
    await expect(output(page).first()).toHaveText('4, 2, 3');
    await expect(output(page).nth(1)).toHaveText('4, 0, 0 mm');
    await expect(output(page).last()).toHaveText('200');
    const size = (await axial.boundingBox())!;
    expect(size.width / size.height).toBeCloseTo(4/3,2);
    const value = await axial.locator('canvas').evaluate(c =>
      (c as HTMLCanvasElement).getContext('2d')!.getImageData(5,3,1,1).data[0]);
    expect(value).toBe(255);
    await button(page,'Show binary mask').click();
    await expect(output(page).last()).toHaveText('200');
    await expect(picker(page)).toHaveValue('');
    expect(await page.content()).not.toContain(name);
    expect(page.url()).toBe(url);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0,0,'']);
    expect((await context.storageState({indexedDB:true})).origins).toEqual([]);
    await button(page,'Close file').click();
    await expect(output(page).last()).toHaveText('97.69');
    await expect(button(page,'Show binary mask')).toHaveAttribute('aria-pressed','false');
    expect(logs.join('')).not.toContain(name);
    expect(requests).toEqual([]);
  });
}

test('truncated input fails quietly and can be replaced',async ({page}) => {
  await ready(page);
  await picker(page).setInputFiles({name:'secret.nii.gz', mimeType:'application/octet-stream', buffer:source('nii.gz').subarray(0,100)});
  await expect(page.getByRole('alert')).toContainText('Cannot read');
  await expect(output(page).last()).toHaveText('97.69');
  expect(await page.content()).not.toContain('secret');
  await picker(page).setInputFiles('tests/fixtures/marker.nii');
  await expect(button(page,'Close file')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('reject oversized files before reading their contents', async ({page}, testInfo) => {
  await ready(page);
  const path = testInfo.outputPath('large.nii');
  writeFileSync(path, '');
  truncateSync(path, 64 * 1024 * 1024 + 1);
  await picker(page).setInputFiles(path);
  await expect(page.getByRole('alert')).toHaveText('Choose a file of 64 MiB or less.');
  await expect(picker(page)).toHaveValue('');
  await expect(output(page).last()).toHaveText('97.69');
});
