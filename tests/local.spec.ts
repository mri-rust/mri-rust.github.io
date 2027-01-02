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
test.afterEach(async ({page}) => {
  expect(await page.pageErrors()).toEqual([]);
});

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

test('tilted grids keep native planes, full RAS coordinates and independent contrast offline', async ({page,context}) => {
  await ready(page);
  const requests: string[] = [];
  context.on('request', request => {
    if (!request.url().startsWith('blob:')) requests.push(request.url());
  });
  await context.setOffline(true);
  await picker(page).setInputFiles('tests/fixtures/tilted.nii');
  const k = button(page,'Native K view');
  await expect(k).toBeVisible();
  await expect(k.locator('.labels i')).toHaveText(['−i','+i','−j','+j']);
  await expect(button(page,'Native J view').locator('.labels i')).toHaveText(['−i','+i','−k','+k']);
  await expect(button(page,'Native I view').locator('.labels i')).toHaveText(['−j','+j','−k','+k']);
  await expect(button(page,'Axial view')).toHaveCount(0);
  await expect(output(page).nth(1)).toHaveText('6, 26, 13 mm');
  await k.press('ArrowUp');
  await k.press('ArrowUp');
  await expect(output(page)).toHaveText(['4, 2, 3','14, 20, 13 mm','200']);
  await button(page,'Native J view').press('ArrowRight');
  await button(page,'Native I view').press('ArrowDown');
  await expect(output(page).nth(1)).toHaveText('17, 24, 15 mm');
  await button(page,'Native I view').press('ArrowUp');
  await button(page,'Native J view').press('ArrowLeft');

  const pixel = () => k.locator('canvas').evaluate(canvas =>
    (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(4,2,1,1).data[0]);
  expect(await pixel()).toBe(255);
  const black = page.getByRole('spinbutton', {name:'Black'});
  const white = page.getByRole('spinbutton', {name:'White'});
  const apply = button(page,'Apply');
  await expect(white).toHaveValue('200');
  await black.fill('200');
  await expect(apply).toBeDisabled();
  await black.fill('');
  await expect(apply).toBeDisabled();
  await black.fill('0');
  await white.fill('1e39');
  await expect(apply).toBeDisabled();
  await white.fill('400');
  await apply.click();
  await expect.poll(pixel).toBe(128);
  await expect(output(page)).toHaveText(['4, 2, 3','14, 20, 13 mm','200']);
  await button(page,'Show binary mask').click();
  await expect(apply).toBeDisabled();
  await expect.poll(pixel).toBe(255);
  await button(page,'Show binary mask').click();
  await expect.poll(pixel).toBe(128);
  await button(page,'Auto').click();
  await expect.poll(pixel).toBe(255);
  await expect(white).toHaveValue('200');
  await black.fill('-25');
  await white.fill('875');
  await apply.click();
  await expect.poll(pixel).toBe(64);
  await button(page,'Reset viewer').click();
  await expect.poll(pixel).toBe(255);
  await expect(white).toHaveValue('200');
  await button(page,'Close file').click();
  await expect(white).toHaveCount(0);
  await expect(output(page).last()).toHaveText('97.69');
  expect(requests).toEqual([]);
});

test('small tilts retain off-axis terms and constant data supports a manual window', async ({page}) => {
  await ready(page);
  await picker(page).setInputFiles('tests/fixtures/constant.nii');
  const axial = button(page, 'Axial view');
  await expect(output(page)).toHaveText(['4, 4, 3','19.997, 20.003, 6 mm','-10']);
  const pixel = () => axial.locator('canvas').evaluate(c =>
    (c as HTMLCanvasElement).getContext('2d')!.getImageData(4,3,1,1).data[0]);
  await expect.poll(pixel).toBe(0);
  await expect(button(page, 'Apply')).toBeDisabled();
  await page.getByRole('spinbutton', {name:'Black'}).fill('-20');
  await page.getByRole('spinbutton', {name:'White'}).fill('0');
  await button(page, 'Apply').click();
  await expect.poll(pixel).toBe(128);
  await button(page, 'Auto').click();
  await expect.poll(pixel).toBe(0);
});

test('shear and missing transforms do not acquire anatomical labels', async ({page}) => {
  await ready(page);
  for (const name of ['sheared', 'uncoded']) {
    await picker(page).setInputFiles('tests/fixtures/' + name + '.nii');
    await expect(page.getByRole('alert')).toContainText('valid qform or sform');
    await expect(button(page,'Close file')).toHaveCount(0);
    await expect(output(page).last()).toHaveText('97.69');
  }
});

const timeline = (page: Page) => page.getByRole('group', {name:'Series playback'});
const frame = (page: Page) => page.getByRole('slider', {name:'Frame', exact:true});
async function pauseClock(page: Page) {
  await page.clock.install({time: new Date('2026-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T00:00:10Z'));
}

test('4D offline playback keeps all views, the scaled signal and the time offset in sync', async ({page,context}) => {
  await ready(page);
  const requests: string[] = [];
  context.on('request', req => { if (!req.url().startsWith('blob:')) requests.push(req.url()); });
  await context.setOffline(true);
  await picker(page).setInputFiles('tests/fixtures/timed.nii.gz');
  await expect(timeline(page)).toContainText('Time -0.125 s');
  await expect(timeline(page)).toContainText('0.25 s per frame');
  await expect(timeline(page)).not.toContainText('Preview');
  await expect(page.locator('#inspect pre')).toHaveCount(0);
  await expect(output(page)).toHaveText(['4, 4, 3','0, 0, 0 mm','0']);
  const pixels = () => page.locator('#viewer canvas').evaluateAll(elements =>
    elements.map(c => (c as HTMLCanvasElement).getContext('2d')!.getImageData(0,0,1,1).data[0]));
  expect(await pixels()).toEqual([0,0,0]);
  await button(page,'Axial view').press('ArrowRight');
  await button(page,'Next frame').click();
  await expect(output(page)).toHaveText(['4, 3, 3','2, 0, 0 mm','50']);
  await expect(timeline(page)).toContainText('Time 0.125 s');
  expect(await pixels()).toEqual([128,128,128]);
  await page.getByRole('spinbutton',{name:'White'}).fill('200');
  await button(page,'Apply').click();
  await expect.poll(pixels).toEqual([64,64,64]);
  await button(page,'Show binary mask').click();
  expect(await pixels()).toEqual([255,255,255]);
  await button(page,'Show binary mask').click();
  await frame(page).fill('2');
  await expect(button(page,'Next frame')).toBeDisabled();
  expect(await pixels()).toEqual([128,128,128]);
  await expect(output(page).last()).toHaveText('100');
  await pauseClock(page);
  await button(page,'Play').click();
  await page.clock.runFor(249);
  await expect(frame(page)).toHaveValue('2');
  await page.clock.runFor(1);
  await expect(frame(page)).toHaveValue('0');
  await expect(button(page,'Previous frame')).toBeDisabled();
  await page.clock.runFor(250);
  await expect(frame(page)).toHaveValue('1');
  await button(page,'Pause').click();
  await page.clock.runFor(500);
  await expect(frame(page)).toHaveValue('1');
  await button(page,'Play').click();
  await frame(page).press('ArrowRight');
  await expect(button(page,'Play')).toBeVisible();
  await expect(frame(page)).toHaveValue('2');
  await button(page,'Play').click();
  await button(page,'Reset viewer').click();
  await page.clock.runFor(250);
  await expect(frame(page)).toHaveValue('0');
  await expect(button(page,'Play')).toBeVisible();
  await expect(output(page)).toHaveText(['4, 4, 3','0, 0, 0 mm','0']);
  await button(page,'Play').click();
  await button(page,'Close file').click();
  await page.clock.runFor(500);
  await expect(timeline(page)).toHaveCount(0);
  await expect(output(page).last()).toHaveText('97.69');
  expect(requests).toEqual([]);
});

test('unknown units use a labelled preview rate without invented timestamps', async ({page}) => {
  await ready(page);
  await picker(page).setInputFiles('tests/fixtures/untimed.nii');
  await expect(timeline(page)).toContainText('Timing unavailable');
  await expect(timeline(page)).toContainText('Preview · 2 fps');
  await expect(timeline(page)).not.toContainText('Time ');
  await pauseClock(page);
  await button(page,'Play').click();
  await page.clock.runFor(499);
  await expect(frame(page)).toHaveValue('0');
  await page.clock.runFor(1);
  await expect(frame(page)).toHaveValue('1');
  await button(page,'Previous frame').click();
  await expect(frame(page)).toHaveValue('0');
  await expect(button(page,'Play')).toBeVisible();
});

test('the offline 4D demo matches the CLI moving marker on a narrow screen', async ({page,context}) => {
  await page.setViewportSize({width:320,height:720});
  await ready(page);
  await context.setOffline(true);
  await button(page,'Try 4D demo').click();
  await expect(frame(page)).toHaveValue('0');
  await expect(timeline(page)).toContainText('Frame 0 / 15');
  const example = page.locator('#inspect pre');
  await expect(example).toContainText('mri fake --moving --frames 16 --seed 42');
  await page.getByRole('slider',{name:'Sagittal slice'}).fill('16');
  await expect(output(page)).toHaveText(['16, 32, 16','16, 32, 16 mm','200']);
  await frame(page).fill('8');
  await expect(output(page).last()).not.toHaveText('200');
  await page.getByRole('slider',{name:'Sagittal slice'}).fill('47');
  await expect(output(page)).toHaveText(['47, 32, 16','47, 32, 16 mm','200']);
  await expect(example).toContainText('--voxel 47 32 16');
  await expect(example).toContainText(/mri preview moving\.nii\.gz\s+\\\s+--frame 8 --slice 16 --window 0 200/);
  await expect(example).toContainText('--frame 8 --slice 16');
  await expect(example).toContainText('mri temporal moving.nii.gz sd.nii.gz --stat std-dev');
  await expect(example).toContainText('mri preview sd.nii.gz --slice 16');
  await page.getByRole('slider',{name:'Axial slice'}).fill('15');
  await expect(example).toContainText('mri preview sd.nii.gz --slice 15');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await button(page,'Close demo').click();
  await expect(output(page).last()).toHaveText('97.69');
  await expect(example).not.toContainText('--moving');
});

const signal = (page: Page) => page.getByRole('group',{name:'Voxel signal', exact:true});
const plot = (page: Page) => page.getByRole('slider',{name:'Signal frame', exact:true});

test('the signal graph seeks, pauses playback and retains full-range statistics offline', async ({page,context}) => {
  await ready(page);
  const requests: string[] = [];
  context.on('request', req => { if (!req.url().startsWith('blob:')) requests.push(req.url()); });
  await context.setOffline(true);
  await picker(page).setInputFiles('tests/fixtures/timed.nii.gz');
  await expect(signal(page).locator('.stats b')).toHaveText(['50','40.82483','1.224745']);
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 0, intensity 0');
  const points = plot(page).locator('polyline');
  await expect(points).toHaveAttribute('points','0,90 500,50 1000,10');
  await pauseClock(page);
  await button(page,'Play').click();
  await page.clock.runFor(250);
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 1, intensity 50');
  const box = (await plot(page).boundingBox())!;
  await plot(page).click({position:{x:box.width - 2, y:box.height / 2}});
  await expect(frame(page)).toHaveValue('2');
  await expect(button(page,'Play')).toBeVisible();
  await expect(output(page).last()).toHaveText('100');
  await expect(timeline(page)).toContainText('Time 0.375 s');
  await plot(page).press('Home');
  await plot(page).press('ArrowRight');
  await expect(frame(page)).toHaveValue('1');
  await page.getByRole('spinbutton',{name:'White'}).fill('30');
  await button(page,'Apply').click();
  await expect(button(page,'Apply')).toBeEnabled();
  await button(page,'Show binary mask').click();
  await expect(points).toHaveAttribute('points','0,90 500,50 1000,10');
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 1, intensity 50');
  await button(page,'Close file').click();
  await expect(signal(page)).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('a long trace preserves spikes, signed values and individual frame selection', async ({page}) => {
  await ready(page);
  await picker(page).setInputFiles('tests/fixtures/signal.nii.gz');
  await expect(plot(page)).toHaveAttribute('aria-valuemax','32766');
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 0, intensity -12');
  const line = plot(page).locator('polyline');
  const vertices = await line.evaluate(node => Array.from((node as SVGPolylineElement).points, p => [p.x,p.y]));
  expect(vertices.length).toBeLessThanOrEqual(2050);
  const extrema = vertices.filter(([,y]) => y === 10 || y === 90);
  expect(extrema.map(([,y]) => y)).toEqual([10,90]);
  expect(extrema.map(([x]) => Math.round(x * 32766 / 1000))).toEqual([1000,1001]);
  await expect(signal(page).locator('.stats b')).toHaveText(['0.0005188147','0.6389412','0.0008119913']);
  await button(page,'Play').click();
  await button(page,'Max 80, jump to frame 1000').click();
  await expect(button(page,'Play')).toBeVisible();
  await expect(frame(page)).toHaveValue('1000');
  await expect(output(page).last()).toHaveText('80');
  await button(page,'Min -80, jump to frame 1001').click();
  await expect(output(page).last()).toHaveText('-80');
  await plot(page).press('ArrowRight');
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 1002, intensity 17');
  await expect(output(page).last()).toHaveText('17');
  await plot(page).press('End');
  await expect(frame(page)).toHaveValue('32766');
  await expect(output(page).last()).toHaveText('12');
  await button(page,'Axial view').press('ArrowLeft');
  await expect(signal(page).locator('.stats b')).toHaveText(['-9.5','0','undefined']);
  await expect(signal(page).getByRole('button')).toHaveCount(0);
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 32766, intensity -9.5');
  expect(await line.evaluate(node => Array.from((node as SVGPolylineElement).points).every(p => p.y === 50))).toBe(true);
  await expect(timeline(page)).toContainText('Timing unavailable');
  await button(page,'Reset viewer').click();
  await expect(plot(page)).toHaveAttribute('aria-valuetext','Frame 0, intensity -12');
});

test('tap a signal peak on a small display and preserve the selected voxel', async ({browser}) => {
  const page = await browser.newPage({viewport:{width:320,height:720}, hasTouch:true});
  try {
    await ready(page);
    await button(page,'Try 4D demo').click();
    await page.getByRole('slider',{name:'Sagittal slice'}).fill('47');
    await expect(signal(page).locator('.stats b')).toHaveText(['104.8238','24.57438','4.265574']);
    const bounds = (await plot(page).boundingBox())!;
    await plot(page).tap({position:{x:bounds.width * 8/15, y:20}});
    await expect(output(page)).toHaveText(['47, 32, 16','47, 32, 16 mm','200']);
    await expect(frame(page)).toHaveValue('8');
    await expect(page.locator('#inspect pre')).toContainText('--frame 8 --slice 16');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect(await page.pageErrors()).toEqual([]);
  } finally { await page.close(); }
});

const roi = (page: Page) => page.getByRole('group',{name:'Region of interest'});
for (const [file,view,expected,volume] of [
  ['marker','Axial',[37.5,25,37.5,25],'108'],
  ['tilted','Native K',[50,25,25,37.5],'600']
] as const) {
  test('measure a fixed 3D box on the ' + view + ' grid offline', async ({page,context}) => {
    await ready(page);
    const requests: string[] = [];
    context.on('request', req => { if (!req.url().startsWith('blob:')) requests.push(req.url()); });
    await context.setOffline(true);
    await picker(page).setInputFiles('tests/fixtures/' + file + '.nii');
    await expect(button(page,'Close file')).toBeVisible();
    await button(page,'Start region').click();
    const plane = button(page,view+' view');
    const sliders = page.locator('#viewer .planes input[type=range]');
    await sliders.nth(0).fill('2');
    await sliders.nth(1).fill(file === 'marker' ? '5' : '2');
    await sliders.nth(2).fill(file === 'marker' ? '2' : '5');
    await expect(output(page).first()).toHaveText('5, 2, 2');
    await expect(page.locator('.plane .region.draft')).toHaveCount(3);
    await button(page,'Measure').click();
    await expect(roi(page).locator('b')).toHaveText(['12',volume,'82.24895']);
    const outline = plane.locator('.region');
    const box = await outline.evaluate(e => {
      const {left,top,width,height} = (e as HTMLElement).style;
      return [left,top,width,height].map(parseFloat);
    });
    expect(box).toEqual(expected);
    await button(page,'Zoom 2×').click();
    expect(await outline.evaluate(e => parseFloat((e as HTMLElement).style.width))).toBe(expected[2]*2);
    await plane.press('PageDown');
    await expect(outline).toHaveCount(0);
    await plane.press('PageUp');
    await expect(outline).toHaveCount(1);
    await button(page,'Show binary mask').click();
    await expect(roi(page).locator('b')).toHaveText(['12',volume,'82.24895']);
    await expect(page.locator('#inspect pre')).toHaveCount(0);
    await button(page,'Close file').click();
    await expect(page.locator('.plane .region')).toHaveCount(0);
    await expect(page.locator('#inspect pre')).not.toContainText('mri roi');
    expect(requests).toEqual([]);
  });
}

test('the 4D region mean follows playback and matches the CLI independently of the crosshair', async ({page,context}) => {
  await ready(page);
  await context.setOffline(true);
  await button(page,'Try 4D demo').click();
  await expect(frame(page)).toBeVisible();
  await button(page,'Start region').click();
  for (const [name,value] of [['Axial','14'],['Coronal','30'],['Sagittal','30']]) {
    await page.getByRole('slider',{name:name+' slice'}).fill(value);
  }
  await button(page,'Measure').click();
  await expect(roi(page).locator('b')).toHaveText(['27','27','98.0912']);
  const average = page.getByRole('group',{name:'Region mean signal'});
  await expect(average.locator('.stats b')).toHaveText(['115.0526','32.56023','3.533532']);
  await expect(page.locator('#inspect pre')).toContainText('mri roi moving.nii.gz --from 32 32 16 --to 30 30 14');
  await button(page,'Max 196.177, jump to frame 4').click();
  await expect(frame(page)).toHaveValue('4');
  await expect(roi(page).locator('b').last()).toHaveText('196.177');
  await button(page,'Axial view').press('ArrowLeft');
  await expect(average.locator('.stats b')).toHaveText(['115.0526','32.56023','3.533532']);
  await button(page,'Clear region').click();
  await expect(signal(page)).toBeVisible();
  await expect(page.locator('#inspect pre')).not.toContainText('mri roi');
  await button(page,'Start region').click();
  await button(page,'Reset viewer').click();
  await expect(button(page,'Start region')).toBeVisible();
  await expect(page.locator('.region')).toHaveCount(0);
});

test('a single-voxel box on the static demo uses full precision and clears on reset', async ({page}) => {
  await ready(page);
  await button(page,'Start region').click();
  await button(page,'Measure').click();
  await expect(roi(page).locator('b').first()).toHaveText('1');
  await expect(roi(page).locator('b').nth(1)).toHaveText('1');
  expect(Number(await roi(page).locator('b').last().innerText())).toBeCloseTo(97.69,2);
  await expect(page.locator('#inspect pre')).toContainText('mri roi scan.nii.gz --from 64 64 20 --to 64 64 20');
  await button(page,'Reset viewer').click();
  await expect(roi(page).locator('b')).toHaveCount(0);
});
