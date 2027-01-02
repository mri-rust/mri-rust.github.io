import { expect, test, type Page } from '@playwright/test';

const view = (page: Page, name: string) => page.getByRole('button', { name: name + ' view', exact: true });
const slider = (page: Page, name: string) => page.getByRole('slider', { name: name + ' slice' });

async function selection(page: Page, xyz: number[], intensity?: string) {
  const output = page.locator('#viewer output b');
  await expect(output.nth(0)).toHaveText(xyz.join(', '));
  await expect(output.nth(1)).toHaveText(xyz.join(', ') + ' mm');
  if (intensity) await expect(output.nth(2)).toHaveText(intensity);
  for (const [axis, name] of ['Sagittal', 'Coronal', 'Axial'].entries()) {
    await expect(slider(page, name)).toHaveValue(String(xyz[axis]));
  }
}

async function pixel(page: Page, name: string, x: number, y: number) {
  return view(page,name).locator('canvas').evaluate((canvas, [x,y]) =>
    (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(x,y,1,1).data[0], [x,y]);
}

test('all three planes show the same voxel with upward Y or Z', async ({ page }) => {
  await page.goto('/');
  await selection(page,[64,64,20],'97.69');
  const axial = view(page,'Axial');
  const bounds = (await axial.boundingBox())!;
  await axial.click({ position: { x: bounds.width * 32.5 / 128, y: bounds.height * 31.5 / 128 } });
  await selection(page,[32,96,20],'67.85');
  const example = page.locator('#inspect pre');
  await expect(example).toContainText('mri coords scan.nii.gz --voxel 32 96 20');
  await expect(example).toContainText('mri batch scan.nii.gz smooth.nii.gz');
  await expect(example).toContainText('mri preview scan.nii.gz --slice 20 --window 0 100');
  await expect(example).toContainText('--world-mm 32 96 20 --pixel-mm 0.5');
  await expect(example).toContainText('--plane coronal --slice 96');
  await expect(example).toContainText('--plane sagittal --slice 32');
  expect(await pixel(page,'Axial',32,31)).toBe(173);
  expect(await pixel(page,'Coronal',32,20)).toBe(173);
  expect(await pixel(page,'Sagittal',96,20)).toBe(173);
  await page.getByRole('button',{name:'Show binary mask'}).click();
  await expect(example).toContainText('mri snapshot mask.nii.gz axial.png');
  await expect(example).toContainText('mri preview mask.nii.gz --slice 20 --window 0 1');
  await expect(example).toContainText('--slice 20 --window 0 1');
  expect(await pixel(page,'Coronal',32,20)).toBe(255);
  expect(await pixel(page,'Axial',0,0)).toBe(0);
  await selection(page,[32,96,20],'67.85');
  await view(page,'Coronal').press('ArrowUp');
  await view(page,'Sagittal').press('ArrowRight');
  await axial.press('PageDown');
  await selection(page,[32,97,20]);
  await axial.press('Enter');
  await selection(page,[64,64,20]);
});

test('dragging a magnified crosshair keeps the crop steady until release', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Zoom 2×' }).click();
  const axial = view(page, 'Axial');
  const rect = (await axial.boundingBox())!;
  const canvas = axial.locator('canvas');
  const before = (await canvas.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.75, rect.y + rect.height * 0.25, { steps: 4 });
  await selection(page,[80,80,20]);
  expect((await canvas.boundingBox())!.x).toBeCloseTo(before.x, 1);
  await page.mouse.up();
  await expect.poll(async () => (await canvas.boundingBox())!.x).toBeLessThan(before.x);
});

test('sliders, arrows and zoom stay inside the first and last voxels', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Axial','Coronal','Sagittal']) await slider(page,name).press('Home');
  await view(page,'Sagittal').press('ArrowDown');
  await view(page,'Axial').press('ArrowLeft');
  await selection(page,[0,0,0],'2.27');
  await page.getByRole('button',{name:'Zoom 4×'}).click();
  const axial = view(page,'Axial');
  const rect = (await axial.boundingBox())!;
  const enlarged = (await axial.locator('canvas').boundingBox())!;
  expect(enlarged.width / rect.width).toBeCloseTo(4, 3);
  await axial.click({position:{x:rect.width*0.51,y:rect.height*0.49}});
  await selection(page,[16,16,0]);
  for (const name of ['Axial','Coronal','Sagittal']) await slider(page,name).press('End');
  await view(page,'Coronal').press('ArrowUp');
  await axial.press('PageUp');
  await selection(page,[127,127,40],'3.23');
  await page.getByRole('button',{name:'Reset viewer'}).click();
  await selection(page,[64,64,20],'97.69');
  await expect(page.getByRole('button',{name:'Zoom 1×'})).toHaveAttribute('aria-pressed','true');
});

