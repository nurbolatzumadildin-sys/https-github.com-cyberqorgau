const { chromium } = require('playwright');
// E2E smoke-тест CyberQorgau (Playwright). Запуск на работающем сервере:
//   npm run build && npm start   (в другом терминале)
//   E2E_BASE=http://localhost:3000 node scripts/e2e-smoke.cjs
// Требуется пакет playwright с установленным Chromium (npx playwright install chromium).
// Варианты «Опасно» / «Низкий риск» проверяются, только если передан файл фикстур
// (результаты, построенные движком на замоканных ответах API): E2E_FIXTURES=path.json
const QRCode = require('qrcode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'cq-e2e-')); const OUT = `${SP}/shots`; fs.mkdirSync(OUT);
const BASE = process.env.E2E_BASE || 'http://localhost:3000';
const fixtures = process.env.E2E_FIXTURES ? JSON.parse(fs.readFileSync(process.env.E2E_FIXTURES, 'utf8')) : null;
const results = []; const errors = [];
const ok = (name, cond, extra='') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const PAGES = ['/', '/check', '/qr', '/history', '/academy', '/academy/phishing', '/academy/personal-data', '/quiz', '/stats', '/settings', '/about', '/onboarding', '/offline', '/no-such-page'];

async function newCtx(browser, { locale = 'ru', theme = 'dark', vp = { width: 390, height: 844 }, history = true } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'allow' });
  await ctx.addCookies([{ name: 'cq_locale', value: locale, url: BASE }, { name: 'cq_theme', value: theme, url: BASE }]);
  await ctx.addInitScript((h) => { if (!localStorage.getItem('cq_settings_v1')) localStorage.setItem('cq_settings_v1', JSON.stringify({ onboarded: true, consent: true, historyEnabled: h, sensitiveMode: 'ask' })); }, history);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/404 \(Not Found\)/.test(m.text())) errors.push(`[${locale}/${vp.width}] ${page.url()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${locale}/${vp.width}] pageerror ${page.url()}: ${e.message}`));
  return { ctx, page };
}

