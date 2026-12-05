import { expect, test } from './specbox/datos-propios.mjs';

test('abre dos', async ({ page }) => {
  await page.goto(new URL('../dos.html', import.meta.url).href);
  await expect(page.locator('#texto')).toHaveText('Hola, dos');
});
