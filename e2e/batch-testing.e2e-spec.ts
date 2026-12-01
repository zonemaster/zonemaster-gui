import { expect, test } from './global-setup';

test('uses the batch limit when the RPC result is a string', async ({ page }) => {
    await page.goto('/en/');
    await page.getByRole('switch', { name: 'Batch testing' }).check();

    const domains = page.getByPlaceholder('Domain names, one per row, 10 domains maximum');
    const allowedDomains = Array.from({ length: 10 }, (_, index) => `domain-${index + 1}.example`);

    await domains.fill([...allowedDomains, 'extra.example'].join('\n'));
    await expect(domains).toHaveValue(allowedDomains.join('\n'));
    await expect(page.getByText('10/10', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Show options' }).click();
    await page.getByRole('button', { name: 'Reset the form' }).click();
    await expect(domains).toHaveValue('');
    await expect(page.getByText('0/10', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Batch testing' })).toBeChecked();
    await expect(domains).toBeEditable();
});

test('shows progress for an anonymous batch until its tests are finished', async ({ page }) => {
    const batchId = 'B-c45a3f8256c4a155';
    const waitingId = 'be9cbb44fff0b2a8';
    const runningId = '692f8ffc32d647ca';
    let attempts = 0;
    let polls = 0;
    const parameterLookups: string[] = [];
    const creationStarted = Promise.withResolvers<void>();
    const finishCreation = Promise.withResolvers<void>();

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
                await route.fulfill({ json: {
                    ...response,
                    result: ++polls === 1
                        ? { waiting_count: 1, running_count: 1, finished_count: 0, waiting_tests: [waitingId], running_tests: [runningId] }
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
    await toggle.check();
    await expect(page.getByRole('button', { name: 'Show options' })).toBeVisible();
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

    await submit.click();
    await creationStarted.promise;
    try {
        await expect(toggle).toBeEnabled();
        await expect(submit).toBeEnabled();
        await submit.click();
    } finally {
        finishCreation.resolve();
    }

    const table = page.getByRole('table', { name: 'Batch test progress' });
    const waitingRow = table.getByRole('row').filter({ hasText: 'example.net' });
    const runningRow = table.getByRole('row').filter({ hasText: 'example.com' });
    await expect(waitingRow.getByRole('img', { name: 'Test in progress' })).toBeVisible();
    await expect(feedback).toBeEmpty();
    expect(attempts).toBe(2);
    await expect(name).toBeEditable();
    await expect(name).toHaveValue('Example batch');
    await expect(domains).toBeEditable();
    await expect(domains).toHaveValue(domainInput);
    await expect(submit).toBeEnabled();
    await expect(runningRow.getByRole('img', { name: 'Test in progress' })).toBeVisible();
    await expect(table.getByRole('link')).toHaveCount(0);
    await expect(table.locator('tfoot em')).toHaveText(['Test finished', 'Test failed', 'Test in progress']);

    await page.clock.fastForward(60_000);
    await expect(waitingRow.getByRole('img', { name: 'Test finished' })).toBeVisible();
    await expect(runningRow.getByRole('link', { name: 'Go to test result' })).toHaveAttribute('href', `/en/result/${runningId}/`);

    await page.clock.fastForward(60_000);
    expect(polls).toBe(2);
    expect(parameterLookups.sort()).toEqual([runningId, waitingId].sort());
});