(async () => {
  const browser = await chromium.launch();
  // 1. Все страницы × языки × устройства: рендер, переполнение, ошибки
  for (const locale of ['ru', 'kk']) for (const vp of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
    const { ctx, page } = await newCtx(browser, { locale, vp });
    for (const p of PAGES) {
      const res = await page.goto(BASE + p, { waitUntil: 'networkidle' });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const lang = await page.evaluate(() => document.documentElement.lang);
      const status = res.status();
      ok(`render ${locale} ${vp.width}px ${p}`, (p === '/no-such-page' ? status === 404 : status === 200) && overflow <= 1 && lang === locale, `status ${status}, overflow ${overflow}px`);
    }
    await ctx.close();
  }

  // 2. Сквозная проверка ссылки + история + статистика (мобильный, RU)
  let { ctx, page } = await newCtx(browser, { locale: 'ru' });
  await page.goto(BASE + '/');
  await page.locator('input[type=url]').fill('kaspi-bonus.xyz/login');
  await page.getByRole('button', { name: 'Проверить' }).first().click();
  await page.waitForURL(/\/result\?id=/, { timeout: 15000 });
  // Без ключей работает локальная база Phishing.Database: адрес с признаками фишинга —
  // «Подозрительная ссылка»; если база выключена/не загрузилась — «Не удалось проверить».
  await page.waitForSelector('text=/Подозрительная ссылка|Не удалось проверить/');
  ok('check flow → result page', true);
  ok('result lists Phishing.Database source', await page.getByText('Phishing.Database').first().isVisible());
  await page.screenshot({ path: `${OUT}/m-result-unverified.png`, fullPage: true });
  await page.goto(BASE + '/history');
  await page.waitForSelector('main li', { timeout: 10000 }).catch(() => {});
  const items = await page.locator('main li').count();
  ok('history contains the check', items >= 1, `${items} items`);
  await page.getByPlaceholder('Поиск по адресу').fill('nothing-matches-zzz');
  ok('history search filters', await page.getByText('Ничего не найдено').isVisible());
  await page.getByPlaceholder('Поиск по адресу').fill('');
  await page.getByRole('button', { name: 'Опасно', exact: true }).click();
  ok('history verdict filter', await page.getByText('Ничего не найдено').isVisible());
  await page.getByRole('button', { name: 'Все', exact: true }).click();
  await page.screenshot({ path: `${OUT}/m-history.png`, fullPage: true });
  await page.getByRole('button', { name: 'Проверить снова' }).first().click();
  await page.waitForURL(/\/result\?id=/, { timeout: 15000 });
  ok('history recheck works', true);
  await page.goto(BASE + '/stats'); await page.waitForTimeout(500);
  ok('stats show real count (2 checks)', (await page.locator('text=Всего проверок').locator('..').locator('..').innerText()).includes('2'));
  await page.screenshot({ path: `${OUT}/m-stats.png`, fullPage: true });
  await page.goto(BASE + '/'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/m-home-after.png`, fullPage: true });

  // невалидный ввод
  await page.goto(BASE + '/check');
  await page.locator('input[type=url]').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Проверить' }).first().click();
  ok('invalid URL shows localized error', await page.getByText('Поддерживаются только адреса http').isVisible());

  // приватные параметры → диалог
  await page.locator('input[type=url]').fill('https://site.example/reset?token=SECRET');
  await page.getByRole('button', { name: 'Проверить' }).first().click();
  ok('sensitive params dialog shown', await page.getByText('Похоже на приватную ссылку').isVisible());
  await page.keyboard.press('Escape');

  // 3. Фикстуры результатов (замоканные ответы источников)
  if (fixtures) {
  await page.evaluate((f) => sessionStorage.setItem('cq_results', JSON.stringify([f.dangerous, f.low])), fixtures);
  await page.goto(`${BASE}/result?id=${fixtures.dangerous.id}`); await page.waitForTimeout(500);
  ok('dangerous variant renders', await page.getByRole('heading', { name: 'Опасно' }).isVisible());
  await page.screenshot({ path: `${OUT}/m-result-dangerous.png`, fullPage: true });
  await page.goto(`${BASE}/result?id=${fixtures.low.id}`); await page.waitForTimeout(500);
  ok('low variant renders', await page.getByRole('heading', { name: 'Низкий риск' }).isVisible());
  await page.screenshot({ path: `${OUT}/m-result-low.png`, fullPage: true });
  }
  await page.goto(`${BASE}/result?id=does-not-exist`); 
  ok('missing result → empty state', await page.getByText('Результат не найден').isVisible());

  // 4. QR: изображение с URL и с текстом
  await QRCode.toFile(`${SP}/qr-url.png`, 'https://parking-pay.example/kz', { width: 360 });
  await QRCode.toFile(`${SP}/qr-text.png`, 'Сәлем! Кабинет 214', { width: 360 });
  await page.goto(BASE + '/qr');
  await page.setInputFiles('input[type=file]', `${SP}/qr-text.png`);
  await page.waitForSelector('text=Сәлем! Кабинет 214', { timeout: 10000 });
  ok('QR text → shown as text, not opened', page.url().endsWith('/qr'));
  await page.screenshot({ path: `${OUT}/m-qr-text.png`, fullPage: true });
  await page.setInputFiles('input[type=file]', `${SP}/qr-url.png`);
  await page.waitForURL(/\/result\?id=/, { timeout: 20000 });
  ok('QR URL → passed to scanner → result', (await page.locator('main').innerText()).includes('parking-pay.example'));
  await ctx.close();

  // 5. Академия, мини-тест, викторина (KZ, десктоп)
  ({ ctx, page } = await newCtx(browser, { locale: 'kk', vp: { width: 1440, height: 900 } }));
  await page.goto(BASE + '/academy/fake-sites');
  for (let q = 0; q < 3; q++) await page.locator(`input[name="fake-sites-q${q}"]`).nth(1).check();
  await page.getByRole('button', { name: 'Жауаптарды тексеру' }).click();
  ok('mini-test scores answers', await page.getByText('Дұрыс жауаптар: 3 сұрақтың 3-і').isVisible());
  await page.screenshot({ path: `${OUT}/d-lesson.png`, fullPage: true });
  await page.goto(BASE + '/quiz');
  await page.getByRole('button', { name: 'Викторинаны бастау' }).click();
  for (let i = 0; i < 12; i++) {
    await page.locator('main button:has(span:text-is("A"))').click();
    await page.getByRole('button', { name: /Келесі сұрақ|Нәтижені көрсету/ }).click();
  }
  ok('quiz completes with score', await page.getByText('Сіздің нәтижеңіз').isVisible());
  await page.screenshot({ path: `${OUT}/d-quiz.png`, fullPage: true });
  await page.goto(BASE + '/academy'); await page.screenshot({ path: `${OUT}/d-academy.png`, fullPage: true });
  if (fixtures) {
  await page.evaluate((f) => sessionStorage.setItem('cq_results', JSON.stringify([f.dangerous])), fixtures);
  await page.goto(`${BASE}/result?id=${fixtures.dangerous.id}`); await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/d-result-dangerous-kk.png`, fullPage: true });
  }
  await ctx.close();

  // 6. Светлая тема
  ({ ctx, page } = await newCtx(browser, { locale: 'ru', theme: 'light', vp: { width: 1440, height: 900 } }));
  await page.goto(BASE + '/'); await page.waitForTimeout(500);
  ok('light theme applied', await page.evaluate(() => document.documentElement.classList.contains('light')));
  await page.screenshot({ path: `${OUT}/d-home-light.png`, fullPage: true });
  if (fixtures) {
  await page.evaluate((f) => sessionStorage.setItem('cq_results', JSON.stringify([f.dangerous])), fixtures);
  await page.goto(`${BASE}/result?id=${fixtures.dangerous.id}`); await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/d-result-light.png`, fullPage: true });
  }
  await page.goto(BASE + '/settings'); await page.screenshot({ path: `${OUT}/d-settings-light.png`, fullPage: true });
  // переключатель темы и языка
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'Сменить тему' }).click();
  ok('theme toggle → dark', await page.evaluate(() => document.documentElement.classList.contains('dark')));
  await page.getByRole('radio', { name: 'Қазақша' }).first().click();
  ok('language switch → kk', (await page.locator('h1').innerText()).includes('қауіптерден'));
  await ctx.close();

  // 7. PWA: manifest, service worker, офлайн
  ({ ctx, page } = await newCtx(browser, { locale: 'ru', vp: { width: 1440, height: 900 } }));
  const man = await (await page.request.get(BASE + '/manifest.webmanifest')).json();
  ok('manifest valid', man.display === 'standalone' && man.icons.length === 3 && man.start_url);
  await page.goto(BASE + '/');
  const swOk = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  ok('service worker active', swOk);
  await page.waitForTimeout(2500);
  await ctx.setOffline(true);
  await page.goto(BASE + '/academy').catch(() => {});
  ok('offline: academy served from cache', (await page.locator('h1').innerText().catch(() => '')).includes('Академия'));
  await page.goto(BASE + '/check').catch(() => {});
  await page.waitForTimeout(300);
  ok('offline banner visible', await page.getByText('Онлайн-проверка по базам угроз недоступна').first().isVisible().catch(() => false));
  await page.locator('input[type=url]').fill('https://kaspi-bonus.xyz/');
  await page.getByRole('button', { name: 'Проверить' }).first().click();
  ok('offline: honest offline panel instead of fake result', await page.getByText('Нет подключения к интернету').first().isVisible());
  await page.getByRole('button', { name: 'Локальный анализ' }).click();
  await page.waitForURL(/\/result\?id=/, { timeout: 10000 });
  ok('offline local analysis labelled preliminary', await page.getByText('Предварительная оценка').isVisible());
  await page.screenshot({ path: `${OUT}/d-offline-result.png`, fullPage: true });
  await ctx.setOffline(false);
  const api = await page.request.get(BASE + '/api/check');
  ok('GET /api/check not allowed', api.status() === 405, `status ${api.status()}`);
  const hdr = (await page.request.get(BASE + '/')).headers();
  ok('security headers present', !!hdr['content-security-policy'] && hdr['x-frame-options'] === 'DENY' && hdr['x-content-type-options'] === 'nosniff');
  await ctx.close();

  // 8. Onboarding (первый запуск)
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await c2.newPage();
  await p2.goto(BASE + '/');
  await p2.waitForURL(/\/onboarding/, { timeout: 8000 });
  ok('first visit → onboarding', true);
  await c2.close();

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.filter(r => r.startsWith('PASS')).length}/${results.length} passed`);
  console.log(errors.length ? `CONSOLE ERRORS:\n${[...new Set(errors)].join('\n')}` : 'no console errors');
})().catch((e) => { console.log(results.join('\n')); console.error('E2E CRASH', e); process.exit(1); });
