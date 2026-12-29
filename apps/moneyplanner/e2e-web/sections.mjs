export const sections = [];
const add = (name, fn) => sections.push([name, fn]);

// Settings is a short list: rows open sheets (Appearance, Notifications, Money) or screens (Lock, Backups, About).
const closeSheet = async (d) => { await d.page.mouse.click(8, 8); await d.settle(300); }; // the dimmed backdrop above the sheet
const commit = async (d) => { await d.page.keyboard.press('Tab'); await d.settle(400); }; // blur saves a field
const openSheet = async (d, row, ready) => { await d.tab('Settings'); await d.tap('#' + row); await d.see('#' + ready); };
const setLook = async (d, name) => { await openSheet(d, 'settings-appearance-row', 'look-' + name); await d.tap('#look-' + name); await d.settle(300); await closeSheet(d); };
const setAppearance = async (d, v) => { await openSheet(d, 'settings-appearance-row', 'settings-appearance-' + v); await d.tap('#settings-appearance-' + v); await closeSheet(d); };
const openLock = async (d) => { if (!(await d.has('#lock-settings-screen'))) { await d.tab('Settings'); await d.tap('#settings-lock-row'); } await d.see('#lock-settings-screen'); };
const inputValue = (d, id) => d.page.locator(`[data-testid="${id}"]`).filter({ visible: true }).first().inputValue();

// Month names relative to today ("Dec 2026" for 0 in December 2026), and a day of a month from now, so the walkthrough
// runs on any date (it was written in November 2026 with those months typed in).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthAt = (n) => { const t = new Date(); const d = new Date(t.getFullYear(), t.getMonth() + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; };
const monthLabel = (n) => { const { y, m } = monthAt(n); return `${MON[m]} ${y}`; };
const dayOfMonth = (n, day) => { const { y, m } = monthAt(n); return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; };

add('1 Wizard', async (d, step) => {
  await step('step 1 of 3: salary (with the welcome text)', async () => { await d.see('#onboarding-screen'); await d.see('Welcome', { exact: true }); await d.see('Step 1 of 3'); await d.see('Your salary'); await d.shot('welcome'); });
  await step('type salary 18000', async () => { await d.type('#onboarding-salary', '18000'); });
  await step('step 2 of 3: payday 25', async () => { await d.tap('#onboarding-next'); await d.see('Step 2 of 3'); await d.tap('#onboarding-payday'); await d.tap('#onboarding-payday-option-25'); });
  await step('step 3 of 3: balance 6500 (no buffer or module questions)', async () => {
    await d.tap('#onboarding-next'); await d.see('Your balance today'); await d.see('Step 3 of 3');
    if (await d.has('#onboarding-buffer') || await d.has('#onboarding-module-debts')) throw new Error('wizard still asks for buffer or modules');
    await d.type('#onboarding-balance', '6500');
  });
  await step('Start screen shows the default buffer', async () => {
    await d.tap('#onboarding-next'); await d.see('#onboarding-start');
    await d.see('#onboarding-summary');
    await d.seeText('#onboarding-summary', /Salary: AED 18,000\.00 every month, on day 25/);
    await d.seeText('#onboarding-summary', /Buffer: AED 1,000\.00/);
    await d.shot('wizard-summary');
  });
  await step('start -> Home with balance', async () => {
    await d.tap('#onboarding-start');
    await d.see('#dashboard-screen');
    await d.see('AED 6,500', { exact: true }); await d.see('Coming up'); await d.see('Salary', { exact: true });
    await d.shot('home-after-wizard');
  });
  await step('Home payday card: safe to spend = balance 6,500 - default buffer 1,000, until payday', async () => {
    await d.see('#payday-card'); await d.seeText('#payday-safe', /AED 5,500/);
    await d.see('Safe to spend until payday'); await d.see('#payday-line'); await d.seeText('#payday-summary', /a day for \d+ days?|\d+ days? to go/);
    await d.tap('#payday-toggle'); await d.see('#payday-details'); await d.seeText('#payday-details', /Balance now.*6,500\.00/);
    await d.settle(500); await d.shot('home-payday-details'); await closeSheet(d); await d.notSee('#payday-details');
  });
});

add('2 Plan: recurring items', async (d, step) => {
  await step('Plan tab lists salary with totals', async () => {
    await d.tab('Plan'); await d.see('Salary');
    await d.seeText('#plan-total-income', /18,000/); await d.shot('plan-with-salary');
  });
  await step('add cost Rent 9500 on day 1', async () => {
    await d.tap('#plan-add-cost'); await d.see('#recurring-screen');
    await d.type('#recurring-name', 'Rent'); await d.type('#recurring-amount', '9500'); await d.type('#recurring-day', '1');
    await d.shot('rent-form'); await d.tap('#recurring-save-bottom');
    await d.see('#plan-screen'); await d.notSee('#recurring-screen');
  });
  await step('Rent and cost total shown on Plan', async () => {
    await d.see('Rent'); await d.seeText('#plan-total-cost', /9,500/); await d.shot('plan-with-rent');
  });
  await step('Home Coming up shows Rent', async () => {
    await d.tab('Home'); await d.see('#dashboard-upcoming'); await d.see('Rent', { exact: true }); await d.shot('home-with-rent');
  });
  await step('See ahead: record a cost 40 days ago, the past and what is expected are on one line', async () => {
    await d.tab('Home'); await d.tap('#quick-add'); await d.tap('#quick-add-one-time'); await d.see('#transaction-screen');
    await d.type('#transaction-description', 'Old groceries'); await d.type('#transaction-amount', '40'); await d.type('#transaction-date', iso(-40));
    await d.tap('#transaction-save-bottom'); await d.notSee('#transaction-screen');
    await d.tab('Home'); await d.notSee('#dashboard-balance-chart'); await d.seeText('#dashboard-balance-lowest', /Lowest .* on \d{1,2} [A-Z][a-z]{2}/);
    await d.tap('#dashboard-see-ahead'); await d.see('#ahead-screen'); await d.settle(500);
    await d.seeText('#ahead-caption', /Balance today/); await d.seeText('#ahead-balance', /6,500/); await d.seeText('#ahead-note', /^Payday .* brings it to AED [\d,]+$/);
    await d.see('#ahead-lowest'); await d.see('#ahead-months'); await d.shot('ahead-3-months');
    await d.page.emulateMedia({ colorScheme: 'dark' }); await d.settle(400); await d.shot('ahead-dark'); await d.page.emulateMedia({ colorScheme: 'light' }); await d.settle(300);
    const box = await d.page.locator('[data-testid="ahead-line"]').filter({ visible: true }).first().boundingBox(); const y = box.y + box.height / 2;
    await d.page.mouse.click(box.x + box.width * 0.05, y); await d.settle(200); await d.seeText('#ahead-caption', /recorded/); await d.see('#ahead-day');
    await d.page.mouse.click(box.x + box.width * 0.85, y); await d.settle(200); await d.seeText('#ahead-caption', /expected/); await d.shot('ahead-day');
    await d.page.mouse.click(box.x + box.width * 0.85, y); await d.settle(200); await d.notSee('#ahead-day'); await d.see('#ahead-lowest');
  });
  await step('See ahead: slide across the line, the big number follows the day and comes back; every period', async () => {
    const box = await d.page.locator('[data-testid="ahead-line"]').filter({ visible: true }).first().boundingBox(); const y = box.y + box.height / 2;
    await d.page.mouse.move(box.x + box.width * 0.2, y); await d.page.mouse.down();
    await d.page.mouse.move(box.x + box.width * 0.55, y, { steps: 12 }); await d.settle(200);
    await d.seeText('#ahead-caption', /^\d{1,2} [A-Z][a-z]{2}, expected$/); await d.shot('ahead-sliding');
    await d.page.mouse.up(); await d.settle(200); await d.seeText('#ahead-caption', /Balance today/);
    await d.tap('#ahead-range-1W'); await d.settle(300); await d.shot('ahead-1-week');
    await d.tap('#ahead-range-1M'); await d.settle(300); await d.shot('ahead-1-month');
    await d.tap('#ahead-range-6M'); await d.settle(300); await d.shot('ahead-6-months');
    await d.tap('#ahead-range-1Y'); await d.settle(300); await d.shot('ahead-1-year');
    await d.tap('#ahead-range-3M'); await d.settle(300);
    await d.back(); await d.see('#dashboard-screen'); await d.notSee('#ahead-screen');
  });
  await step('a salary that comes early is in the balance as soon as it is marked paid, and Undo takes it out', async () => {
    await d.seeText('#dashboard-balance-value', /6,500/);
    await d.alertPick('No, add it'); await d.page.locator('[aria-label^="Mark Salary as "]').filter({ visible: true }).first().click();
    await d.seeText('#undo-bar', /Salary marked as received/); await d.seeText('#dashboard-balance-value', /24,500/); await d.shot('home-salary-early');
    await d.tap('#undo-button'); await d.seeText('#dashboard-balance-value', /[^\d]6,500/);
    // Already in the balance typed today: the row goes, the balance stays.
    await d.alertPick('Yes, already in it'); await d.page.locator('[aria-label^="Mark Salary as "]').filter({ visible: true }).first().click();
    await d.see('#undo-bar'); await d.seeText('#dashboard-balance-value', /[^\d]6,500/); await d.tap('#undo-button'); await d.settle(300);
  });
  await step('on payday the app asks if the salary arrived: it counts after Yes, not after Not yet', async () => {
    const now = new Date(); const pay = new Date(now.getFullYear(), now.getMonth() + (now.getDate() >= 25 ? 1 : 0), 25);
    const days = Math.round((pay - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    const goTo = async (n) => {
      await d.page.evaluate((k) => {
        const Real = (window.__RealDate ??= Date); const ms = k * 86400000;
        window.Date = k === 0 ? Real : class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ms); } static now() { return Real.now() + ms; } };
      }, n);
      await d.backgroundFor(10); await d.settle(400);
    };
    const balance = async () => Number((await d.text('#dashboard-balance-value')).replace(/[^\d-]/g, ''));
    await d.notSee('#arrived-card'); await goTo(days);
    await d.seeText('#arrived-card', /Did Salary arrive\?.*18,000/); const before = await balance(); await d.shot('home-did-it-arrive');
    await d.tap('#arrived-yes'); await d.notSee('#arrived-card'); await d.settle(300);
    if ((await balance()) - before !== 18000) throw new Error(`Yes moved the balance from ${before} to ${await balance()}`);
    await d.tap('#undo-button'); await d.see('#arrived-card');
    await d.tap('#arrived-not-yet'); await d.notSee('#arrived-card'); await d.settle(300);
    if ((await balance()) !== before) throw new Error('Not yet moved the balance');
    await d.tap('#undo-button'); await d.see('#arrived-card');
    await goTo(0); await d.notSee('#arrived-card');
  });
  await step('Coming up: Paid on Rent records it (row moves to the next month), Undo brings it back', async () => {
    const rentRow = () => d.page.locator('[data-testid^="dashboard-upcoming-"]').filter({ hasText: 'Rent' }).filter({ visible: true }).first();
    const before = (await rentRow().innerText()).replace(/\s+/g, ' ');
    await d.alertPick('No, take it off'); await d.page.locator('[aria-label^="Mark Rent as paid"]').filter({ visible: true }).first().click();
    await d.see('#undo-bar'); await d.shot('home-marked-paid');
    await d.settle(300);
    const after = (await rentRow().innerText()).replace(/\s+/g, ' ');
    if (after === before) throw new Error('Rent row did not change after Paid: "' + before + '"');
    await d.tap('#undo-button'); await d.settle(300);
    const back = (await rentRow().innerText()).replace(/\s+/g, ' ');
    if (back !== before) throw new Error('Undo did not bring the Rent row back: was "' + before + '", now "' + back + '"');
    await d.notSee('#undo-bar');
  });
  await step('edit Rent amount to 9600', async () => {
    await d.tab('Plan'); await d.tap('Rent', { exact: true }); await d.see('#recurring-screen');
    await d.type('#recurring-amount', '9600'); await d.tap('#recurring-save-bottom');
    await d.see('#plan-screen'); await d.seeText('#plan-total-cost', /9,600/);
  });
  await step('Discard changes? prompt: keep editing, then discard', async () => {
    await d.clearAlerts();
    await d.tap('Rent', { exact: true }); await d.see('#recurring-screen');
    await d.type('#recurring-amount', '1111'); await d.back();
    const a = await d.alerts();
    if (!a.some((x) => x.title === 'Discard changes?')) throw new Error('leaving a changed form did not ask "Discard changes?" (alerts: ' + JSON.stringify(a) + ')');
    await d.see('#recurring-screen');
    await d.alertPick('Discard'); await d.back();
    await d.see('#plan-screen'); await d.notSee('#recurring-screen');
    await d.seeText('#plan-total-cost', /9,600/);
    await d.clearAlerts();
  });
  await step('add and delete a cost (Gym 200)', async () => {
    await d.tap('#plan-add-cost'); await d.type('#recurring-name', 'Gym'); await d.type('#recurring-amount', '200');
    await d.tap('#recurring-save-bottom'); await d.see('Gym');
    await d.seeText('#plan-total-cost', /9,800/);
    await d.tap('Gym'); await d.see('#recurring-screen');
    await d.alertPick('Delete everything'); await d.tap('#recurring-delete');
    await d.see('#plan-screen'); await d.notSee('Gym', { exact: true }); await d.seeText('#plan-total-cost', /9,600/);
    await d.clearAlerts(); await d.shot('plan-after-delete');
  });
  await step('weekly and yearly schedule types save', async () => {
    await d.tap('#plan-add-cost'); await d.type('#recurring-name', 'Groceries'); await d.type('#recurring-amount', '300');
    await d.tap('#recurring-schedule-weekly'); await d.see('Weekly items happen'); await d.tap('#recurring-save-bottom');
    await d.see('Groceries');
    await d.tap('#plan-add-cost'); await d.type('#recurring-name', 'Insurance'); await d.type('#recurring-amount', '1200');
    await d.tap('#recurring-schedule-yearly'); await d.tap('#recurring-save-bottom'); await d.see('Insurance');
  });
  await step('skip and move one payment of Rent', async () => {
    await d.tap('Rent', { exact: true }); await d.see('#recurring-screen'); await d.see('Upcoming', { exact: true });
    await d.tap('#occurrence-skip-0'); await d.see('#occurrence-unskip-0'); await d.shot('rent-skipped');
    await d.tap('#occurrence-unskip-0'); await d.see('#occurrence-skip-0');
    await d.tap('#occurrence-move-0'); await d.type('#occurrence-date-input-0', dayOfMonth(1, 3)); await d.tap('#occurrence-date-apply-0');
    await d.see('Moved'); await d.shot('rent-moved');
    await d.tap('#occurrence-amount-1'); await d.type('#occurrence-amount-input-1', '9000'); await d.tap('#occurrence-amount-apply-1');
    await d.see('9,000.00');
    await d.tap('#occurrence-move-1'); await d.type('#occurrence-date-input-1', dayOfMonth(2, 3)); await d.tap('#occurrence-date-apply-1');
    await d.alertPick('No, take it off'); await d.tap('#occurrence-paid-0'); await d.see('Mark unpaid'); await d.see('was due'); await d.shot('rent-paid-early');
  });
  await step('leave the form without a prompt (nothing unsaved)', async () => {
    await d.clearAlerts(); await d.back(); await d.see('#plan-screen');
    if ((await d.alerts()).length) throw new Error('asked to discard although nothing was edited in the form');
  });
});

