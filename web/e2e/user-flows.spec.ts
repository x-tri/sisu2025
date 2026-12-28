import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  BROAD_CUTOFF,
  installApiMocks,
  L1_CUTOFF,
  L1_MODALITY_NAME,
} from './fixtures/api';
import { enterValidScores, selectVerifiedL1Course } from './fixtures/flows';

test('resolve Medicina/UFGD 2026 por ID de L1 sem substituir Ampla', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);

  const comparison = page.getByRole('region', { name: 'Resumo da comparação' });
  await expect(comparison).toContainText(L1_CUTOFF.toFixed(2).replace('.', ','));
  await expect(comparison).not.toContainText(BROAD_CUTOFF.toFixed(2).replace('.', ','));
  await expect(comparison).toContainText('SISU 2026');
  const trustPanel = page.getByRole('region', { name: 'Origem desta referência' });
  await expect(trustPanel.getByText(L1_MODALITY_NAME, { exact: true })).toBeVisible();
});

test('mantém somente os filtros de localização após as notas do hero', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  await expect(page.locator('#main-course-search')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Top cursos procurados' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Estado' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Cidade' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Instituição' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Curso' })).toBeVisible();
});

test('mantém os destinos do ecossistema XTRI acessíveis sem abrir menus', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Conheça a XTRI' })).toHaveAttribute(
    'href',
    'https://xtri.online',
  );
  await expect(page.getByRole('link', { name: 'Para escolas Ranking ENEM' })).toHaveAttribute(
    'href',
    'https://rankingenem.com',
  );
  await expect(page.getByRole('link', { name: 'Acompanhe conteúdos @xandaoxtri' })).toHaveAttribute(
    'href',
    'https://instagram.com/xandaoxtri',
  );
});

test('leva do plano direto para os filtros com um clique', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);

  await page.getByRole('button', { name: 'Curso, universidade ou cidade' }).click();

  await expect(page.getByRole('combobox', { name: 'Estado' })).toBeFocused();
});

test('recupera a cobertura após resposta 500 e retry', async ({ page }) => {
  const mockState = await installApiMocks(page, { holdCoverageFailure: true });
  await page.goto('/');

  const alert = page.getByRole('alert').filter({ hasText: 'Falha simulada de cobertura.' });
  await expect(alert).toBeVisible();
  mockState.releaseCoverage();
  await alert.getByRole('button', { name: 'Tentar novamente' }).click();

  await expect(alert).toHaveCount(0);
  const coverage = page.getByRole('region', { name: 'Cobertura medida da base' });
  await expect(coverage).toContainText('1 ofertas');
  await expect(coverage).toContainText('1 instituições');
  await expect(coverage).toContainText('1 UFs');
  expect(mockState.coverageAttempts()).toBeGreaterThanOrEqual(2);
});

test('aborta cobertura lenta por timeout e permite retry', async ({ page }) => {
  const mockState = await installApiMocks(page, { coverageTimeoutFailures: 1 });
  await page.goto('/');

  const alert = page.getByRole('alert').filter({
    hasText: 'A consulta excedeu o tempo limite. Tente novamente.',
  });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await alert.getByRole('button', { name: 'Tentar novamente' }).click();

  await expect(alert).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Cobertura medida da base' })).toContainText('1');
  expect(mockState.coverageAttempts()).toBe(2);
});

test('mantém o catálogo paginado como fonte dos resultados', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  const cards = page.locator('a[href*="courseCode"]');
  await expect(cards).toHaveCount(1);
  await expect(page.locator('#state-filter')).toBeVisible();
});

