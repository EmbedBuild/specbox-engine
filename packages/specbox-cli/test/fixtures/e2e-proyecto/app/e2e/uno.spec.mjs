import { expect, test } from './specbox/datos-propios.mjs';

test('abre uno', async ({ page }) => {
  await page.goto(new URL('../uno.html', import.meta.url).href);
  await expect(page.locator('#texto')).toHaveText('Hola, uno');
});