add('3 One-time items and Month', async (d, step) => {
  await step('Month tab shows this month with Rent', async () => {
    await d.tab('Month'); await d.see('#month-screen'); await d.see(monthLabel(0)); await d.see('Paid', { exact: true }); await d.shot('month-now');
  });
  await step('the balance at the start and the end of the month', async () => {
    await d.seeText('#month-opening', /Balance at the start.*AED/s); await d.seeText('#month-closing', /Expected at the end.*AED/s);
  });
  await step('a monthly limit on Groceries shows spent vs left on Month', async () => {
    await d.tab('Settings'); await d.tap('#settings-categories'); await d.tap('#category-groceries');
    await d.type('#category-limit-input', '100'); await d.tap('#category-save'); await d.seeText('#category-limit-groceries', /Limit AED 100\.00/);
    await d.back(); await d.tab('Month'); await d.see('#month-limits'); await d.seeText('#month-limit-0', /Groceries/); await d.seeText('#month-limit-0', /left|over/); await d.shot('month-limits');
  });
  await step('add one-time spend Taxi 45', async () => {
    await d.tap('#month-add-item'); await d.see('#transaction-screen');
    await d.type('#transaction-description', 'Taxi'); await d.type('#transaction-amount', '45');
    await d.tap('#transaction-save-bottom'); await d.see('#month-screen'); await d.notSee('#transaction-screen');
    await d.see('Taxi'); await d.seeText('#month-spent', /45/); await d.shot('month-with-taxi');
  });
  await step('pick today in the calendar: only its items show, then all again', async () => {
    // Set up after this month's payday, the salary starts next month: then only the button and Rent show that all days are back.
    const hasSalary = await d.has('Salary', { exact: true });
    await d.tap('#month-day-' + new Date().getDate()); await d.see('Taxi');
    // On the 25th, payday, the salary is one of the day's items.
    if (new Date().getDate() !== 25) await d.notSee('Salary', { exact: true });
    await d.shot('month-day');
    await d.tap('#month-show-all'); await d.notSee('#month-show-all'); await d.see(hasSalary ? 'Salary' : 'Rent', { exact: true });
  });
  await step('add one-time income Bonus 500 (planned)', async () => {
    await d.tap('#month-add-item'); await d.tap('#transaction-kind-income');
    await d.type('#transaction-description', 'Bonus'); await d.type('#transaction-amount', '500');
    await d.tap('#transaction-save-bottom'); await d.see('Bonus');
  });
  await step('edit Taxi to 60', async () => {
    await d.tap('Taxi'); await d.see('#transaction-screen'); await d.type('#transaction-amount', '60');
    await d.tap('#transaction-save-bottom'); await d.see('#month-screen'); await d.seeText('#month-spent', /60/);
  });
  await step('discard prompt on a one-time item', async () => {
    await d.clearAlerts(); await d.tap('Taxi'); await d.type('#transaction-amount', '99'); await d.back();
    if (!(await d.alerts()).some((a) => a.title === 'Discard changes?')) throw new Error('no Discard changes? prompt');
    await d.alertPick('Discard'); await d.back(); await d.see('#month-screen'); await d.seeText('#month-spent', /60/); await d.clearAlerts();
  });
  await step('delete Taxi', async () => {
    await d.tap('Taxi'); await d.alertPick('Delete'); await d.tap('#transaction-delete');
    await d.see('#month-screen'); await d.notSee('Taxi', { exact: true }); await d.clearAlerts(); await d.shot('month-after-delete');
  });
  await step('add one-time spend Coffee 12 (history for the chip)', async () => {
    await d.tap('#month-add-item'); await d.see('#transaction-screen');
    await d.type('#transaction-description', 'Coffee'); await d.type('#transaction-amount', '12');
    await d.tap('#transaction-save-bottom'); await d.see('#month-screen'); await d.see('Coffee');
  });
  await step('add via a recent chip (timed, target under 10 s)', async () => {
    const t0 = Date.now();
    await d.tap('#month-add-item'); await d.see('#transaction-screen');
    await d.tap('#recent-chip-0');
    if (!(await d.page.locator('[data-testid="transaction-description"]').inputValue())) throw new Error('chip did not fill the description');
    await d.type('#transaction-amount', '52');
    await d.tap('#transaction-save-bottom'); await d.see('#month-screen'); await d.notSee('#transaction-screen');
    const secs = (Date.now() - t0) / 1000;
    console.log(`    chip entry took ${secs.toFixed(1)} s`);
    if (secs > 10) throw new Error(`chip entry took ${secs.toFixed(1)} s (target under 10)`);
    await d.see('Coffee', { nth: 1 });
    for (let i = 0; i < 2; i++) { await d.clearAlerts(); await d.tap('Coffee'); await d.alertPick('Delete'); await d.tap('#transaction-delete'); await d.see('#month-screen'); }
    await d.notSee('Coffee', { exact: true }); await d.clearAlerts();
  });
  await step('month stepper: next, next, previous, Today', async () => {
    await d.notSee('#month-today'); await d.tap('#month-next'); await d.see(monthLabel(1)); await d.shot('month-next');
    await d.tap('#month-next'); await d.see(monthLabel(2)); await d.see('Rent'); await d.see('Moved', { exact: true });
    await d.tap('#month-prev'); await d.see(monthLabel(1));
    await d.tap('#month-today'); await d.see(monthLabel(0));
  });
  await step('past month is empty or lists items without error', async () => {
    await d.tap('#month-prev'); await d.tap('#month-prev'); await d.tap('#month-prev'); await d.see(monthLabel(-3));
    await d.shot('month-past'); await d.tap('#month-today'); await d.see(monthLabel(0));
  });
});

add('4 Debts', async (d, step) => {
  await step('open Debts from Plan: empty state', async () => {
    await d.tab('Plan'); await d.tap('#plan-open-debts'); await d.see('#debts-screen'); await d.see('Track what you owe'); await d.shot('debts-empty');
  });
  await step('add loan with 5.5% interest rate', async () => {
    await d.tap('#debts-add-loan'); await d.see('#debt-screen');
    await d.type('#debt-name', 'Car loan'); await d.type('#debt-balance', '20000'); await d.type('#debt-monthly', '1500');
    await d.type('#debt-day', '15'); await d.type('#debt-rate', '5.5'); await d.shot('loan-form');
    await d.tap('#debt-save-bottom'); await d.see('#debts-screen'); await d.notSee('#debt-screen');
    await d.see('Car loan'); await d.seeText('#debts-total', /20,000\.00/); await d.see('#debts-ratio'); await d.shot('debts-with-loan');
  });
  await step('APP CHECK: the loan row says when the next payment is (first payment is after today, so never "today")', async () => {
    const row = await d.text('#debt-item-0');
    if (/Next .* today/.test(row)) throw new Error(`debt row says the next payment is today although the first one is next month: "${row}" (src/features/debts/helpers.ts:7 whenLabel uses diffDays(date, now), reversed)`);
  }, { soft: true });
  await step('APP CHECK: hero "Monthly payments" shows the loan instalment', async () => {
    await d.seeText('#debts-monthly', /1,500\.00/);
  }, { soft: true });
  await step('add card (Minimum plan) and see interest estimate', async () => {
    await d.tap('#debts-add-card'); await d.see('#debt-screen');
    await d.type('#debt-name', 'Visa'); await d.type('#debt-limit', '10000'); await d.type('#debt-balance', '3000');
    await d.type('#debt-statement-day', '5'); await d.type('#debt-day', '25');
    await d.type('#debt-min-pct', '5'); await d.type('#debt-min-floor', '100'); await d.type('#debt-monthly-rate', '3');
    await d.tap('#debt-plan-minimum'); await d.see('#debt-interest-estimate'); await d.seeText('#debt-interest-estimate', /90\.00/);
    await d.tap('#debt-save-bottom'); await d.see('#debts-screen'); await d.see('Visa'); await d.shot('debts-with-card');
  });
  await step('card: switch plan to Fixed 500, then Full', async () => {
    await d.tap('Visa'); await d.see('#debt-screen'); await d.see('Available credit');
    await d.tap('#debt-plan-fixed'); await d.type('#debt-fixed', '500'); await d.tap('#debt-save-bottom'); await d.see('#debts-screen');
    await d.tap('Visa'); await d.see('#debt-fixed'); await d.tap('#debt-plan-full'); await d.tap('#debt-save-bottom'); await d.see('#debts-screen');
  });
  await step('add instalment plan linked to the card', async () => {
    await d.tap('#debts-add-plan'); await d.see('#debt-screen');
    await d.type('#debt-name', 'Phone'); await d.type('#debt-total', '3600'); await d.type('#debt-monthly', '300'); await d.type('#debt-payments', '12');
    await d.tap('#debt-card'); await d.tapIn('debt-card-options', 'Visa');
    await d.tap('#debt-save-bottom'); await d.see('#debts-screen'); await d.see('Phone'); await d.shot('debts-with-plan');
  });
  await step('add unlinked plan', async () => {
    await d.tap('#debts-add-plan'); await d.type('#debt-name', 'Sofa'); await d.type('#debt-total', '1200'); await d.type('#debt-monthly', '200'); await d.type('#debt-payments', '6');
    await d.tap('#debt-save-bottom'); await d.see('Sofa'); d.sofaRow = await d.text('Sofa', { last: false }).catch(() => '');
    d.sofaRow = (await d.page.locator('[data-testid^="debt-item-"]').filter({ hasText: 'Sofa' }).filter({ visible: true }).first().innerText()).replace(/\s+/g, ' ');
  });
  await step('hero stats reflect all debts', async () => {
    await d.seeText('#debts-total', /AED/); await d.seeText('#debts-monthly', /AED/); await d.shot('debts-hero');
  });
  await step('log an extra payment of 1000 on the loan (dated today, the default)', async () => {
    await d.tap('Car loan'); await d.see('#debt-screen'); await d.see('Remaining'); await d.seeText('#debt-summary', /20,000\.00/);
    await d.tap('#debt-log-payment'); await d.tap('#debt-payment-kind-extra'); await d.type('#debt-payment-amount', '1000'); await d.tap('#debt-payment-save');
    await d.see('#debt-log-item-0'); await d.shot('loan-payment-logged');
  });
  await step('APP CHECK: an extra payment logged on the day the loan was added lowers Remaining', async () => {
    await d.seeText('#debt-summary', /19,000\.00/);
  }, { soft: true });
  await step('log a second extra payment dated tomorrow: Remaining drops', async () => {
    const tm = new Date(Date.now() + 86400000); const iso = `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, '0')}-${String(tm.getDate()).padStart(2, '0')}`;
    await d.tap('#debt-log-payment'); await d.tap('#debt-payment-kind-extra'); await d.type('#debt-payment-amount', '500'); await d.type('#debt-payment-date', iso); await d.tap('#debt-payment-save');
    await d.see('#debt-log-item-1'); await d.seeText('#debt-summary', /19,500\.00|18,500\.00/);
  });
  await step('a payment between two due days asks which one it is for', async () => {
    const x = new Date(Date.now() + 50 * 864e5); const iso = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    await d.tap('#debt-log-payment'); await d.notSee('Which payment is it for?'); await d.type('#debt-payment-amount', '1500'); await d.type('#debt-payment-date', iso);
    await d.see('Which payment is it for?'); await d.tap(/^Due 15 [A-Z]/); await d.see(/is still to pay/); await d.settle(400); await d.shot('which-payment');
    await d.tap('#debt-payment-cancel'); await d.notSee('Which payment is it for?');
  });
  await step('delete both logged payments', async () => {
    await d.alertPick('Delete'); await d.tap('#debt-log-delete-0'); await d.see('#debt-log-item-0'); await d.notSee('#debt-log-item-1');
    await d.tap('#debt-log-delete-0'); await d.see('#debt-log-empty'); await d.seeText('#debt-summary', /20,000\.00/); await d.clearAlerts();
  });
  await step('skip, undo and move a scheduled payment', async () => {
    await d.tap('#debt-payment-0-skip'); await d.see('#debt-payment-0-undo'); await d.shot('loan-skipped');
    await d.tap('#debt-payment-0-undo'); await d.see('#debt-payment-0-skip');
    await d.tap('#debt-payment-0-move'); await d.type('#debt-override-date', iso(3)); await d.tap('#debt-override-save'); await d.see(/was 15 [A-Z][a-z]{2} \d{4}/);
    await d.tap('#debt-payment-0-amount'); await d.type('#debt-override-amount', '1800'); await d.tap('#debt-override-save'); await d.see('1,800.00'); await d.shot('loan-overrides');
    await d.tap('#debt-payment-0-reset');
  });
  await step('discard prompt on the debt form', async () => {
    await d.clearAlerts(); await d.type('#debt-monthly', '1600'); await d.back();
    if (!(await d.alerts()).some((a) => a.title === 'Discard changes?')) throw new Error('no Discard changes? prompt on debt form');
    await d.alertPick('Discard'); await d.back(); await d.see('#debts-screen'); await d.clearAlerts();
  });
  await step('Home Coming up lists the loan payment', async () => {
    await d.back(); await d.tab('Home'); await d.see('#dashboard-upcoming'); await d.shot('home-with-debts');
    // Home lists the next five items, so which of the two debts is among them depends on today's date.
    await d.seeText('#dashboard-upcoming', /(Visa|Car loan) payment/);
  });
  await step('APP CHECK: instalment progress is the same on Debts and on Home', async () => {
    const debts = /(\d+) of 6 paid/.exec(d.sofaRow || '')?.[1];
    const home = (await d.page.locator('[data-testid^="dashboard-upcoming-"]').filter({ hasText: 'Sofa instalment' }).filter({ visible: true }).first().innerText()).replace(/\s+/g, ' ');
    const h = /(\d+) of 6 paid/.exec(home)?.[1];
    if (debts !== h) throw new Error(`Debts list says "${debts} of 6 paid" for Sofa but Home Coming up says "${h} of 6 paid" (${home}); see src/features/debts/Parts.tsx vs src/features/dashboard/upcoming.ts`);
  }, { soft: true });
  await step('archive (mark as paid off) the Sofa plan', async () => {
    await d.tab('Plan'); await d.tap('#plan-open-debts'); await d.see('#debts-screen');
    await d.tap('Sofa'); await d.see('#debt-screen'); await d.tap('#debt-archive'); await d.settle(400);
    if (await d.has('#debt-screen')) { await d.back(); }
    await d.see('#debts-screen'); await d.see('#debts-paid-off-toggle'); await d.tap('#debts-paid-off-toggle'); await d.see('#debts-paid-off'); await d.shot('debts-paid-off');
  });
  await step('delete a debt (Phone plan)', async () => {
    await d.tap('Phone'); await d.see('#debt-screen'); await d.alertPick('Delete'); await d.tap('#debt-delete');
    await d.see('#debts-screen'); await d.notSee('Phone', { exact: true }); await d.clearAlerts();
  });
});