test('não tem violações Axe serious/critical no fluxo verificado', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);
  await enterValidScores(page);

  const scan = await new AxeBuilder({ page }).analyze();
  const blockingViolations = scan.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );

  expect(
    blockingViolations,
    blockingViolations
      .map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`)
      .join('\n'),
  ).toEqual([]);
});

test('fecha o Radar verificado com Escape e devolve o foco', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);
  await enterValidScores(page);

  const openRadar = page.getByRole('button', { name: 'Radar de ofertas' });
  await expect(openRadar).toBeEnabled();
  await openRadar.click();

  const dialog = page.getByRole('dialog', { name: /Radar de ofertas — Medicina/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Edição 2026');
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveCount(0);
  await expect(openRadar).toBeFocused();
});

test('fecha Minhas notas com Escape e devolve o foco', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);

  const openScores = page.getByRole('button', { name: 'Adicionar minhas notas' });
  await openScores.click();
  const dialog = page.getByRole('dialog', { name: 'Minhas notas' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveCount(0);
  await expect(openScores).toBeFocused();
});

test('mantém o foco no campo enquanto a nota é digitada', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  const languages = page.locator('#hero-score-linguagens');
  await languages.focus();
  await page.keyboard.type('690', { delay: 25 });

  await expect(languages).toBeFocused();
  await expect(languages).toHaveValue('690');
});

test('aplica as notas pelo hero e mantém os valores no modal', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  await page.locator('#hero-score-linguagens').fill('710');
  await page.locator('#hero-score-humanas').fill('720');
  await page.locator('#hero-score-natureza').fill('730');
  await page.locator('#hero-score-matematica').fill('740');
  await page.locator('#hero-score-redacao').fill('750');
  await page.getByRole('button', { name: /(Aplicar|Atualizar) notas/ }).click();

  await expect(page.getByText('Notas salvas. Sua nota ponderada aparece em cada curso abaixo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Minhas Notas' })).toHaveCount(0);
  await selectVerifiedL1Course(page);
  await page.getByRole('button', { name: 'Ajustar minhas notas' }).click();
  await expect(page.getByLabel('Linguagens', { exact: true })).toHaveValue('710');
  await expect(page.getByLabel('Redação', { exact: true })).toHaveValue('750');
});

test('mostra a nota ponderada no card assim que as notas são aplicadas', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  const card = page.locator('[class*="resultsGrid"] a[href="/?courseCode=12345"]');
  await expect(card).toBeVisible();
  await expect(card.getByText('Sua nota ponderada')).toHaveCount(0);

  await page.locator('#hero-score-linguagens').fill('700');
  await page.locator('#hero-score-humanas').fill('700');
  await page.locator('#hero-score-natureza').fill('700');
  await page.locator('#hero-score-matematica').fill('700');
  await page.locator('#hero-score-redacao').fill('800');
  await page.getByRole('button', { name: /(Aplicar|Atualizar) notas/ }).click();

  await expect(card.getByText('Sua nota ponderada')).toBeVisible();
  await expect(card).toContainText('712,50');
  await expect(card).toContainText('88,96 abaixo da referência');
});

test('calcula a diferença automaticamente ao preencher as cinco notas, mesmo sem clicar', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  const card = page.locator('[class*="resultsGrid"] a[href="/?courseCode=12345"]');
  await expect(card).toBeVisible();
  await expect(card.getByText('Sua nota ponderada')).toHaveCount(0);

  await page.locator('#hero-score-linguagens').fill('700');
  await page.locator('#hero-score-humanas').fill('700');
  await page.locator('#hero-score-natureza').fill('700');
  await page.locator('#hero-score-matematica').fill('700');
  await page.locator('#hero-score-redacao').fill('800');
  // Sem clicar em nenhum botão: o efeito deve aplicar as notas sozinho.
  await expect(card.getByText('Sua nota ponderada')).toBeVisible({ timeout: 5000 });
  await expect(card).toContainText('712,50');
  await expect(card).toContainText('88,96 abaixo da referência');
});

test('mostra onde está mais perto de passar e filtra pelos cursos onde passaria', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');

  await page.locator('#hero-score-linguagens').fill('700');
  await page.locator('#hero-score-humanas').fill('700');
  await page.locator('#hero-score-natureza').fill('700');
  await page.locator('#hero-score-matematica').fill('700');
  await page.locator('#hero-score-redacao').fill('800');

  // Painel "mais perto de passar" aparece com a diferença até a referência.
  await expect(
    page.getByRole('heading', { name: 'Onde você está mais perto de passar' }),
  ).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('88,96 pontos abaixo')).toBeVisible();
  await expect(page.getByText(/corte 801,46/)).toBeVisible();

  // Filtro ligado esconde a Medicina, pois a nota ponderada fica abaixo da referência.
  const toggle = page.getByRole('button', { name: 'Mostrar só onde eu passaria' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.getByText('Nenhuma oferta onde você passaria')).toBeVisible();
  await expect(page.locator('[class*="resultsGrid"] a[href="/?courseCode=12345"]')).toHaveCount(0);

  // Voltar a mostrar todas as ofertas.
  await page.getByRole('button', { name: 'Mostrar todas as ofertas' }).click();
  await expect(page.locator('[class*="resultsGrid"] a[href="/?courseCode=12345"]')).toBeVisible();
});

test('ativa as abas principais e carrega estatísticas e ofertas próximas inline', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);
  await enterValidScores(page);

  const tablist = page.getByRole('tablist', { name: 'Seções da oferta' });
  const yearsTab = tablist.getByRole('tab', { name: 'Plano de pontos' });
  const statisticsTab = tablist.getByRole('tab', { name: 'Estatísticas' });
  const nearbyTab = tablist.getByRole('tab', { name: 'Ofertas próximas' });

  await expect(yearsTab).toHaveAttribute('aria-selected', 'true');
  await yearsTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(statisticsTab).toBeFocused();
  await expect(statisticsTab).toHaveAttribute('aria-selected', 'true');

  const statisticsPanel = page.getByRole('tabpanel', { name: 'Estatísticas' });
  await expect(statisticsPanel).toContainText('Comparativo das notas parciais');
  await expect(statisticsPanel).toContainText('Notas dos aprovados na primeira chamada disponíveis na base');
  await expect(statisticsPanel).toContainText('Notas de corte do SISU');
  await expect(statisticsPanel).toContainText(L1_CUTOFF.toFixed(2).replace('.', ','));
  await expect(statisticsPanel).not.toContainText(BROAD_CUTOFF.toFixed(2).replace('.', ','));

  const radarRequest = page.waitForRequest(request => (
    request.url().endsWith('/api/simulate/radar') && request.method() === 'POST'
  ));
  await page.keyboard.press('End');
  await expect(nearbyTab).toBeFocused();
  await expect(nearbyTab).toHaveAttribute('aria-selected', 'true');
  const request = await radarRequest;
  expect(request.postDataJSON()).toMatchObject({
    courseName: 'Medicina',
    referenceCourseId: 1001,
  });

  const nearbyPanel = page.getByRole('tabpanel', { name: 'Ofertas próximas' });
  await expect(nearbyPanel).toContainText('UFMS');
  await expect(nearbyPanel).toContainText('Campo Grande, MS');
  await expect(nearbyPanel).toContainText('768,00');
  await expect(nearbyPanel).toContainText('+1,86 pts');
  await expect(nearbyPanel).toContainText('225 km');
  await expect(page.getByRole('dialog', { name: /Radar/ })).toHaveCount(0);

  await page.keyboard.press('Home');
  await expect(yearsTab).toBeFocused();
  await expect(yearsTab).toHaveAttribute('aria-selected', 'true');
});

test('compara cortes existentes mesmo sem status verified', async ({ page }) => {
  await installApiMocks(page, { unverifiedReferences: true });
  await page.goto('/');
  await selectVerifiedL1Course(page);
  await enterValidScores(page);

  const requestPromise = page.waitForRequest(request => (
    request.url().endsWith('/api/simulate/radar') && request.method() === 'POST'
  ));
  const tablist = page.getByRole('tablist', { name: 'Seções da oferta' });
  await tablist.getByRole('tab', { name: 'Ofertas próximas' }).click();
  const request = await requestPromise;
  expect(request.postDataJSON()).toMatchObject({ discoveryOnly: false });

  const panel = page.getByRole('tabpanel', { name: 'Ofertas próximas' });
  await expect(panel).toContainText('Disponível na base XTRI');
  await expect(panel).toContainText('UFMS');
  await expect(panel).toContainText('768,00');
  await expect(panel).toContainText('+1,86 pts');
  await expect(panel).toContainText('20 vagas');
  await expect(panel).toContainText('225 km');
  await expect(panel).toContainText('Sua margem nesta oferta');
  await expect(panel).toContainText('ofertas acima da última referência');
  await expect(panel.getByRole('button', { name: 'Revisar minhas notas' })).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/meu\s*sisu/i);
});

test('discovery mostra cortes da base e oculta somente a margem sem notas', async ({ page }) => {
  await installApiMocks(page, { unverifiedReferences: true });
  await page.goto('/');
  await selectVerifiedL1Course(page);

  const requestPromise = page.waitForRequest(request => (
    request.url().endsWith('/api/simulate/radar') && request.method() === 'POST'
  ));
  const tablist = page.getByRole('tablist', { name: 'Seções da oferta' });
  await tablist.getByRole('tab', { name: 'Ofertas próximas' }).click();
  const request = await requestPromise;
  expect(request.postDataJSON()).toMatchObject({ discoveryOnly: true });

  const panel = page.getByRole('tabpanel', { name: 'Ofertas próximas' });
  await expect(panel).toContainText('Cortes disponíveis na base XTRI');
  await expect(panel).toContainText('Disponível na base XTRI');
  await expect(panel).toContainText('768,00');
  await expect(panel).toContainText('20 vagas');
  await expect(panel).toContainText('225 km');
  await expect(panel).not.toContainText('Sua margem nesta oferta');
  await expect(panel).not.toContainText('ofertas acima da última referência');
});

test('navega pelas abas do detalhe com as setas', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);
  await page.getByRole('button', { name: 'Ver histórico e método' }).click();

  const detailTablist = page.getByRole('tablist', { name: 'Detalhes da oferta' });
  const yearsTab = detailTablist.getByRole('tab', { name: 'Informações por ano' });
  const statisticsTab = detailTablist.getByRole('tab', { name: 'Estatísticas' });
  const trustTab = detailTablist.getByRole('tab', { name: 'Confiabilidade' });
  await yearsTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(statisticsTab).toBeFocused();
  await expect(statisticsTab).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(trustTab).toBeFocused();
  await expect(trustTab).toHaveAttribute('aria-selected', 'true');
});

test('mostra o histórico completo da família L1 com código oficial por edição', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/');
  await selectVerifiedL1Course(page);

  const officialModality = page.getByRole('combobox', { name: /Modalidade oficial/ });
  await expect(officialModality.locator('option')).toHaveText([
    'Selecione a modalidade',
    'Ampla concorrência',
    /^L1 · EP \+ renda · /,
    /^Quilombola · EP \+ renda · /,
  ]);

  await page.getByRole('button', { name: 'Ver histórico e método' }).click();
  const detailTabs = page.getByRole('tablist', { name: 'Detalhes da oferta' });
  await detailTabs.getByRole('tab', { name: 'Informações por ano' }).click();

  const yearsPanel = page.getByRole('tabpanel', { name: 'Informações por ano' });
  await expect(yearsPanel).toContainText(
    'O histórico reúne a mesma modalidade nas diferentes edições do SISU.',
  );
  await expect(yearsPanel).toContainText('2026');
  await expect(yearsPanel).toContainText('Código 686');
  await expect(yearsPanel).toContainText('2024');
  await expect(yearsPanel).toContainText('Código 612');
  await expect(yearsPanel).toContainText('2023/2');
  await expect(yearsPanel).toContainText('2023/1');
  await expect(yearsPanel.getByText('Código 249')).toHaveCount(2);
  await expect(yearsPanel).toContainText(L1_MODALITY_NAME);
  await expect(yearsPanel).not.toContainText('Código 41');
  await expect(yearsPanel).not.toContainText('Código 689');
  await expect(yearsPanel).not.toContainText('Quilombola');

  const offerTabs = page.getByRole('tablist', { name: 'Seções da oferta' });
  await offerTabs.getByRole('tab', { name: 'Estatísticas' }).click();
  const statisticsSelector = page.locator('#statistics-modality');
  await expect(statisticsSelector).toBeVisible();
  const mainOptions = (await officialModality.locator('option').allTextContents()).slice(1);
  const statisticsOptions = (await statisticsSelector.locator('option').allTextContents()).slice(1);
  expect(statisticsOptions).toEqual(mainOptions);
});

test('publica a política de privacidade e a vincula no rodapé', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/politica-de-privacidade');

  await expect(page.getByRole('heading', { name: 'Política de Privacidade e Cookies' })).toBeVisible();
  await expect(page.getByText('Este site não utiliza cookies.')).toBeVisible();
  await expect(page.getByText('42.535.768/0001-00').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '2.5 Medição de uso sem cookies' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '2.7 Aplicativo Passei no SISU (iPhone e Android)' })).toBeVisible();
  await expect(page.getByText('Contatos para avisos: até 31/12/2027, ou até você cancelar.')).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = axe.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map(v => v.id)).toEqual([]);

  await page.goto('/');
  const privacy = page.getByRole('link', { name: 'Política de Privacidade e Cookies' });
  await expect(privacy).toBeVisible();
  await privacy.click();
  await expect(page).toHaveURL(/\/politica-de-privacidade$/);
});

test('cancela os avisos pela página e passa no Axe', async ({ page }) => {
  await installApiMocks(page);
  await page.goto('/cancelar-avisos');

  await expect(page.getByRole('heading', { name: 'Cancelar avisos', level: 1 })).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);

  await page.getByRole('button', { name: 'Cancelar avisos' }).click();
  await expect(page.getByText('Informe o WhatsApp com DDD ou o e-mail cadastrado.')).toBeVisible();
  await page.getByLabel('WhatsApp (com DDD) ou e-mail').fill('(67) 99999-1234');
  await page.getByRole('button', { name: 'Cancelar avisos' }).click();
  await expect(page.getByRole('status')).toHaveText('Se o contato estava cadastrado, os avisos foram cancelados.');
});

test.describe('venda da plataforma após a simulação', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const events: Array<Record<string, unknown>> = [];
      (window as unknown as { __events: typeof events }).__events = events;
      navigator.sendBeacon = (_url, data) => {
        void (data as Blob).text().then((text) => events.push(JSON.parse(text)));
        return true;
      };
    });
  });

  const eventNames = (page: import('@playwright/test').Page) =>
    page.evaluate(() => (window as unknown as { __events: Array<{ event: string }> }).__events.map((e) => e.event));

  test('mostra quanto falta, o CTA e captura o contato com consentimento', async ({ page }) => {
    const mockState = await installApiMocks(page);
    await page.goto('/');
    await selectVerifiedL1Course(page);
    await enterValidScores(page, '700');

    await expect(page.getByText('Faltam 69,86 pontos para Medicina na UFGD.')).toBeVisible();
    await expect(page.getByText(/Ciências da Natureza é a que mais rende/)).toContainText('em 3,75');

    const cta = page.getByRole('link', { name: /Montar meu plano para o ENEM 2027/ });
    await expect(cta).toHaveAttribute('href', /utm_content=resultado_falta/);
    await expect(cta).toHaveAttribute('href', /utm_term=12345/);
    await expect(page.getByText('12x 59,90 · Plano Anual').first()).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('R$');

    const consent = page.getByRole('checkbox');
    const submit = page.getByRole('button', { name: 'Receber avisos' });
    await expect(consent).not.toBeChecked();
    await expect(submit).toBeDisabled();

    await consent.check();
    await page.getByLabel('WhatsApp (com DDD)').fill('123');
    await submit.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Informe um WhatsApp com DDD' })).toBeVisible();
    expect(mockState.leadBodies()).toEqual([]);

    await page.getByLabel('WhatsApp (com DDD)').fill('(67) 99999-1234');
    await submit.click();
    await expect(page.getByText('Pronto! Você vai receber os avisos do seu curso.')).toBeVisible();

    expect(mockState.leadBodies()).toHaveLength(1);
    expect(mockState.leadBodies()[0]).toMatchObject({
      whatsapp: '(67) 99999-1234',
      consent: true,
      course_code: 12345,
      website: '',
    });

    await expect.poll(() => eventNames(page)).toEqual(expect.arrayContaining(['simulate', 'result_gap', 'lead_submit']));
  });

  test('sem falta, mostra o link discreto e ainda oferece os avisos', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/');
    await selectVerifiedL1Course(page);
    await enterValidScores(page);

    await expect(
      page.getByText('Sua média passa a nota de corte de referência desta oferta.'),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Quer folga para o ENEM 2027\? Conheça a plataforma/ }),
    ).toHaveAttribute('href', /utm_content=resultado_passa/);
    await expect(page.getByRole('link', { name: /Montar meu plano para o ENEM 2027/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Receber avisos' })).toBeVisible();
    await expect.poll(() => eventNames(page)).toContain('result_pass');
  });

  test('não tem violações Axe serious/critical no bloco "quanto falta"', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/');
    await selectVerifiedL1Course(page);
    await enterValidScores(page, '700');
    await expect(page.getByText('Faltam 69,86 pontos para Medicina na UFGD.')).toBeVisible();

    const scan = await new AxeBuilder({ page }).analyze();
    const blocking = scan.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
