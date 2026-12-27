import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const hasDatabase = Boolean(process.env.SUPABASE_SERVICE_KEY);

test.describe('páginas de busca sem banco', () => {
  test('nota fora da lista devolve 404', async ({ page }) => {
    const response = await page.goto('/onde-passo-com-nota/450');
    expect(response?.status()).toBe(404);
  });

  test('lista de espera renderiza, aponta para o MEC e não cita data de 2027', async ({ page }) => {
    await page.goto('/lista-de-espera-sisu');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Lista de espera do SISU');
    await expect(page.locator('a[href^="https://sisu.mec.gov.br"]').first()).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(/\d{2}\/\d{2}\/2027/);
  });

  for (const path of ['/lista-de-espera-sisu', '/onde-passo-com-nota']) {
    test(`${path} não tem violações de acessibilidade`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});

test.describe('páginas de busca com dados reais', () => {
  test.skip(!hasDatabase, 'requer o Supabase');

  test('página de curso', async ({ page }) => {
    await page.goto('/nota-de-corte-curso');
    const link = page.locator('main a[href^="/nota-de-corte-curso/"]').first();
    const href = await link.getAttribute('href');
    expect(href).toBeTruthy();
    await link.click();

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Nota de corte de');
    await expect(page.getByRole('columnheader', { name: 'Instituição' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /^Corte/ }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /Perguntas frequentes/ })).toBeVisible();
    await expect(page.getByText('Plataforma XTRI', { exact: false }).first()).toBeVisible();
    expect(await page.locator('main').innerText()).not.toContain('R$');

    const types = await page.locator('script[type="application/ld+json"]').evaluateAll(scripts =>
      scripts.map(script => (JSON.parse(script.textContent ?? '{}') as { '@type'?: string })['@type']),
    );
    expect(types).toContain('FAQPage');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`${href}$`));

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('onde passo com 700 pontos', async ({ page }) => {
    await page.goto('/onde-passo-com-nota/700');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Onde passo com 700 pontos no ENEM');
    await expect(
      page.locator('a[href^="/nota-de-corte-curso/"], a[href^="/nota-de-corte/"]').first(),
    ).toBeVisible();
    await expect(page.getByText('a média ponderada muda em cada oferta', { exact: false }).first()).toBeVisible();
  });
});