const iso = (plusDays) => { const t = new Date(Date.now() + plusDays * 86400000); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };

add('5 Cheques', async (d, step) => {
  await step('Plan shows the Cheques card without any switch', async () => {
    await d.tab('Settings'); await d.see('#settings-screen');
    if (await d.has('#settings-module-cheques') || await d.has('#settings-module-debts')) throw new Error('Settings still has module switches');
    await d.tab('Plan'); await d.see('#plan-open-cheques'); await d.shot('plan-with-cheques-card');
  });
  await step('Cheques empty state', async () => { await d.tap('#plan-open-cheques'); await d.see('#cheques-screen'); await d.see('No cheques yet'); await d.shot('cheques-empty'); });
  await step('add a single cheque (rent, 4000)', async () => {
    await d.tap('#cheques-add'); await d.see('#cheque-screen');
    await d.type('#cheque-payee', 'Dubai Landlord'); await d.type('#cheque-amount', '4000'); await d.type('#cheque-date', iso(20)); await d.type('#cheque-purpose', 'Rent');
    await d.tap('#cheque-save-bottom'); await d.see('#cheques-screen'); await d.see('Dubai Landlord'); await d.see('#cheques-hero'); await d.shot('cheques-one');
  });
  await step('add a series of 4 cheques every 3 months', async () => {
    await d.tap('#cheques-add-series'); await d.see('#cheque-series-screen');
    await d.type('#series-payee', 'Landlord'); await d.type('#series-amount', '3000'); await d.type('#series-count', '4'); await d.type('#series-every', '3'); await d.type('#series-date', iso(40));
    await d.see('#series-preview-3'); await d.shot('cheque-series-form'); await d.tap('#series-save');
    await d.see('#cheques-screen'); await d.see('#cheque-item-4'); await d.notSee('#cheque-item-5'); await d.shot('cheques-series');
  });
  await step('mark the first cheque cleared', async () => {
    await d.alertPick('No, take it off'); await d.tap('#cheque-clear-0'); await d.see('Cleared', { exact: true }); await d.notSee('#cheque-item-5'); await d.shot('cheques-cleared');
  });
  await step('Home/forecast still loads with cheques (alerts card, no crash)', async () => {
    await d.back(); await d.tab('Home'); await d.see('#dashboard-screen'); await d.shot('home-with-cheques');
    await d.tab('Plan'); await d.tap('#plan-open-cheques'); await d.see('#cheques-screen');
  });
  await step('a cheque not cleared by its date is Delayed in Coming up: in the balance, off safe to spend; ticking it asks', async () => {
    const num = async (id) => Number((await d.text(id)).replace(/[^\d-]/g, ''));
    await d.back(); await d.tab('Home'); const [before, safe] = [await num('#dashboard-balance-value'), await num('#payday-safe')];
    await d.tab('Plan'); await d.tap('#plan-open-cheques'); await d.tap('#cheques-add'); await d.see('#cheque-screen');
    await d.type('#cheque-payee', 'Late Landlord'); await d.type('#cheque-amount', '900'); await d.type('#cheque-date', iso(-1)); await d.tap('#cheque-save-bottom');
    await d.see('#cheques-screen'); await d.seeText('#cheque-item-0', /Late Landlord.*not cleared yet/); await d.shot('cheques-delayed');
    await d.back(); await d.tab('Home'); await d.seeText('#dashboard-upcoming-0', /Cheque to Late Landlord.*Delayed/);
    const row = d.page.locator('[data-testid="dashboard-upcoming-0"]').filter({ visible: true }).first(); await row.scrollIntoViewIfNeeded(); await d.shot('home-cheque-delayed');
    // It leaves tomorrow at the earliest: on the last day of a month that is next month's spending.
    if (new Date(Date.now() + 864e5).getMonth() === new Date().getMonth()) await d.seeText('#dashboard-category-bars', /Cheques/);
    await d.page.locator('[data-testid="dashboard-category-bars"]').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.shot('home-spending-with-cheques'); await row.scrollIntoViewIfNeeded();
    if ((await num('#dashboard-balance-value')) !== before) throw new Error('a cheque that did not clear moved the balance');
    if (safe - (await num('#payday-safe')) !== 900) throw new Error(`safe to spend went from ${safe} to ${await num('#payday-safe')}`);
    await d.alertPick('No, take it off'); await d.page.locator('[aria-label="Mark Cheque to Late Landlord as cleared"]').filter({ visible: true }).first().click();
    await d.seeText('#undo-bar', /marked as cleared/); await d.settle(300);
    if (before - (await num('#dashboard-balance-value')) !== 900) throw new Error('clearing it did not take it off');
    if (safe - (await num('#payday-safe')) !== 900) throw new Error('clearing it moved safe to spend again');
    await d.tap('#undo-button'); await d.seeText('#dashboard-upcoming-0', /Late Landlord.*Delayed/);
    await d.tap('#dashboard-upcoming-0'); await d.see('#cheque-screen'); await d.alertPick('Delete'); await d.tap('#cheque-delete'); await d.see('#dashboard-screen'); await d.notSee('Cheque to Late Landlord'); await d.clearAlerts();
    await d.tab('Plan'); await d.tap('#plan-open-cheques'); await d.see('#cheques-screen');
  });
  await step('edit first series cheque to 3500 and apply to later cheques', async () => {
    await d.tap('Landlord', { exact: true }); await d.see('#cheque-screen');
    await d.type('#cheque-amount', '3500'); await d.tap('#cheque-apply-later'); await d.shot('cheque-apply-later');
    await d.tap('#cheque-save-bottom'); await d.see('#cheques-screen');
    const n = await d.page.getByText('3,500.00').and(d.page.locator(':not([inert] *)')).filter({ visible: true }).count();
    if (n < 3) throw new Error(`expected the series to show 3,500.00 on 3 upcoming cheques, found ${n}`);
  });
  await step('cancel one cheque, then delete another', async () => {
    await d.tap('Landlord', { exact: true }); await d.tap('#cheque-status-cancelled'); await d.tap('#cheque-save-bottom'); await d.see('#cheques-screen');
    await d.see('#cheques-cancelled-toggle'); await d.tap('#cheques-cancelled-toggle'); await d.shot('cheques-cancelled');
    await d.tap('Dubai Landlord'); await d.see('#cheque-screen'); await d.alertPick('Delete'); await d.tap('#cheque-delete');
    await d.see('#cheques-screen'); await d.notSee('Dubai Landlord', { exact: true }); await d.clearAlerts();
  });
  await step('discard prompt on the cheque form', async () => {
    await d.clearAlerts(); await d.tap('Landlord', { exact: true }); await d.type('#cheque-payee', 'Changed'); await d.back();
    if (!(await d.alerts()).some((a) => a.title === 'Discard changes?')) throw new Error('no Discard changes? prompt on cheque form');
    await d.alertPick('Discard'); await d.back(); await d.see('#cheques-screen'); await d.clearAlerts();
  });
});

// Types a PIN. Choosing a PIN has a Continue button; re-entering or checking one submits on the last digit.
const pin = async (d, prefix, digits) => {
  for (const k of digits) await d.tap(`#${prefix}-key-${k}`);
  await d.settle(250);
  if (prefix === 'pin' && (await d.has('#pin-submit')) && !(await d.page.locator('[data-testid="pin-submit"]').filter({ visible: true }).first().isDisabled())) await d.tap('#pin-submit');
  await d.settle(250);
};

