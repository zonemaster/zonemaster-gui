import { expect, test } from './global-setup';

test('stops polling when the backend reports an unknown batch', async ({ page }) => {
    const batchId = 'B-4b48cb4a1e25b899s';
    let polls = 0;

    await page.clock.install();
    await page.route('**/api', async (route) => {
        const request = route.request().postDataJSON();
        if (request?.method !== 'batch_status') {
            await route.fallback();
            return;
        }

        expect(request.params.batch_id).toBe(batchId);
        polls++;
        await route.fulfill({ json: {
            jsonrpc: '2.0',
            id: request.id,
            error: { code: -32603, message: 'Unknown batch', data: { batch_id: batchId } },
        } });
    });

    await page.goto(`/en/result/${batchId}/`);
    await expect(page.getByText('Batch test not found.', { exact: true })).toBeVisible();
    await page.clock.fastForward(60_000);
    await expect(page.getByText('Batch test not found.', { exact: true })).toBeVisible();
    expect(polls).toBe(1);
});

test('preserves batch mode and advanced options when switching modes', async ({ page }) => {
    await page.goto('/en/');
    const toggle = page.getByRole('switch', { name: 'Batch testing' });
    await expect(toggle).toBeEnabled();
    await page.getByRole('button', { name: 'Show options' }).click();
    const reset = page.getByRole('button', { name: 'Reset the form' });
    await expect(reset).toBeVisible();
    await toggle.check();
    await expect(page.locator('#advanced-toggle')).toBeHidden();
    await expect(reset).toBeHidden();

    await toggle.uncheck();
    await expect(reset).toBeVisible();
    await toggle.check();

    await page.reload();
    await expect(toggle).toBeChecked();
    await expect(page.getByRole('textbox', { name: 'Domain names' })).toBeEditable();
});

test('enforces the batch limit from a string RPC result without truncating input', async ({ page }) => {
    await page.goto('/en/');
    const toggle = page.getByRole('switch', { name: 'Batch testing' });
    await toggle.check();
    await page.getByPlaceholder('Choose a batch test name').fill('Example batch');
    const domains = page.getByPlaceholder('Domain names, one per row, 10 domains maximum');
    const submit = page.getByRole('button', { name: 'Run test' });
    const feedback = page.locator('#batch-create-feedback');
    const allowedDomains = Array.from({ length: 10 }, (_, index) => `domain-${index + 1}.example`);
    const tooManyDomains = [...allowedDomains, 'extra.example'].join('\n');

    await domains.fill(tooManyDomains);
    await expect(domains).toHaveValue(tooManyDomains);
    await expect(page.getByText('11/10', { exact: true })).toBeVisible();
    await expect(page.getByText('Domains remaining: 0', { exact: true })).toBeAttached();
    await expect(feedback).toHaveText('Too many domains. You can test up to 10 at a time.');
    await expect(submit).toBeDisabled();

    // A direct form submission bypasses the disabled button.
    let batchRequests = 0;
    await page.route('**/api', async (route) => {
        if (route.request().postDataJSON()?.method !== 'batch_create') {
            return route.fallback();
        }
        batchRequests++;
        await route.abort();
    });
    await domains.evaluate((input: HTMLTextAreaElement) => input.form!.requestSubmit());

    await toggle.uncheck();
    await expect(submit).toBeEnabled();
    await toggle.check();

    await domains.fill(allowedDomains.join('\n  \n'));
    await expect(page.getByText('10/10', { exact: true })).toBeVisible();
    await expect(feedback).toBeEmpty();
    await expect(submit).toBeEnabled();
    expect(batchRequests).toBe(0);
});