test('a short fixture disables controls and can be retried', async ({ page }) => {
  await page.route('**/phantom.bin',route => route.fulfill({body:'bad'}), {times:1});
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText('Preview unavailable');
  await expect(page.getByRole('button',{name:'Show binary mask'})).toBeDisabled();
  await page.getByRole('button',{name:'Retry'}).click();
  await selection(page,[64,64,20],'97.69');
});

test.describe('small touch screen', () => {
  test.use({ viewport:{width:320,height:700}, hasTouch:true });
  test('does not overflow and accepts taps in a secondary plane', async ({page}) => {
    await page.goto('/');
    await selection(page,[64,64,20]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const coronal = view(page,'Coronal');
    await coronal.scrollIntoViewIfNeeded();
    const box = (await coronal.boundingBox())!;
    await coronal.tap({position:{x:box.width*0.75,y:box.height*0.25}});
    const point = (await page.locator('#viewer output b').first().innerText()).split(', ').map(Number);
    expect(point[0]).toBeGreaterThan(90);
    expect(point[1]).toBe(64);
    expect(point[2]).toBeGreaterThan(28);
  });
});

test('FLAIR compares the synthetic fluid null with a fixed reference offline', async ({page, context}) => {
  await page.goto('/#flair');
  const panel = page.locator('#flair');
  const slider = panel.getByRole('slider',{name:'Inversion time (TI)'});
  const fluid = panel.locator('.values b').first();
  const pixel = (index: number) => panel.locator('canvas').nth(index).evaluate(canvas =>
    (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(73,63,1,1).data[0]);
  await expect(slider).toHaveAttribute('aria-valuetext','2371.76 milliseconds');
  await expect(fluid).toHaveText('0.0000');
  expect(await pixel(0)).toBe(219);
  expect(await pixel(1)).toBe(0);
  await context.setOffline(true);
  await slider.fill('1000');
  await expect(fluid).toHaveText('0.4301');
  await expect(panel.locator('pre')).toContainText('mri fake --flair --ti-ms 1000');
  expect(await pixel(1)).toBe(219);
  await slider.press('End');
  await expect(slider).toHaveValue('4000');
  expect(await pixel(1)).toBeGreaterThan(0);
  await panel.getByRole('button',{name:'Null fluid'}).click();
  await expect(fluid).toHaveText('0.0000');
  await expect(panel.locator('pre')).not.toContainText('--ti-ms');
  expect(await pixel(0)).toBe(219);
  expect(await pixel(1)).toBe(0);
});

test('partial inversion holds the exact TI until the user recalculates the fluid null', async ({page, context}) => {
  await page.setViewportSize({width:375,height:820});
  await page.goto('/#flair');
  const panel = page.locator('#flair');
  const factor = panel.getByRole('slider', {name:'Inversion factor'});
  const delay = panel.getByRole('slider',{name:'Inversion time (TI)'});
  const value = panel.locator('.chart b');
  const magnitude = panel.locator('.values b').first();
  const curves = panel.locator('polyline');
  const code = panel.locator('pre');
  await expect(curves).toHaveCount(1);
  const perfect = await curves.getAttribute('points');
  await context.setOffline(true);
  await factor.fill('80');
  await expect(factor).toHaveAttribute('aria-valuetext','0.80');
  await expect(delay).toHaveAttribute('aria-valuetext','2371.76 milliseconds');
  await expect(value).toHaveText('0.0851');
  await expect(magnitude).toHaveText('0.0851');
  await expect(panel.getByRole('img',{name:'Signed fluid signal crosses zero at 2027.34 milliseconds'})).toBeVisible();
  await expect(curves).toHaveCount(2);
  expect(await curves.first().getAttribute('points')).toBe(perfect);
  expect(await curves.last().getAttribute('points')).not.toBe(perfect);
  await expect(code).toContainText('--inversion-factor 0.8');
  await expect(code).toContainText('--ti-ms 2371.762');
  await panel.getByRole('button',{name:'Null fluid'}).click();
  await expect(delay).toHaveAttribute('aria-valuetext','2027.34 milliseconds');
  await expect(value).toHaveText('0.0000');
  await expect(code).not.toContainText('--ti-ms');
  await expect(code).toContainText('--inversion-factor 0.8');
  await delay.press('Home');
  await expect(value).toHaveText('-0.4796');
  await expect(magnitude).toHaveText('0.4796');
  await factor.press('Home');
  await expect(factor).toHaveAttribute('aria-valuetext','0.50');
  await panel.getByRole('button',{name:'Reset model'}).click();
  await expect(factor).toHaveAttribute('aria-valuetext','1.00');
  await expect(delay).toHaveAttribute('aria-valuetext','2371.76 milliseconds');
  await expect(curves).toHaveCount(1);
  await expect(code).not.toContainText('--inversion-factor');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('each synthetic delay can be tested offline without losing the manual split', async ({page,context}) => {
  await page.setViewportSize({width:375,height:820});
  await page.goto('/#flair');
  const section = page.locator('#flair');
  const table = section.getByRole('group',{name:'Phantom comparison'});
  const toggle = table.getByRole('checkbox',{name:'Test each delay in turn'});
  const manual = table.getByRole('checkbox',{name:'Hold out 500 ms',exact:true});
  await expect(manual).toBeVisible();
  await context.setOffline(true);
  await manual.check();
  await toggle.check();
  await expect(manual).toHaveCount(0);
  await section.getByRole('slider',{name:'Inversion factor'}).fill('80');
  await expect(table.locator('.metrics b')).toHaveText(['-0.04','0.18','0.23']);
  await expect(table.locator('tbody tr').first().locator('td')).toHaveText(['1000.70','480','479.92','0.08']);
  await table.locator('summary').click();
  await expect(table.locator('code')).toContainText('--leave-one-ti-out');
  await expect(table.locator('code')).not.toContainText('--hold-out-ms');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await toggle.uncheck();
  await expect(manual).toBeChecked();
  await expect(table.locator('code')).toContainText('--hold-out-ms 500,1500,2000,3000');
  await toggle.check();
  await section.getByRole('button',{name:'Reset model'}).click();
  await expect(toggle).not.toBeChecked();
  await expect(manual).not.toBeChecked();
});

test('synthetic held-out measurements use the CLI scale fit and stay offline', async ({page,context}) => {
  await page.setViewportSize({width:375,height:820});
  await page.goto('/#flair');
  const section = page.locator('#flair');
  const table = section.getByRole('group',{name:'Phantom comparison'});
  const metrics = table.locator('.metrics b');
  const check = (ti:number) => table.getByRole('checkbox',{name:'Hold out '+ti+' ms',exact:true});
  await expect(table.locator('tbody tr')).toHaveCount(8);
  await expect(metrics.last()).toHaveText('82.62');
  await context.setOffline(true);
  await section.getByRole('slider',{name:'Inversion factor'}).fill('80');
  await expect(metrics).toHaveText(['1000.80','0.14','0.29']);
  await expect(table.locator('tbody tr').nth(3).locator('td').last()).toHaveText('-0.08');
  await table.locator('summary').click();
  await expect(table.locator('code')).toContainText('--hold-out-ms 1500,2000,3000');
  await expect(table.locator('code')).toContainText('--inversion-factor 0.8');
  const href = await table.locator('a[download]').getAttribute('href');
  expect(decodeURIComponent(href!.split(',')[1])).toBe('500\t480\n1000\t302\n1500\t145\n2000\t7\n2500\t115\n3000\t223\n3500\t318\n4000\t402\n');
  await check(500).check();
  await expect(metrics.last()).toHaveText('0.25');
  await expect(table.locator('code')).toContainText('--hold-out-ms 500,1500,2000,3000');
  for (const t of [1000,2500,3500]) await check(t).check();
  await expect(check(4000)).toBeDisabled();
  for (const t of [500,1000,1500,2000,2500,3000]) await check(t).uncheck();
  await expect(check(3500)).toBeDisabled();
  await expect(table.locator('code')).toContainText('--hold-out-ms 3500');
  await section.getByRole('button',{name:'Reset model'}).click();
  await expect(table.locator('code')).toContainText('--hold-out-ms 1500,2000,3000');
  await expect(metrics.last()).toHaveText('82.62');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