add('6 Alerts', async (d, step) => {
  await step('Settings: the phone notifications switch is on by default; notifications say "not available in the web preview"', async () => {
    await openSheet(d, 'settings-notifications-row', 'settings-alerts'); await d.see('#settings-alerts-status'); await d.shot('settings-alerts');
  });
  await step('Settings: Bill reminders is on; set the lead time to 2 days, then back to 1 day', async () => {
    await d.see('#settings-bill-reminders'); await d.see('#settings-bill-lead-1');
    await d.tap('#settings-bill-lead-2'); await d.settle(300);
    await d.see('2 days before');
    await d.shot('settings-bill-lead'); await d.tap('#settings-bill-lead-1'); await d.settle(300);
  });
  await step('Home Coming up: the bell mutes and unmutes reminders for an item', async () => {
    await closeSheet(d); await d.tab('Home'); await d.see('#dashboard-upcoming');
    // Only costs have a bell; a run of just this section has only the salary, so there is nothing to toggle.
    if (!(await d.has('#upcoming-bell-0'))) { await openSheet(d, 'settings-notifications-row', 'settings-alerts'); return; }
    const bell = () => d.page.locator('[data-testid="upcoming-bell-0"]').filter({ visible: true }).first();
    const on = await bell().innerHTML(); // the icon: a bell, or a bell with a line through it
    await bell().click(); await d.settle(400);
    if ((await bell().innerHTML()) === on) throw new Error('bell did not switch the reminder off');
    await d.shot('home-bell-muted');
    await bell().click(); await d.settle(400);
    if ((await bell().innerHTML()) !== on) throw new Error('bell did not switch the reminder back on');
    await openSheet(d, 'settings-notifications-row', 'settings-alerts');
  });
  await step('set alert levels low (caution 5%, high 10%, card 20%) and save', async () => {
    await d.type('#settings-threshold-caution', '5'); await d.type('#settings-threshold-high', '10'); await d.type('#settings-threshold-card', '20'); await commit(d);
    await d.see('✓ Saved', { exact: false }); await d.shot('alerts-thresholds');
  });
  await step('Home shows the alerts card with debt and card alerts', async () => {
    await closeSheet(d); await d.tab('Home'); await d.see('#alerts-card'); await d.see('#alert-0'); await d.shot('home-alerts');
    const txt = await d.text('#alerts-card');
    if (!/debt|card|balance|cheque/i.test(txt)) throw new Error(`alerts card has no recognisable alert: ${txt.slice(0, 200)}`);
  });
  await step('wording is factual (no "you should")', async () => {
    const txt = await d.text('#alerts-card');
    if (/you should/i.test(txt)) throw new Error(`advice wording in alerts: ${txt}`);
  });
  await step('restore thresholds (40 / 50 / 80)', async () => {
    await openSheet(d, 'settings-notifications-row', 'settings-alerts'); await d.type('#settings-threshold-high', '50'); await d.type('#settings-threshold-caution', '40'); await d.type('#settings-threshold-card', '80'); await commit(d);
  });
  await step('Phone notifications off keeps the alerts card on Home (alerts always show in the app)', async () => {
    await d.type('#settings-threshold-caution', '5'); await d.type('#settings-threshold-high', '10'); await commit(d);
    await d.tap('#settings-notifications'); await d.settle(300);
    await closeSheet(d); await d.tab('Home'); await d.see('#dashboard-screen'); await d.settle(300);
    await d.see('#alerts-card'); await d.shot('home-notifications-off');
    await openSheet(d, 'settings-notifications-row', 'settings-notifications'); await d.tap('#settings-notifications'); await d.settle(300);
    await closeSheet(d); await d.tab('Home'); await d.see('#alerts-card');
    await openSheet(d, 'settings-notifications-row', 'settings-alerts'); await d.type('#settings-threshold-high', '50'); await d.type('#settings-threshold-caution', '40'); await commit(d); await closeSheet(d);
  });
});

add('7 Profiles and appearance', async (d, step) => {
  await step('profile switcher lists "Me" with Add profile', async () => {
    await d.tab('Settings'); await d.tap('#profile-button'); await d.see('#profile-sheet'); await d.see('#profile-row-0'); await d.see('#profile-add');
    if (await d.has('#appearance-segmented-dark')) throw new Error('the profile switcher still has the appearance switch'); await d.shot('profile-sheet');
  });
  await step('add profile Layla -> her own wizard', async () => {
    await d.tap('#profile-add'); await d.type('#profile-name-input', 'Layla'); await d.tap('#profile-create');
    await d.see('#onboarding-profile-name'); await d.see('Setting up Layla'); await d.shot('layla-wizard');
  });
  await step("Layla's wizard: salary 9000 payday 1, balance 1000", async () => {
    await d.type('#onboarding-salary', '9000'); await d.tap('#onboarding-next'); await d.tap('#onboarding-payday'); await d.tap('#onboarding-payday-option-1');
    await d.tap('#onboarding-next'); await d.type('#onboarding-balance', '1000');
    for (let i = 0; i < 6 && !(await d.has('#onboarding-start')); i++) await d.tap('#onboarding-next');
    await d.tap('#onboarding-start'); await d.see('#dashboard-screen'); await d.see(/^Good .*, Layla$/); await d.shot('layla-home');
  });
  await step("Layla's data is separate (no Rent, no Car loan)", async () => {
    await d.tab('Plan'); await d.see('Salary'); await d.seeText('#plan-total-income', /9,000/);
    if (await d.has('Rent', { exact: true })) throw new Error("Layla's Plan shows Me's Rent");
    await d.shot('layla-plan');
  });
  await step('switch back to Me: data intact', async () => {
    await d.tab('Settings'); await d.tap('#profile-button'); await d.tap('#profile-row-0'); await d.see('#dashboard-screen'); await d.settle(400);
    await d.tab('Plan'); await d.see('Rent'); await d.seeText('#plan-total-income', /18,000/); await d.shot('me-plan-after-switch');
  });
  await step('rename Layla to "Layla K" in Manage profiles', async () => {
    await d.tab('Settings'); await d.tap('#settings-profile'); await d.see('#profiles-screen');
    await d.tap('#profile-edit-1'); await d.type('#profile-edit-name-input', 'Layla K'); await d.tap('#profile-edit-save');
    await d.see('Layla K'); await d.shot('profiles-renamed');
  });
  await step('delete Layla K with the typed name (any profile can be deleted)', async () => {
    await d.tap('#profile-delete-1'); await d.see('#profile-delete-sheet'); await d.type('#profile-delete-input', 'Layla K');
    await d.tap('#profile-delete-confirm'); await d.notSee('Layla K', { exact: true });
  });
  await step('Appearance: Dark, Light, System with screenshots (Settings and Home)', async () => {
    await d.back(); await d.tap('#settings-appearance-row'); await d.see('#settings-appearance-dark'); await d.see('#appearance-preview');
    for (const v of ['dark', 'light', 'system']) {
      await d.tap(`#settings-appearance-${v}`); await d.settle(300); await d.shot(`settings-${v}`);
    }
    await d.tap('#settings-appearance-dark'); await closeSheet(d); await d.tab('Home'); await d.settle(300); await d.shot('home-dark');
    await d.tab('Month'); await d.settle(300); await d.shot('month-dark');
    await d.tab('Plan'); await d.settle(300); await d.shot('plan-dark');
    await setAppearance(d, 'light'); await d.tab('Home'); await d.settle(300); await d.shot('home-light');
  });
  await step('App colour: green for everyone; the others are Pro (Ocean and Calm change the top of Home)', async () => {
    const field = async () => { await d.tab('Home'); await d.settle(300); return d.loc('#dashboard-screen').evaluate((e) => getComputedStyle(e).backgroundColor); };
    const expect = async (rgb) => { const now = await field(); if (now !== rgb) throw new Error(`the top of Home is ${now}, expected ${rgb}`); };
    await expect('rgb(12, 74, 59)');
    if (process.env.EXPO_PUBLIC_PRO_PREVIEW !== '1') {
      await openSheet(d, 'settings-appearance-row', 'look-ocean'); await d.settle(400); await d.shot('app-colours'); await d.tap('#look-ocean'); await d.see('#pro-screen'); await d.notSee('#appearance-sheet'); await d.back();
      return expect('rgb(12, 74, 59)');
    }
    await setLook(d, 'ocean'); await expect('rgb(18, 56, 107)'); await d.shot('home-ocean');
    await setLook(d, 'calm'); await expect('rgb(255, 255, 255)'); await d.shot('home-calm');
    await setLook(d, 'green'); await expect('rgb(12, 74, 59)');
  });
});

add('8 Quick add', async (d, step) => {
  await step('+ button opens the sheet with three rows', async () => {
    await d.tab('Home'); await d.tap('#quick-add'); await d.see('#quick-add-sheet'); await d.see('#quick-add-income'); await d.see('#quick-add-cost'); await d.see('#quick-add-one-time'); await d.shot('quick-add-sheet');
  });
  await step('Recurring income row opens the income form; add Freelance 1000', async () => {
    await d.tap('#quick-add-income'); await d.see('#recurring-screen'); await d.see('New recurring income');
    await d.type('#recurring-name', 'Freelance'); await d.type('#recurring-amount', '1000'); await d.tap('#recurring-save-bottom'); await d.notSee('#recurring-screen');
  });
  await step('Recurring cost row opens the cost form', async () => {
    await d.tap('#quick-add'); await d.tap('#quick-add-cost'); await d.see('New recurring cost'); await d.back(); await d.notSee('#recurring-screen');
  });
  await step('One-time row opens the one-time form; add Coffee 12', async () => {
    await d.tap('#quick-add'); await d.tap('#quick-add-one-time'); await d.see('#transaction-screen');
    await d.type('#transaction-description', 'Coffee'); await d.type('#transaction-amount', '12'); await d.tap('#transaction-save-bottom'); await d.notSee('#transaction-screen');
  });
  await step('sheet closes when tapping outside', async () => {
    await d.tap('#quick-add'); await d.see('#quick-add-sheet');
    await d.page.getByLabel('Close', { exact: true }).first().click({ position: { x: 10, y: 10 } }); await d.notSee('#quick-add-sheet');
  });
});

add('8b Import: a free user gets one free import, then the Pro screen', async (d, step) => {
  // The web build has no EXPO_PUBLIC_PRO_PREVIEW, so this is a free user: one free import (research: import must be free
  // to try), then the screen explains import and offers Pro, and reads nothing. A Pro-preview build skips this section.
  let free = true;
  // Two years back, so the row changes no figure that later sections check.
  const SMS = `Purchase of AED 45.00 at CAREEM on 15-01-${new Date().getFullYear() - 2} 12:30 using card ending 1234. Avl Bal AED 2,345.10.`;
  await step('Plan > Import statements: a free user sees "Your first import is free" and the import actions', async () => {
    await d.tab('Plan'); await d.see('#plan-open-import'); await d.tap('#plan-open-import');
    await d.see('#import-screen');
    if (!(await d.has('#import-trial'))) { free = false; console.log('  (Pro-preview build: the free-user checks are skipped)'); await d.back(); return; }
    await d.see('#import-paste-sms'); if (await d.has('#import-unlock')) throw new Error('the free import must not show Unlock Pro');
    await d.shot('import-free-trial');
  });
  await step('the free import: paste a bank SMS, review it, import it', async () => {
    if (!free) return;
    await d.tap('#import-paste-sms'); await d.type('#import-sms-input', SMS); await d.tap('#import-read');
    await d.see('#review-screen'); await d.see('#review-row-0');
    await d.tap('#review-import'); await d.see('#import-done'); await d.tap('#review-done'); await d.see('#month-screen');
  });
  await step('after the free import: the Pro screen with no import actions', async () => {
    if (!free) return;
    await d.tab('Plan'); await d.tap('#plan-open-import'); await d.see('#import-screen');
    await d.see('#import-pro-badge'); await d.see('#import-unlock'); await d.see('#import-free-used'); await d.see('PDF statements');
    for (const id of ['import-choose-file', 'import-take-photo', 'import-choose-photo', 'import-paste-sms', 'import-sms-input', 'import-read']) {
      if (await d.has('#' + id)) throw new Error(`${id} must not show after the free import`);
    }
    await d.shot('import-pro-screen');
  });
  await step('Unlock Pro opens the Pro screen: what Pro adds; the web build has no store, so no buy button', async () => {
    if (!free) return;
    await d.tap('#import-unlock'); await d.see('#pro-screen'); await d.see('Statement import'); await d.see('Budget extras'); await d.see('Your colours');
    await d.see('#pro-unavailable'); if (await d.has('#pro-buy')) throw new Error('a buy button without a store');
    await d.shot('pro-screen');
    await d.back(); await d.see('#import-screen');
  });
  await step('quick add > Import is the Pro screen too (never parses)', async () => {
    if (!free) return;
    await d.back(); await d.see('#plan-screen');
    await d.tab('Home'); await d.tap('#quick-add'); await d.see('#quick-add-import'); await d.tap('#quick-add-import');
    await d.see('#import-screen'); await d.see('#import-unlock'); await d.back();
  });
});

add('9 Categories', async (d, step) => {
  await step('open Categories from Settings', async () => { await d.tab('Settings'); await d.tap('#settings-categories'); await d.see('#categories-screen'); await d.see('Housing'); await d.shot('categories'); });
  await step('add category "Pets"', async () => {
    await d.tap('#categories-add'); await d.type('#category-name', 'Pets'); await d.tap('#category-save'); await d.see('Pets'); await d.shot('categories-added');
  });
  await step('set a monthly limit on Pets, then clear it', async () => {
    await d.tap('Pets', { exact: true }); await d.type('#category-limit-input', '250'); await d.tap('#category-save');
    await d.see('Limit AED 250.00 a month'); await d.shot('categories-limit');
    await d.tap('Pets', { exact: true }); await d.type('#category-limit-input', ''); await d.tap('#category-save');
    await d.notSee('Limit AED 250.00 a month');
  });
  await step('rename Pets to "Pet care"', async () => {
    await d.tap('Pets', { exact: true }); await d.type('#category-name', 'Pet care'); await d.tap('#category-save'); await d.see('Pet care'); await d.notSee('Pets', { exact: true });
  });
  await step('empty name is refused', async () => {
    await d.tap('#categories-add'); await d.type('#category-name', ' '); await d.tap('#category-save'); await d.see('#category-name'); await d.tap('#category-cancel');
  });
  await step('new category is offered in an item form', async () => {
    await d.back(); await d.tab('Plan'); await d.tap('#plan-add-cost'); await d.tap('#recurring-category'); await d.see('Pet care'); await d.back();
  });
  await step('remove "Pet care"', async () => {
    await d.tab('Settings'); await d.tap('#settings-categories'); await d.tap('Pet care'); await d.alertPick('Remove'); await d.tap('#category-remove');
    await d.notSee('Pet care', { exact: true }); await d.clearAlerts(); await d.back();
  });
});