test('redirects an anonymous batch to its result page and tracks it to completion', async ({ page }) => {
    const batchId = 'B-c45a3f8256c4a155';
    const waitingId = 'be9cbb44fff0b2a8';
    const runningId = '692f8ffc32d647ca';
    let attempts = 0;
    let polls = 0;
    const parameterLookups: string[] = [];
    const creationStarted = Promise.withResolvers<void>();
    const finishCreation = Promise.withResolvers<void>();
    const showFirstStatus = Promise.withResolvers<void>();

    await page.clock.install();
    await page.route('**/api', async (route) => {
        const request = route.request().postDataJSON();
        const response = { jsonrpc: '2.0', id: request?.id };

        switch (request?.method) {
            case 'batch_create':
                expect(request.params).toEqual({ domains: ['example.com', 'example.net'] });
                if (++attempts === 1) {
                    await route.fulfill({ json: { ...response, error: { code: -32603, message: 'Batch creation failed' } } });
                } else {
                    creationStarted.resolve();
                    await finishCreation.promise;
                    await route.fulfill({ json: { ...response, result: batchId } });
                }
                break;
            case 'batch_status':
                expect(request.params).toEqual({
                    batch_id: batchId,
                    list_waiting_tests: true,
                    list_running_tests: true,
                    list_finished_tests: true,
                });
                polls++;
                if (polls === 1) await showFirstStatus.promise;
                if (polls === 2) {
                    await route.fulfill({ status: 503 });
                    break;
                }
                await route.fulfill({ json: {
                    ...response,
                    result: polls === 1
                        ? { waiting_count: 1, running_count: 1, finished_count: 0, waiting_tests: [waitingId], running_tests: [runningId] }
                        : polls === 3
                            ? { waiting_count: 0, running_count: 1, finished_count: 1, running_tests: [runningId, waitingId], finished_tests: [waitingId] }
                            : { waiting_count: 0, running_count: 0, finished_count: 2, finished_tests: [runningId, waitingId] },
                } });
                break;
            case 'get_test_params': {
                const { test_id } = request.params;
                parameterLookups.push(test_id);
                const domain = test_id === runningId ? 'example.com' : 'example.net';
                await route.fulfill({ json: { ...response, result: { domain } } });
                break;
            }
            default:
                await route.fallback();
        }
    });

    await page.goto('/en/');
    const toggle = page.getByRole('switch', { name: 'Batch testing' });
    const menuItem = page.locator('[data-my-tests-menu-item]');
    await expect(menuItem).toBeHidden();
    await page.getByRole('button', { name: 'Show options' }).click();
    const nameserverAddress = page.getByLabel('Address (optional)', { exact: true }).first();
    await nameserverAddress.fill('192.0.2.1');
    await toggle.check();
    const name = page.getByPlaceholder('Choose a batch test name');
    await name.fill('Example batch');
    const domains = page.getByRole('textbox', { name: 'Domain names' });
    const domainInput = '  example.com\n\n  example.net  ';
    await domains.fill(domainInput);

    const submit = page.getByRole('button', { name: 'Run test' });
    const feedback = page.locator('#batch-create-feedback');
    await submit.click();
    await expect(feedback).toHaveText('Batch creation failed');
    await expect(submit).toBeEnabled();
    await expect(toggle).toBeEnabled();
    await expect(name).toBeEditable();
    await expect(domains).toBeEditable();
    await expect(name).toHaveValue('Example batch');
    await expect(domains).toHaveValue(domainInput);

    await submit.click();
    await creationStarted.promise;
    try {
        await expect(toggle).toBeDisabled();
        await expect(submit).toBeDisabled();
        await expect(name).toBeDisabled();
        await expect(domains).toBeDisabled();
        await expect(page).toHaveURL('/en/');
    } finally {
        finishCreation.resolve();
    }

    try {
        await expect(page).toHaveURL(`/en/result/${batchId}/`);
        await expect(page.getByRole('heading', { name: 'Batch test result' })).toBeVisible();
        await expect(page.getByRole('table', { name: 'Tests in this batch' })).toBeHidden();
    } finally {
        showFirstStatus.resolve();
    }

    const table = page.getByRole('table', { name: 'Tests in this batch' });
    await expect(menuItem).toBeVisible();
    await expect(page).toHaveTitle(/Example batch/);
    const waitingRow = table.getByRole('row').filter({ hasText: 'example.net' });
    const runningRow = table.getByRole('row').filter({ hasText: 'example.com' });
    await expect(waitingRow.getByRole('img', { name: 'Test in progress' })).toBeVisible();
    expect(attempts).toBe(2);
    await expect(page.getByText(/^Batch test progress/)).toHaveCount(0);
    await expect(table.getByRole('heading', { name: 'What do the icons mean?' })).toBeVisible();
    await expect(table.locator('tfoot em')).toHaveText(['Test finished', 'Test failed', 'Test in progress']);
    await expect(runningRow.getByRole('img', { name: 'Test in progress' })).toBeVisible();
    await expect(table.locator('tbody tr td:first-child')).toHaveText(['example.com', 'example.net']);
    const announcement = page.locator('[aria-live="polite"][aria-atomic="true"]');
    await expect(announcement).toBeEmpty();
    await expect(table.getByRole('link')).toHaveCount(0);

    await page.clock.fastForward(60_000);
    const retry = page.getByText('Unable to load batch progress. Retrying…');
    await expect(retry).toBeVisible();
    await expect(waitingRow.getByRole('img', { name: 'Test in progress' })).toBeVisible();

    await page.clock.fastForward(60_000);
    await expect(waitingRow.getByRole('img', { name: 'Test finished' })).toBeVisible();
    await expect(retry).toBeHidden();
    await expect(table.locator('tbody tr td:first-child')).toHaveText(['example.net', 'example.com']);
    await expect(announcement).toHaveText('Test finished: example.net');
    await expect(runningRow.getByRole('img', { name: 'Test in progress' })).toBeVisible();
    await expect(waitingRow.getByRole('link', { name: 'Go to test result' })).toHaveAttribute('href', `/en/result/${waitingId}/`);

    await page.clock.fastForward(60_000);
    await expect(runningRow.getByRole('link', { name: 'Go to test result' })).toHaveAttribute('href', `/en/result/${runningId}/`);
    await expect(table.locator('tbody tr td:first-child')).toHaveText(['example.com', 'example.net']);
    await expect(announcement).toHaveText('Test finished: example.com');

    await page.clock.fastForward(60_000);
    expect(polls).toBe(4);
    expect(parameterLookups.sort()).toEqual([runningId, waitingId].sort());

    await page.locator('.zm-batch-tests__back').getByRole('link', { name: 'My tests' }).click();
    await expect(page).toHaveURL('/en/my-tests/');
    const savedBatch = page.getByRole('row').filter({ hasText: 'Example batch' });
    await expect(savedBatch).toBeVisible();
    await expect(savedBatch.getByRole('img', { name: 'Test finished' })).toBeVisible();
    await expect(savedBatch.getByRole('link', { name: 'Show tests in batch' })).toHaveAttribute('href', `/en/result/${batchId}/`);
});