add('10 Lock (PIN)', async (d, step) => {
  await step('turn Lock on: set PIN 1234 and confirm it', async () => {
    await openLock(d); await d.tap('#settings-lock-toggle'); await d.see('#pin-prompt'); await d.shot('pin-set');
    await pin(d, 'pin', '1234'); await d.settle(300);
    await pin(d, 'pin', '1234'); await d.see('#settings-lock-change'); await d.shot('lock-on');
  });
  await step('app stays open right after setting the PIN', async () => { await d.see('#lock-settings-screen'); });
  await step('short background (10 s) does not lock', async () => { await d.backgroundFor(10_000); await d.see('#lock-settings-screen'); await d.notSee('#lock-screen'); });
  await step('background over 60 s re-locks; wrong PIN is refused; right PIN opens', async () => {
    await d.backgroundFor(65_000); await d.see('#lock-screen'); await d.shot('lock-screen');
    await pin(d, 'lock', '9999'); await d.see('#lock-message'); await d.notSee('#lock-settings-screen'); await d.shot('lock-wrong-pin');
    await pin(d, 'lock', '1234'); await d.see('#dashboard-screen'); await d.shot('unlocked');
  });
  await step('Forgot PIN sheet opens and cancels', async () => {
    await d.backgroundFor(65_000); await d.see('#lock-screen'); await d.tap('#lock-forgot'); await d.see('#lock-forgot-sheet'); await d.shot('lock-forgot'); await d.tap('#lock-forgot-cancel');
    await pin(d, 'lock', '1234'); await d.settle(300);
  });
  await step('Change PIN to 5678', async () => {
    await openLock(d); await d.tap('#settings-lock-change'); await d.see('#pin-prompt');
    await pin(d, 'pin', '1234'); await d.settle(300);
    await pin(d, 'pin', '5678'); await d.settle(300);
    await pin(d, 'pin', '5678'); await d.settle(400); await d.see('#settings-lock-change');
  });
  await step('turn Lock off (needs the PIN)', async () => {
    await d.tap('#settings-lock-toggle'); await d.see('#pin-prompt'); await pin(d, 'pin', '5678'); await d.settle(400);
    await d.notSee('#settings-lock-change'); await d.shot('lock-off');
    await d.backgroundFor(65_000); await d.notSee('#lock-screen');
  });
});

add('10b Home: pencils, Edit Home and Add a chart', async (d, step) => {
  const proBuild = process.env.EXPO_PUBLIC_PRO_PREVIEW === '1';
  const top = async (id) => (await d.page.locator(`[data-testid="${id}"]`).filter({ visible: true }).first().boundingBox()).y;
  // Sheets slide in: wait for that, then tap the dimmed backdrop.
  const closeHomeSheet = async () => { await d.settle(600); await d.page.mouse.click(8, 8); await d.settle(400); };
  await step('first visit tip "Tap the pencil to edit" shows on the balance card', async () => {
    await d.tab('Home'); await d.see('#dashboard-forecast'); await d.see('#tip-edit-balance'); await d.seeText('#tip-edit-balance', /Tap the pencil to edit/); await d.shot('home-tip');
  });
  await step('the pencil on the balance card opens the balance sheet and dismisses the tip', async () => {
    await d.tap('#edit-balance'); await d.see('#balance-sheet'); await d.settle(500); await d.shot('home-balance-sheet'); await closeHomeSheet();
    await d.notSee('#balance-sheet'); await d.notSee('#tip-edit-balance');
  });
  await step('tapping the big balance number opens the same sheet', async () => {
    await d.tap('#dashboard-balance-value'); await d.see('#balance-sheet'); await closeHomeSheet(); await d.notSee('#balance-sheet');
  });
  await step('the other pencils open their sheets: safe to spend, coming up, spending by category', async () => {
    for (const [pencil, sheet] of [['payday-toggle', 'payday-sheet'], ['edit-reminders', 'reminders-sheet'], ['edit-spending', 'spending-sheet']]) {
      await d.tap('#' + pencil); await d.see('#' + sheet); await closeHomeSheet(); await d.notSee('#' + sheet);
    }
  });
  await step('the range of the balance ahead is remembered', async () => {
    const on = (id) => d.loc(id).evaluate((e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)');
    await d.tap('#dashboard-see-ahead'); await d.tap('#ahead-range-1M'); await d.settle(300); await d.back(); await d.see('#dashboard-forecast');
    await d.tap('#dashboard-see-ahead'); await d.see('#ahead-screen'); await d.settle(300);
    if (!(await on('#ahead-range-1M')) || (await on('#ahead-range-3M'))) throw new Error('1 month was not remembered');
    await d.tap('#ahead-range-3M'); await d.settle(300); await d.back(); await d.see('#dashboard-forecast');
  });
  await step('Edit Home link at the bottom opens Edit Home with a row for every card', async () => {
    await d.tap('#home-edit-link'); await d.see('#home-edit-screen');
    for (const id of ['alerts', 'upcoming', 'budget', 'balance', 'categories', 'reports', 'backup', 'tiles', 'month', 'endOfMonth', 'year']) await d.see('#home-edit-row-' + id);
    await d.shot('edit-home');
  });
  await step('hide Spending by category: Home no longer shows it', async () => {
    await d.tap('#home-edit-toggle-categories'); await d.settle(300);
    await d.tap('#home-edit-done'); await d.see('#dashboard-screen'); await d.notSee('#dashboard-categories');
  });
  await step('move Balance down one place: it sits below Coming up', async () => {
    await d.tap('#home-edit-link'); await d.see('#home-edit-screen');
    await d.tap('#home-edit-down-balance'); await d.settle(300);
    await d.tap('#home-edit-done'); await d.see('#dashboard-upcoming');
    if ((await top('dashboard-forecast')) <= (await top('dashboard-upcoming'))) throw new Error('the balance should be below Coming up');
  });
  await step('add Income vs spending: it is on Home with a key and a scrub tooltip', async () => {
    await d.tap('#home-edit-link'); await d.see('#home-edit-screen');
    await d.tap('#home-edit-add-income-vs-spending'); await d.see('#home-edit-added-income-vs-spending'); await d.see('#home-edit-row-chart-income-vs-spending');
    await d.tap('#home-edit-done'); await d.see('#chart-card-income-vs-spending');
    await d.page.locator('[data-testid="chart-card-income-vs-spending"]').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.settle(300);
    await d.see('#chart-card-income-vs-spending-legend'); await d.seeText('#chart-card-income-vs-spending-legend', /Income.*Spending/s);
    const chart = d.page.locator('[data-testid="chart-card-income-vs-spending-chart"]').filter({ visible: true }).first();
    const box = await chart.boundingBox();
    await d.page.mouse.move(box.x + box.width * 0.4, box.y + 100); await d.page.mouse.down(); await d.settle(150);
    await d.see('#chart-card-income-vs-spending-tooltip'); await d.shot('home-income-vs-spending'); await d.page.mouse.up();
    if (await d.has('#chart-card-income-vs-spending-unlock')) throw new Error('Income vs spending is free: no Unlock Pro');
  });
  await step('add Savings rate (Pro): a free user sees a labelled SAMPLE and Unlock Pro, never own figures', async () => {
    await d.tap('#home-edit-link'); await d.see('#home-edit-screen');
    await d.tap('#home-edit-add-savings-rate'); await d.tap('#home-edit-done'); await d.see('#chart-card-savings-rate');
    await d.page.locator('[data-testid="chart-card-savings-rate"]').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.settle(300);
    if (proBuild) { if (await d.has('#chart-card-savings-rate-unlock')) throw new Error('a Pro build must not show Unlock Pro'); }
    else { await d.see('#chart-card-savings-rate-unlock'); await d.see('SAMPLE', { exact: true }); await d.shot('home-savings-sample'); }
  });
  await step('Reset to default: the card is back, charts are gone, the order is the original', async () => {
    await d.tap('#home-edit-link'); await d.see('#home-edit-screen'); await d.tap('#home-edit-reset'); await d.settle(300);
    await d.notSee('#home-edit-row-chart-savings-rate');
    await d.tap('#home-edit-done'); await d.see('#dashboard-categories');
    await d.notSee('#chart-card-income-vs-spending'); await d.notSee('#chart-card-savings-rate');
    if ((await top('dashboard-forecast')) >= (await top('dashboard-upcoming'))) throw new Error('the balance should be above Coming up again');
    await d.notSee('#dashboard-month-tiles');
  });
});

add('11 Settings: money, exports and backup', async (d, step) => {
  await step('Settings is a short list: the rows show their values and no long scroll is needed', async () => {
    await d.tab('Settings'); await d.see('#settings-list');
    for (const id of ['settings-profile', 'settings-appearance-row', 'settings-lock-row', 'settings-notifications-row', 'settings-money-row', 'settings-categories', 'settings-backups-row', 'settings-pro-row', 'settings-about-row']) await d.see('#' + id);
    const fits = await d.page.evaluate(() => { const r = document.querySelector('[data-testid="settings-about-row"]').getBoundingClientRect(); return r.bottom <= window.innerHeight + (window.innerHeight < 700 ? r.height : 0); }); // one row over is fine on a very short phone
    if (!fits) throw new Error('the About row is below the fold: Settings should fit one screen');
    await d.shot('settings-short');
  });
  await step('Money sheet: balance 7000 saves on blur and shows "Saved"', async () => {
    await d.tap('#settings-money-row'); await d.see('#money-sheet');
    await d.alertPick('I have it'); await d.type('#settings-balance', '7000'); await commit(d); await d.see('✓ Saved', { exact: false }); await d.seeText('#settings-balance-current', /7,000\.00/);
  });
  await step('buffer 2500 saves', async () => {
    await d.type('#settings-buffer', '2500'); await commit(d);
    if (await inputValue(d, 'settings-buffer') !== '2500.00') throw new Error('buffer field did not keep 2500.00');
  });
  await step('invalid amount shows an error and is not saved', async () => {
    await d.type('#settings-buffer', '12.345'); await commit(d); await d.see('Enter an amount like 1,500.00.');
    await d.type('#settings-buffer', '2500'); await commit(d);
  });
  await step('payday change to day 28 is shown', async () => {
    await d.tap('#settings-payday'); await d.tap('#settings-payday-option-28'); await d.settle(300); await d.see('Day 28', { exact: true });
  });
  await step('currency label save keeps the label', async () => {
    await d.type('#settings-currency', 'AED'); await commit(d); await closeSheet(d); await d.seeText('#settings-money-row', /AED 7,000\.00 · Day 28/);
  });
  await step('Home shows the new balance (what the cards owe comes off it; "By account" shows the main account at 7,000)', async () => {
    await d.tab('Home');
    if (await d.has('#dashboard-balance-breakdown')) {
      await d.tap('#dashboard-balance-breakdown'); await d.see('#balance-by-account');
      if ((await d.page.locator('[data-testid="balance-account-main"][aria-label$=": AED 7,000.00"]').count()) === 0) throw new Error('the main account is not AED 7,000.00 by account');
      await d.settle(600); await d.page.mouse.click(8, 8); await d.settle(400);
    } else await d.see('AED 7,000', { exact: true });
    await d.tab('Settings');
  });
  await step('Backups & export screen: tap backup and the one CSV export (no crash)', async () => {
    await d.tap('#settings-backups-row'); await d.see('#backups-screen');
    for (const id of ['settings-backup', 'settings-export-csv']) { await d.tap('#' + id); await d.settle(500); }
    for (const id of ['settings-export-debts-csv', 'settings-export-cheques-csv', 'settings-delete-all']) if (await d.has('#' + id)) throw new Error(`${id} should be gone from Settings`);
    await d.see('#backups-screen'); await d.shot('backups-after-exports');
  });
  await step('Restore button opens the picker without crashing', async () => { await d.tap('#settings-restore'); await d.settle(500); await d.see('#backups-screen'); await d.back(); await d.see('#settings-screen'); });
  await step('About shows version and the not-advice note', async () => { await d.tap('#settings-about-row'); await d.see('#settings-version'); await d.see('not financial advice'); await d.back(); await d.see('#settings-screen'); });
});

add('12 Delete profile', async (d, step) => {
  await step('Settings has no Delete all data; the data note points to Manage profiles', async () => {
    await d.tab('Settings'); await d.tap('#settings-backups-row'); await d.notSee('Delete all data'); await d.seeText('#settings-data-note', /Manage profiles/); await d.back(); await d.see('#settings-screen');
  });
  await step('the only profile can be deleted: cancel keeps it', async () => {
    await d.tap('#settings-profile'); await d.see('#profiles-screen'); await d.tap('#profile-delete-0'); await d.see('#profile-delete-sheet');
    await d.see('only profile'); await d.shot('delete-only-profile');
    await d.tap('#profile-delete-cancel'); await d.see('#profiles-screen');
  });
  await step('typed name deletes it -> a fresh Me starts at the wizard', async () => {
    await d.tap('#profile-delete-0'); await d.type('#profile-delete-input', 'Me'); await d.tap('#profile-delete-confirm');
    await d.see('#onboarding-screen'); await d.see('Welcome', { exact: true }); await d.shot('after-delete-profile');
  });
  await step('skip every step -> empty Home, Plan, Month, Debts', async () => {
    for (let i = 0; i < 6 && !(await d.has('#onboarding-start')); i++) await d.tap('#onboarding-next');
    await d.tap('#onboarding-start'); await d.see('#dashboard-screen'); await d.see('Welcome to Money Planner'); await d.shot('empty-home');
    await d.tab('Plan'); await d.see('Plan your regular money'); await d.shot('empty-plan');
    await d.tab('Month'); await d.see('Nothing in this month yet.'); await d.shot('empty-month');
    await d.tab('Plan'); await d.tap('#plan-open-debts'); await d.see('Track what you owe'); await d.shot('empty-debts');
  });
});

// Runs only on a Pro-preview web build (EXPO_PUBLIC_PRO_PREVIEW=1 npm run walkthrough); on the normal free build it checks
// that the Pro screen shows (section 8b covers it in detail) and passes without importing. Runs last, on the fresh empty profile.
add('13 Import (Pro preview build only)', async (d, step) => {
  let pro = false;
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const SMS = `Purchase of AED 45.00 at CAREEM on ${dd}-${mm}-${today.getFullYear()} 12:30 using card ending 1234. Avl Bal AED 2,345.10.`;
  const CSV = `Date,Description,Debit,Credit,Balance\n${dd}/${mm}/${today.getFullYear()},SALARY ACME,,"1,000.00","1,000.00"\n${dd}/${mm}/${today.getFullYear()},COFFEE BEAN DUBAI,12.50,,987.50\n`;
  const aria = async (id) => (await d.loc(id).getAttribute('aria-label')) ?? '';
  const openImport = async () => { await d.tab('Plan'); await d.tap('#plan-open-import'); await d.see('#import-screen'); };
  /** Imports the open review and goes to Month. */
  const finish = async () => { await d.tap('#review-import'); await d.see('#import-done'); await d.shot('import-done'); await d.tap('#review-done'); await d.see('#month-screen'); };
  const pickCsv = async (name, text) => {
    const [chooser] = await Promise.all([d.page.waitForEvent('filechooser', { timeout: 5000 }), d.tap('#import-choose-file')]);
    await chooser.setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
    await d.see('#review-screen');
  };

  await step('Plan > Import statements opens; a free build shows the Pro screen, a Pro build the import actions', async () => {
    await openImport();
    pro = await d.has('#import-choose-file');
    if (!pro) { await d.see('#import-unlock'); console.log('  (free build: the Pro import steps are skipped; run with EXPO_PUBLIC_PRO_PREVIEW=1 to cover them)'); await d.back(); return; }
    for (const id of ['import-take-photo', 'import-choose-photo', 'import-paste-sms']) await d.see('#' + id);
    if (await d.has('#import-unlock')) throw new Error('a Pro user must not see Unlock Pro');
    await d.shot('import-pro-actions');
  });
  await step('Month starts empty', async () => {
    if (!pro) return;
    await d.back(); await d.tab('Month'); await d.see('Nothing in this month yet.');
  });
  await step('paste a bank SMS: review lists it, import it, Month shows it', async () => {
    if (!pro) return;
    await openImport(); await d.tap('#import-paste-sms'); await d.type('#import-sms-input', SMS); await d.tap('#import-read');
    await d.see('#review-screen'); await d.see('#review-row-0'); await d.seeText('#review-summary', /Import 1 item · AED 45 spending · AED 0 income/); await d.shot('import-review-sms');
    await finish();
    await d.see('CAREEM');
    if (!/AED 45\.00/.test(await aria('#month-spent'))) throw new Error(`Month spent is "${await aria('#month-spent')}", expected AED 45.00`);
  });
  await step('choose a CSV file (debit and credit columns): Month moves by exactly its rows', async () => {
    if (!pro) return;
    await openImport(); await pickCsv('bank.csv', CSV);
    await d.seeText('#review-summary', /Import 2 items · AED 12\.50 spending · AED 1,000 income/); await d.shot('import-review-csv');
    await finish();
    await d.see('COFFEE BEAN');
    const spent = await aria('#month-spent'); const income = await aria('#month-income');
    if (!/AED 57\.50/.test(spent)) throw new Error(`Month spent is "${spent}", expected AED 57.50`);
    if (!/AED 1,000\.00/.test(income)) throw new Error(`Month income is "${income}", expected AED 1,000.00`);
  });
  await step('the same CSV again: its rows are unticked as duplicates and nothing can be imported', async () => {
    if (!pro) return;
    await openImport(); await pickCsv('bank.csv', CSV);
    await d.see('Duplicate?'); await d.seeText('#review-summary', /Import 0 items/);
    if ((await d.loc('#review-import').getAttribute('aria-disabled')) !== 'true') throw new Error('Import selected must be disabled when every row is a duplicate');
    await d.shot('import-duplicates');
    await d.back(); await d.back();
  });
  await step('a statement row that is a cheque you added: the app asks, links it, and the match can be changed later', async () => {
    if (!pro) return;
    await d.tab('Plan'); await d.tap('#plan-open-cheques'); await d.tap('#cheques-add'); await d.see('#cheque-screen');
    await d.type('#cheque-payee', 'School'); await d.type('#cheque-amount', '900'); await d.type('#cheque-date', iso(0)); await d.tap('#cheque-save-bottom'); await d.see('School'); await d.back();
    const ROWS = `Date,Description,Debit,Credit,Balance\n${dd}/${mm}/${today.getFullYear()},CHQ 000451,900.00,,100.00\n${dd}/${mm}/${today.getFullYear()},CAREEM,45.00,,55.00\n${dd}/${mm}/${today.getFullYear()},BOOK SHOP,30.00,,25.00\n`;
    // The review left with Back is still open: the app asks before it is replaced.
    await openImport(); await d.alertPick('Replace'); await pickCsv('bank.csv', ROWS); await d.clearAlerts();
    await d.see('Check this match (1)'); await d.see('Cheque to School?'); await d.seeText('#review-summary', /Import 1 item · AED 30 spending/); await d.shot('import-match-check');
    await d.tap('#review-match-change-0'); await d.see('#match-sheet'); await d.see('#match-none'); await d.settle(500); await d.shot('import-match-sheet');
    await d.tap('#match-save'); await d.see('Matched with your records (1)'); await d.settle(500); await d.shot('import-matched');
    await finish();
    await d.tab('Plan'); await d.tap('#plan-open-cheques'); await d.tap('School'); await d.see('#cheque-screen'); await d.seeText('#matched-line-0', /CHQ 000451/); await d.shot('cheque-matched');
    await d.tap('#matched-change-0'); await d.tap('#match-none'); await d.settle(400); await d.tap('#match-save'); await d.see('#cheques-screen');
    await d.tap('#cheque-open-0'); await d.see('#cheque-screen'); await d.notSee('#matched-line-0'); await d.alertPick('Delete'); await d.tap('#cheque-delete'); await d.see('#cheques-screen'); await d.notSee('School'); await d.clearAlerts(); await d.back();
    // The row became an item of its own.
    await d.tab('Month'); await d.tap('CHQ 000451'); await d.see('#match-imported'); await d.shot('imported-item-match'); await d.alertPick('Delete'); await d.tap('#transaction-delete'); await d.see('#month-screen'); await d.notSee('CHQ 000451'); await d.clearAlerts();
  });
});

add('14 Accounts (milestone 3b)', async (d, step) => {
  const proBuild = process.env.EXPO_PUBLIC_PRO_PREVIEW === '1';
  const aria = async (id) => (await d.loc(id).getAttribute('aria-label')) ?? '';
  const closeHomeSheet = async () => { await d.settle(600); await d.page.mouse.click(8, 8); await d.settle(400); };
  await step('Settings > Accounts lists the main account; rename it "ENBD current"', async () => {
    await d.tab('Settings'); await d.tap('#settings-accounts'); await d.see('#accounts-screen'); await d.see('#account-main'); await d.shot('accounts');
    await d.tap('#account-main'); await d.type('#account-name', 'ENBD current'); await d.tap('#account-save');
    await d.see('ENBD current'); await d.settle(600); await d.shot('accounts-renamed');
  });
  await step('Add: choose what it is; a credit card continues to the card form (free)', async () => {
    await d.tap('#accounts-add'); await d.see('#account-kind');
    await d.tap('#account-kind'); await d.tap('#account-kind-option-card'); await d.see('#account-debt-note'); await d.shot('accounts-add-kind');
    await d.tap('#account-save'); await d.see('#debt-screen');
    await d.back(); await d.see('#accounts-screen');
  });
  await step('free: a bank account shows what Pro adds; Pro: add "Savings" with AED 500', async () => {
    await d.clearAlerts();
    await d.tap('#accounts-add');
    await d.tap('#account-kind'); await d.tap('#account-kind-option-bank');
    await d.type('#account-name', 'Savings'); await d.type('#account-balance', '500');
    if (!proBuild) {
      await d.tap('#account-save'); await d.see('#pro-screen');
      // The account form closed, so nothing covers the Pro screen (it did before).
      await d.notSee('#account-save'); // waits for the pop-up's fade-out
      await d.back(); await d.see('#accounts-screen');
      return;
    }
    await d.tap('#account-save');
    await d.see('Savings'); await d.settle(600); await d.shot('accounts-added');
  });
  await step('Home: the balance sheet shows the balance by account (Pro, with a second account)', async () => {
    await d.back(); await d.tab('Home');
    // After "Delete profile" Home is the empty welcome screen: add a salary so the balance card shows.
    if (!(await d.has('#edit-balance'))) {
      await d.tap('#dashboard-add-salary'); await d.type('#recurring-name', 'Salary'); await d.type('#recurring-amount', '9000'); await d.tap('#recurring-save-bottom');
      await d.tab('Home');
    }
    if (proBuild) { await d.see('#dashboard-balance-breakdown'); await d.tap('#dashboard-balance-breakdown'); } else await d.tap('#edit-balance');
    await d.see('#balance-sheet');
    if (proBuild) {
      await d.see('#balance-by-account');
      if ((await d.page.locator('[aria-label="Savings: AED 500.00"]').count()) === 0) throw new Error('Savings: AED 500.00 not shown by account');
      await d.shot('home-balance-by-account');
    } else if ((await d.page.locator('[aria-label="Savings: AED 500.00"]').count()) > 0) throw new Error('a free user has a second bank account');
    await closeHomeSheet();
  });
  await step('Pro: Move money from the + button is not spending or income in Month', async () => {
    if (!proBuild) return;
    await d.tab('Month'); const spent = await aria('#month-spent'); const income = await aria('#month-income');
    await d.tap('#quick-add'); await d.tap('#quick-add-transfer'); await d.see('#transfer-screen');
    await d.type('#transfer-amount', '100'); await d.shot('transfer'); await d.tap('#transfer-save');
    await d.tab('Month');
    if ((await aria('#month-spent')) !== spent || (await aria('#month-income')) !== income) throw new Error('a transfer changed Month spending or income');
    // The money moved (developer, 2026-11-24: balances stayed the same): Savings went from AED 500 to AED 600.
    await d.tab('Settings'); await d.tap('#settings-accounts');
    const sav = await d.page.locator('[aria-label^="Savings, Bank account, AED 600.00"]').count();
    if (sav === 0) throw new Error('Move money did not change the Savings balance');
    await d.back();
  });
  await step('Pro: "Paid" on Home asks which account, uses it and can be undone; a cheque remembers its account', async () => {
    if (!proBuild) return;
    const iso = (n) => { const x = new Date(Date.now() + n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const row = async (name) => d.page.locator('[data-testid^="dashboard-upcoming-"]').filter({ visible: true }).evaluateAll((els, x) => els.findIndex((e) => e.innerText.includes(x)), name);
    // In the full walkthrough earlier parts have used up the salary: this brings its own income and takes it away again.
    await d.tab('Plan'); await d.tap('#plan-add-income'); await d.type('#recurring-name', 'Bonus'); await d.type('#recurring-amount', '700');
    await d.type('#recurring-day', String(Number(iso(5).slice(8)))); await d.tap('#recurring-save-bottom'); await d.see('#plan-screen');
    await d.tab('Home'); await d.see('Bonus');
    await d.tap(`#upcoming-paid-${await row('Bonus')}`); await d.see('Received into which account?'); await d.settle(500); await d.shot('home-received-into');
    await d.alertPick('No, add it'); // The balance was typed today: is it already in it?
    await d.tapIn('paid-from-sheet', 'Savings'); await d.see(/Bonus marked as received into Savings/); await d.settle(400); await d.shot('home-received-undo');
    await d.tap('Undo');
    await d.tab('Plan'); await d.tap('#plan-open-cheques'); await d.tap('#cheques-add'); await d.see('#cheque-screen');
    await d.type('#cheque-payee', 'Dentist'); await d.type('#cheque-amount', '100'); await d.type('#cheque-date', iso(3));
    await d.tap('#cheque-from'); await d.tapIn('cheque-from-options', 'Savings'); await d.settle(400); await d.shot('cheque-from'); await d.tap('#cheque-save-bottom');
    await d.see('Dentist'); await d.tab('Home'); await d.see('Cheque to Dentist'); await d.alertPick('No, take it off');
    await d.tap(`#upcoming-paid-${await row('Dentist')}`); await d.see(/Cheque to Dentist marked as cleared from Savings/); await d.tap('Undo');
    await d.alertPick('Delete');
    await d.see('Cheque to Dentist'); await d.tap(`#dashboard-upcoming-${await row('Dentist')}`); await d.tap('#cheque-delete'); await d.see('#dashboard-screen'); await d.notSee('Cheque to Dentist');
    await d.tap(`#dashboard-upcoming-${await row('Bonus')}`); await d.tap('#recurring-delete'); await d.see('#dashboard-screen'); await d.notSee('Bonus'); await d.clearAlerts();
  });
  await step('Pro: pay a card from Savings: the amount due is filled in and nothing is owed after; then change the account', async () => {
    if (!proBuild) return;
    const iso = (n) => { const x = new Date(Date.now() + n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    await d.tab('Plan'); await d.tap('#plan-open-debts'); await d.tap('#debts-add-card'); await d.see('#debt-screen');
    await d.type('#debt-name', 'Bank Visa'); await d.type('#debt-limit', '10000'); await d.type('#debt-balance', '200');
    // Due within a few days, so it is in Coming up.
    await d.type('#debt-day', String(Number(iso(4).slice(8)))); await d.tap('#debt-save-bottom'); await d.see('#debts-screen');
    await d.tab('Home'); await d.see('Bank Visa payment');
    const n = await d.page.locator('[data-testid^="dashboard-upcoming-"]').filter({ visible: true }).evaluateAll((els) => els.findIndex((e) => /Bank Visa/.test(e.innerText)));
    await d.tap(`#upcoming-paid-${n}`); await d.see('#paid-from-sheet'); await d.see('#paid-from-1'); await d.settle(500); await d.shot('home-paid-from');
    await closeHomeSheet();
    await d.tab('Plan'); if (!(await d.has('#debts-screen'))) await d.tap('#plan-open-debts'); await d.see('#debts-screen'); await d.tap('Bank Visa'); await d.see('#debt-summary'); await d.shot('card-to-pay');
    await d.tap('#debt-log-payment');
    const amount = await d.page.locator('[data-testid="debt-payment-amount"]').filter({ visible: true }).first().inputValue();
    if (amount !== '200.00') throw new Error(`amount filled in is "${amount}"`);
    await d.tap('#debt-payment-from'); await d.tapIn('debt-payment-from-options', 'Savings'); await d.settle(400); await d.shot('card-pay-from');
    await d.tap('#debt-payment-save'); await d.seeText('#debt-log-item-0', /from Savings/); await d.seeText('#debt-summary', /Balance\s*AED 0\.00/); await d.seeText('#card-statement-state', /Paid and closed|Nothing left to pay so far/); await d.shot('card-paid');
    await d.tap('#debt-log-edit-0'); await d.tap('#debt-payment-from'); await d.tapIn('debt-payment-from-options', 'ENBD current'); await d.tap('#debt-payment-save');
    await d.seeText('#debt-log-item-0', /from ENBD current/);
    // A card statement brought in: its purchases are on the card's next statement, each one opens.
    await d.back(); await d.back(); await d.tap('#plan-open-import'); await d.see('#import-screen');
    const [y, m, dd] = iso(0).split('-');
    const CARD = ['IKEA DUBAI FESTIVAL CITY,349.00', 'NOON.COM ORDER,120.50', 'SPINNEYS MARINA,88.25', 'TALABAT DUBAI,54.00', 'SHELL SERVICE STATION,95.00'].reduce((t, x) => `${t}${dd}/${m}/${y},${x},\n`, 'Date,Description,Debit,Credit\n');
    await d.alertPick('Replace');
    const [chooser] = await Promise.all([d.page.waitForEvent('filechooser', { timeout: 5000 }), d.tap('#import-choose-file')]);
    await chooser.setFiles({ name: 'visa-card.csv', mimeType: 'text/csv', buffer: Buffer.from(CARD) });
    await d.see('#review-screen'); await d.tap('#review-target'); await d.tapIn('review-target-sheet', 'Bank Visa'); await d.settle(500); await d.alertPick('Yes, add them'); await d.tap('#review-import'); await d.see('#import-done'); await d.tap('#review-open-card');
    await d.see('#card-statement');
    // The last statement comes first, with the open one under "next"; when the card was added after its due date, the open one comes first.
    if (await d.has('#card-statement-next')) { await d.seeText('#card-statement-next', /AED 706\.75/); await d.tap('#card-statement-later'); }
    else await d.seeText('#card-statement-state', /AED 200\.00 paid, AED 706\.75 left so far/);
    await d.see('See all 5'); await d.shot('card-statement-open');
    // All bought on one day, so any of them can be the fifth.
    await d.tap('#card-statement-all'); await d.see('IKEA DUBAI FESTIVAL CITY');
    await d.tap('#card-statement-item-0'); await d.see('#transaction-screen'); await d.back(); await d.see('#card-statement');
    // The later sections count spending from nothing: take the purchases away again.
    for (let n = 5; n > 0; n--) { await d.see(`What it was for (${n})`); await d.alertPick('Delete'); await d.tap('#card-statement-item-0'); await d.see('#transaction-screen'); await d.tap('#transaction-delete'); await d.notSee('#transaction-screen'); await d.see('#card-statement'); }
    await d.see('What it was for (0)'); await d.clearAlerts();
    // Back never lands on the finished import's empty review.
    await d.back(); await d.see('#import-screen'); await d.back(); await d.tap('#plan-open-debts'); await d.tap('Bank Visa'); await d.see('#card-statement');
    await d.alertPick('Delete'); await d.tap('#debt-delete'); await d.see('#debts-screen'); await d.clearAlerts(); await d.back();
  });
});

add('15 Budget (B2)', async (d, step) => {
  const proBuild = process.env.EXPO_PUBLIC_PRO_PREVIEW === '1';
  const spend = async (what, amount, cat) => {
    await d.tap('#quick-add'); await d.tap('#quick-add-one-time'); await d.see('#transaction-screen');
    await d.type('#transaction-description', what); await d.type('#transaction-amount', amount);
    await d.tap('#transaction-category'); await d.tap(`#transaction-category-option-${cat}`);
    await d.tap('#transaction-save-bottom'); await d.notSee('#transaction-screen');
  };
  await step('Budget tab (between Month and Plan) starts with the setup card', async () => {
    await d.tab('Budget'); await d.see('#budget-screen'); await d.see('#budget-empty');
    await d.shot('budget-empty');
  });
  // Runs after other sections (the payday depends on which salary exists) and on any date: nothing here assumes a day.
  await step('setup step 1: payday to payday, with this period shown', async () => {
    await d.tap('#budget-setup-start'); await d.see('#budget-setup-screen'); await d.see('Step 1 of 3');
    await d.seeText('#budget-setup-period-now', /This period: \d+ [A-Z][a-z]{2} – \d+ [A-Z][a-z]{2}/);
    await d.shot('budget-setup-period');
  });
  await step('setup step 2: amounts, Left to plan follows them', async () => {
    await d.tap('#budget-setup-next'); await d.see('Step 2 of 3'); await d.see('Bills are done for you.');
    await d.type('#budget-setup-amount-groceries', '1200');
    await d.type('#budget-setup-amount-dining', '600');
    await d.type('#budget-setup-amount-shopping', '500');
    await d.seeText('#budget-setup-left', /(Left to plan after this|Planned more than your income by): AED/);
    await d.shot('budget-setup-amounts');
  });
  await step('setup step 3: done, then the Budget tab shows what is left', async () => {
    await d.tap('#budget-setup-next'); await d.see('Step 3 of 3'); await d.see('#budget-setup-done');
    await d.seeText('#budget-setup-done', /3 categories have a budget: AED 2,300\.00/);
    await d.see('#budget-setup-safe'); await d.seeText('#budget-setup-safe-now', /Safe to spend now: /);
    const safeText = () => d.page.locator('[data-testid="budget-setup-safe-now"]').filter({ visible: true }).first().textContent();
    const off = await safeText();
    await d.tap('#budget-setup-safe-toggle'); await d.settle(400);
    if ((await safeText()) === off) throw new Error('Safe to spend did not follow the choice');
    await d.shot('budget-setup-done');
    // Back to the default: the later sections read Safe to spend without the budgets.
    await d.tap('#budget-setup-safe-toggle'); await d.settle(400);
    await d.tap('#budget-setup-next'); await d.see('#budget-screen'); await d.see('#budget-hero');
    await d.seeText('#budget-hero', /of (AED )?2,300/);
  });
  await step('spending shows on the bars: on track, spending fast, over budget', async () => {
    await spend('Carrefour', '10', 'groceries'); await spend('Dinner', '580', 'dining'); await spend('Mall', '640', 'shopping');
    await d.tab('Budget'); await d.see('#budget-group-everyday');
    const label = async (id) => d.page.locator(`[data-testid="${id}"]`).filter({ visible: true }).first().getAttribute('aria-label');
    if (!/On track/.test(await label('budget-cat-groceries'))) throw new Error('groceries should be on track: ' + (await label('budget-cat-groceries')));
    // 97% used: spending fast, unless today is in the last days of the period.
    if (!/Spending fast|On track/.test(await label('budget-cat-dining'))) throw new Error('dining should be spending fast: ' + (await label('budget-cat-dining')));
    if (!/AED 140\.00 over/.test(await label('budget-cat-shopping'))) throw new Error('shopping should be 140 over: ' + (await label('budget-cat-shopping')));
    await d.page.evaluate(() => window.scrollTo(0, 0)); await d.shot('budget-light');
    await d.see('#budget-left-to-plan'); await d.shot('budget-light-groups');
  });
  await step('category sheet: amount, history, group, carry over (Pro)', async () => {
    await d.tap('#budget-cat-dining'); await d.see('#budget-sheet'); await d.see('#budget-sheet-history');
    if (proBuild) await d.see('#budget-sheet-rollover'); else await d.see('#budget-sheet-rollover-pro');
    await d.shot('budget-sheet');
    await d.type('#budget-sheet-amount', '700'); await d.tap('#budget-sheet-save'); await d.notSee('#budget-sheet');
    const l = await d.page.locator('[data-testid="budget-cat-dining"]').filter({ visible: true }).first().getAttribute('aria-label');
    if (!/left of AED 700\.00/.test(l)) throw new Error('dining budget not saved: ' + l);
  });
  await step('a category without a budget can get one', async () => {
    await d.see('#budget-unbudgeted'); await d.tap('#budget-add-transport'); await d.see('#budget-sheet');
    await d.type('#budget-sheet-amount', '400'); await d.tap('#budget-sheet-save'); await d.see('#budget-cat-transport');
  });
  await step('the period before has no budget (budgets start when set); next period repeats them', async () => {
    await d.tap('#budget-prev'); await d.see('#budget-today'); await d.see('#budget-empty-past'); await d.shot('budget-past');
    await d.tap('#budget-today'); await d.notSee('#budget-today');
    await d.tap('#budget-next'); await d.seeText('#budget-left', /2,800/); await d.seeText('#budget-pace', /On track/);
    await d.tap('#budget-today');
  });
  await step('dark mode', async () => {
    await setAppearance(d, 'dark'); await d.tab('Budget'); await d.page.evaluate(() => window.scrollTo(0, 0)); await d.shot('budget-dark');
    await d.tap('#budget-cat-groceries'); await d.see('#budget-sheet'); await d.settle(600); await d.shot('budget-sheet-dark'); await closeSheet(d); await d.notSee('#budget-sheet');
    await d.tab('Budget'); await d.tap('#budget-plan-it'); await d.see('#budget-setup-screen'); await d.see('Step 2 of 3');
    await d.shot('budget-setup-amounts-dark');
    const wide = await d.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (wide) throw new Error('the setup amounts scroll sideways'); await d.back();
    await setAppearance(d, 'light');
  });
});

add('16 Budget on Home, quick add, alerts and notes (B3)', async (d, step) => {
  // Follows section 15: groceries 1,200 (10 spent), dining 700 (580 spent), shopping 500 (640 spent), transport 400.
  const keys = async (s) => { for (const k of s) await d.tap(`#quick-key-${k === '.' ? 'dot' : k}`); };
  await step('Home shows the Budget card: what is left and the bar', async () => {
    await d.tab('Home'); await d.see('#home-budget-card');
    await d.seeText('#home-budget-left', /AED [\d,]+(\.\d\d)? (left|over)/);
    await d.page.locator('[data-testid="home-budget-card"]').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.shot('home-budget');
    await d.tap('#home-budget-card'); await d.see('#budget-screen');
  });
  await step('quick add: number pad, chips with what is left, Save, then Undo', async () => {
    await d.tab('Home'); await d.tap('#quick-add'); await d.see('#quick-cost'); await d.see('#quick-cost-cat-groceries');
    await keys('45.5'); await d.seeText('#quick-cost-amount', /45\.5/);
    await d.tap('#quick-cost-cat-groceries'); await d.shot('quick-add-cost');
    await d.tap('#quick-cost-save'); await d.notSee('#quick-add-sheet');
    await d.seeText('#quick-cost-undo', /AED 45\.50 added to Groceries · AED 1,144\.50 left this period/); await d.shot('quick-add-undo');
    await d.tap('#undo-button'); await d.notSee('#quick-cost-undo');
    await d.tab('Budget'); await d.seeText('#budget-cat-groceries', /1,190/);
  });
  await step('quick add: money back is a refund in the category', async () => {
    await d.tab('Home'); await d.tap('#quick-add'); await d.tap('#quick-cost-refund'); await d.see('Money back');
    await keys('40'); await d.tap('#quick-cost-cat-shopping'); await d.tap('#quick-cost-save');
    await d.seeText('#quick-cost-undo', /AED 40\.00 back in Shopping · AED 100\.00 over this period/);
  });
  await step('alerts: over budget and at 80% show on Home', async () => {
    await d.tab('Home'); await d.see('#alerts-card'); await d.see(/Shopping is over budget/); await d.see(/Dining & Coffee is at 8\d% of its budget/);
    await d.page.locator('[data-testid="alerts-card"]').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.shot('home-budget-alerts');
  });
  await step('the alerts can be turned off for one category', async () => {
    await d.tab('Budget'); await d.tap('#budget-cat-shopping'); await d.see('#budget-sheet-alerts');
    await d.tap('#budget-sheet-alerts'); await d.tap('#budget-sheet-save'); await d.notSee('#budget-sheet');
    await d.tab('Home'); await d.see(/Dining & Coffee is at 8\d% of its budget/); await d.notSee(/Shopping is over budget/);
  });
  await step('a note for this period', async () => {
    await d.tab('Budget'); await d.type('#budget-note-input', 'Eid gifts and the car service');
    await d.page.keyboard.press('Tab'); await d.see('Note saved.'); await d.shot('budget-note');
    await d.tap('#budget-next'); await d.notSee('Eid gifts and the car service'); await d.tap('#budget-today');
    await d.tab('Home'); await d.tab('Budget'); await d.see('#budget-note-input');
    const v = await d.page.locator('[data-testid="budget-note-input"]').filter({ visible: true }).first().inputValue();
    if (v !== 'Eid gifts and the car service') throw new Error('note not kept: ' + v);
  });
  await step('dark mode', async () => {
    await setAppearance(d, 'dark'); await d.tab('Home'); await d.see('#home-budget-card');
    await d.page.locator('[data-testid="home-budget-card"]').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.shot('home-budget-dark');
    await d.tap('#quick-add'); await d.see('#quick-cost'); await keys('12'); await d.tap('#quick-cost-cat-dining'); await d.settle(400); await d.shot('quick-add-cost-dark');
    await closeSheet(d); await d.notSee('#quick-add-sheet');
    await setAppearance(d, 'light');
  });
});

add('17 Goals, set-aside and Pro budget items (B4)', async (d, step) => {
  const proBuild = process.env.EXPO_PUBLIC_PRO_PREVIEW === '1';
  const scrollTo = async (id) => { await d.page.locator(`[data-testid="${id}"]`).filter({ visible: true }).first().scrollIntoViewIfNeeded(); await d.settle(300); };
  await step('Budget tab has Savings & goals; it opens Goals with the ready-made tiles', async () => {
    await d.tab('Budget'); await d.see('#budget-goals'); await scrollTo('budget-goals'); await d.shot('budget-goals-empty');
    await d.tap('#budget-goals-start'); await d.see('#goals-screen'); await d.see('#goals-start-school'); await d.see('#goals-start-custom');
    if (!proBuild) await d.see('#goals-limit');
    await d.shot('goals-empty');
  });
  await step('start School fees: name filled in, next September, then the monthly amount', async () => {
    await d.tap('#goals-start-school'); await d.see('#goal-sheet');
    const name = await d.page.locator('[data-testid="goal-name"]').filter({ visible: true }).first().inputValue();
    if (name !== 'School fees') throw new Error('ready-made name missing: ' + name);
    await d.type('#goal-target', '9000'); await d.shot('goal-sheet');
    await d.tap('#goal-save'); await d.notSee('#goal-sheet');
    await d.see(/AED [\d,]+ a month/);
  });
  await step('Add to goal with Undo and a milestone; using more than it holds is refused', async () => {
    await d.tapLabel('Add to School fees'); await d.see('#goal-move-sheet');
    await d.type('#goal-move-amount', '4500'); await d.tap('#goal-move-save'); await d.notSee('#goal-move-sheet');
    await d.seeText('#goal-undo', /AED 4,500\.00 added to School fees · halfway there/); await d.shot('goals-added');
    await d.tapLabel('Use from School fees'); await d.type('#goal-move-amount', '5000'); await d.tap('#goal-move-save');
    await d.seeText('#goal-move-error', /more than this goal holds/); await closeSheet(d); await d.notSee('#goal-move-sheet');
  });
  await step('a second goal; a third needs Pro in the free app', async () => {
    await d.tap('#goals-start-rent'); await d.type('#goal-target', '20000'); await d.tap('#goal-save'); await d.notSee('#goal-sheet');
    await d.tap('#goals-start-car');
    if (proBuild) { await d.see('#goal-sheet'); await d.see('#goal-account'); await d.settle(600); await closeSheet(d); await d.notSee('#goal-sheet'); }
    else { await d.see('#pro-screen'); await d.back(); await d.see('#goals-screen'); }
    await d.page.evaluate(() => window.scrollTo(0, 0)); await d.shot('goals');
  });
  await step('safe to spend keeps goal money out', async () => {
    await d.back(); await d.tab('Home'); await d.see('#payday-card'); await d.tap('#payday-toggle');
    await d.see('Saved in goals'); await d.settle(500); await d.shot('home-payday-goals'); await closeSheet(d); await d.notSee('#payday-details');
  });
  await step('the Budget tab shows what is saved and what they ask this period', async () => {
    await d.tab('Budget'); await d.seeText('#budget-goals-total', /[\d,.k]+ saved, [\d,.k]+ this period/); await scrollTo('budget-goals-open'); await d.shot('budget-goals');
  });
  await step('Edit groups: free users see Unlock Pro; Pro adds a group', async () => {
    await d.tab('Budget'); await d.tap('#budget-edit-groups'); await d.see('#groups-screen');
    if (proBuild) {
      await d.type('#groups-new-name', 'Kids'); await d.tap('#groups-add'); await d.settle(300);
      await d.back(); await d.see('#budget-screen');
    } else {
      await d.see('#groups-pro'); await d.shot('groups-free'); await d.back(); await d.see('#budget-screen');
    }
  });
  await step('Reports: budget vs actual (a sample for free users)', async () => {
    await d.tab('Home'); await d.tap('#reports-card-open'); await d.see('#reports-screen');
    await d.tap('#report-period-0'); await d.see('#report-budget'); await scrollTo('report-budget'); await d.shot('report-budget');
    await d.back(); await d.back();
  });
  await step('Budget history chart in Add a chart (Pro; a sample for free users)', async () => {
    await d.tab('Home'); await d.tap('#home-edit-link'); await d.see('#home-edit-screen');
    await d.tap('#home-edit-add-budget-history'); await d.tap('#home-edit-done'); await d.see('#chart-card-budget-history');
    await scrollTo('chart-card-budget-history');
    if (proBuild) { if (await d.has('#chart-card-budget-history-unlock')) throw new Error('a Pro build must not show Unlock Pro'); }
    else await d.see('#chart-card-budget-history-unlock');
    await d.shot('home-budget-history');
  });
  await step('dark mode', async () => {
    await setAppearance(d, 'dark'); await d.tab('Budget'); await d.tap('#budget-goals-open'); await d.see('#goals-screen');
    await d.page.evaluate(() => window.scrollTo(0, 0)); await d.settle(300); await d.shot('goals-dark');
    await d.back(); await setAppearance(d, 'light');
  });
});

add('18 Search, Add again and Your week', async (d, step) => {
  const proBuild = process.env.EXPO_PUBLIC_PRO_PREVIEW === '1';
  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (t) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  // The Monday of the week the screen shows: this week on a Sunday, otherwise the last one that ended.
  const now = new Date(); const back = now.getDay() === 0 ? 6 : now.getDay() + 6;
  const day = (n) => isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + n));
  const addCost = async (name, amount, date) => {
    await d.tab('Month'); await d.tap('#month-add-item'); await d.see('#transaction-screen');
    await d.type('#transaction-description', name); await d.type('#transaction-amount', amount); await d.type('#transaction-date', date);
    await d.tap('#transaction-category'); await d.tap(`#transaction-category-option-${name === 'Costa' ? 'dining' : 'transport'}`);
    await d.tap('#transaction-save-bottom'); await d.notSee('#transaction-screen');
  };
  await step('three costs in the week that is shown', async () => {
    await addCost('Desert Cab', '25', day(0)); await addCost('Desert Cab', '28', day(4)); await addCost('Costa', '22', day(5));
  });
  await step('the magnifier on Month opens Search; it finds by part of a name and adds it up', async () => {
    await d.tab('Month'); await d.shot('month-with-search'); await d.tap('#month-search'); await d.see('#search-screen'); await d.see('#search-item-0'); await d.notSee('#search-total');
    await d.type('#search-input', 'desert c'); await d.seeText('#search-total', /2 items, spent in total.*AED 53\.00/);
    const clear = await d.page.locator('[data-testid="search-clear"]').boundingBox();
    if (clear.x + clear.width > d.page.viewportSize().width - 20) throw new Error('the clear button runs off the field');
    await d.notSee('Costa', { exact: true }); await d.shot('search');
  });
  await step('Search by amount, by kind, and with nothing found', async () => {
    await d.type('#search-input', '22'); await d.see('Costa', { exact: true });
    await d.type('#search-input', 'zzzz'); await d.seeText('#search-empty', /Nothing found for/); await d.shot('search-empty');
    await d.tap('#search-clear'); await d.tap('#search-filter-spending'); await d.see('#search-item-0'); await d.see('#search-total'); await d.shot('search-spending');
  });
  await step('a result opens its item, and Back returns to the search', async () => {
    await d.tap('#search-filter-all'); await d.type('#search-input', 'costa'); await d.tap('#search-item-0'); await d.see('#transaction-screen');
    await d.back(); await d.see('#search-screen'); await d.back(); await d.see('#month-screen');
  });
  await step('Add again: one tap fills in Desert Cab, Save keeps its name, Undo', async () => {
    await d.tab('Home'); await d.tap('#quick-add'); await d.see('#quick-again');
    const chip = d.page.locator('[data-testid^="quick-again-"]').filter({ hasText: 'Desert Cab' }).filter({ visible: true }).first();
    await chip.click(); await d.seeText('#quick-cost-amount', /28/); await d.seeText('#quick-cost-save', /Add Desert Cab to Transport/); await d.shot('add-again');
    // The Add button is in view without scrolling, on the small phone too.
    const save = await d.page.locator('[data-testid="quick-cost-save"]').filter({ visible: true }).first().boundingBox();
    if (save.y + save.height > d.page.viewportSize().height) throw new Error(`Add is below the screen (${Math.round(save.y + save.height)})`);
    await d.tap('#quick-cost-save'); await d.notSee('#quick-add-sheet'); await d.seeText('#quick-cost-undo', /Desert Cab, AED 28\.00, added to Transport/);
    await d.tap('Undo');
  });
  await step('Your week from Home: the total and the days; the comparison is Pro', async () => {
    await d.tab('Home'); await d.tap('#week-open'); await d.see('#week-screen');
    await d.seeText('#week-total', /AED/); await d.see('#week-bars');
    if (proBuild) { await d.see('#week-usual'); await d.seeText('#week-where', /Transport/); await d.notSee('#week-pro'); }
    else { await d.see('#week-pro'); await d.notSee('#week-where'); await d.notSee('#week-usual'); }
    await d.shot('week');
  });
  await step('the Sunday notification can be turned off', async () => {
    await d.back(); await d.tab('Settings'); await d.tap('#settings-notifications-row'); await d.see('#settings-weekly-summary'); await d.shot('week-setting');
    await d.tap('#settings-weekly-summary'); await closeSheet(d);
  });
  await step('dark mode', async () => {
    await setAppearance(d, 'dark'); await d.tab('Home'); await d.tap('#week-open'); await d.see('#week-screen'); await d.shot('week-dark'); await d.back();
    await d.tab('Month'); await d.tap('#month-search'); await d.type('#search-input', 'desert c'); await d.see('#search-total'); await d.shot('search-dark'); await d.back();
    await setAppearance(d, 'light');
  });
});
