import { expect, test } from './global-setup';

test('remembers single tests and batches in the browser', async ({ page }) => {
    const singleId = '3cf62a9f7a0a3b5c';
    const batchId = 'B-c45a3f8256c4a155';
    const batchTestId = 'be9cbb44fff0b2a8';
    let singleFinished = false;
    let batchFinished = false;
    let batchHistoryPolls = 0;
    let batchStatusUnavailable = false;
    let pendingRetry: Promise<void> | undefined;

    await page.clock.install();
    await page.route('**/api', async (route) => {
        const request = route.request().postDataJSON();
        let result;

        switch (request?.method) {
            case 'start_domain_test':
                result = singleId;
                break;
            case 'test_progress':
                expect(request.params.test_id).toBe(singleId);
                result = singleFinished ? 100 : 0;
                break;
            case 'batch_create':
                result = batchId;
                break;
            case 'batch_status':
                expect(request.params.batch_id).toBe(batchId);
                result = { waiting_count: 0, running_count: batchFinished ? 0 : 1, finished_count: batchFinished ? 1 : 0 };
                if (request.params.list_running_tests) {
                    result = batchFinished
                        ? { ...result, finished_tests: [batchTestId] }
                        : { ...result, running_tests: [batchTestId] };
                } else {
                    expect(request.params).toEqual({ batch_id: batchId });
                    batchHistoryPolls++;
                    if (batchStatusUnavailable) {
                        await route.fulfill({ status: 503 });
                        return;
                    }

                    await pendingRetry;
                }
                break;
            case 'get_test_params':
                expect(request.params.test_id).toBe(batchTestId);
                result = { domain: 'example.net' };
                break;
            default:
                await route.fallback();
                return;
        }

        await route.fulfill({ json: { jsonrpc: '2.0', id: request.id, result } });
    });

    await page.goto('/en/my-tests/');
    await expect(page.getByText('You haven’t started any tests in this browser yet.')).toBeVisible();
    await expect(page.locator('[data-my-tests-menu-item]')).toBeHidden();

    await page.goto('/en/');
    const menuLink = page.locator('[data-my-tests-menu-item]');
    await expect(menuLink).toBeHidden();
    await page.getByRole('textbox', { name: 'Domain name', exact: true }).fill('example.org');
    await page.getByRole('button', { name: 'Run test' }).click();
    await expect(page).toHaveTitle(/0% example\.org/);
    await expect(menuLink).toBeVisible();

    await page.goto('/en/my-tests/');
    await expect(menuLink).toBeVisible();
    const single = page.getByRole('row').filter({ hasText: 'example.org' });
    await expect(single.getByRole('img', { name: 'Test in progress' })).toBeVisible();

    await page.goto(`/en/result/${batchId}/`);
    await expect(page.getByRole('table', { name: 'Tests in this batch' })).toBeVisible();
    const preamble = page.locator('.preamble').filter({ hasText: batchId });
    await expect(preamble).toHaveText(batchId);
    await expect(page.locator('.zm-batch-tests__back')).toHaveCount(0);

    await page.goto('/en/');
    await page.getByRole('switch', { name: 'Batch testing' }).check();
    await page.getByRole('textbox', { name: 'Choose a batch test name' }).fill('Saved batch');
    await page.getByRole('textbox', { name: 'Domain names', exact: true }).fill('example.net');
    await page.getByRole('button', { name: 'Run test' }).click();
    await expect(page).toHaveURL(`/en/result/${batchId}/`);
    await expect(page.getByRole('table', { name: 'Tests in this batch' })).toContainText('example.net');

    await page.goto('/en/my-tests/');
    const history = page.getByRole('table');
    await expect(history.getByRole('columnheader').first()).toHaveText('Domain / Batch name');
    await expect(history.getByRole('columnheader', { name: 'Test type' })).toBeVisible();
    await expect(history.locator('tbody tr').first()).toContainText('Saved batch');
    const batch = history.getByRole('row').filter({ hasText: 'Saved batch' });
    await expect(batch.getByRole('img', { name: 'Test in progress' })).toBeVisible();
    await expect(history.locator('tbody tr')).toHaveCount(2);
    const historyTimestamp = batch.locator('time');
    await expect(historyTimestamp).toBeVisible();
    const expectedTimestamp = await historyTimestamp.evaluate((time: HTMLTimeElement) =>
        new Intl.DateTimeFormat('en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(time.dateTime)),
    );
    await expect(historyTimestamp).toHaveText(expectedTimestamp);

    await history.getByRole('link', { name: 'Show tests in batch' }).click();
    await expect(page).toHaveURL(`/en/result/${batchId}/`);
    await expect(page.getByRole('heading', { name: 'Batch test result' })).toBeVisible();
    await expect(preamble.locator('time')).toHaveText(expectedTimestamp);
    await expect(page.getByRole('columnheader')).toHaveText(['Domain', 'ID', 'Status', 'View']);
    await expect(page.locator('.zm-batch-tests__back').getByRole('link', { name: 'My tests' })).toHaveAttribute('href', '/en/my-tests/');
    const batchTest = page.getByRole('row').filter({ hasText: 'example.net' });
    await expect(batchTest.getByRole('img', { name: 'Test in progress' })).toHaveCSS('animation-name', 'batch-test-spin');
    await expect(batchTest.getByRole('cell')).toHaveCount(4);

    batchHistoryPolls = 0;
    batchStatusUnavailable = true;

    await page.goto('/en/my-tests/');
    await expect(batch.getByRole('img', { name: 'Status unavailable' })).toBeVisible();

    for (let attempt = 2; attempt <= 10; attempt++) {
        const failedPoll = page.waitForResponse((response) => response.status() === 503);
        await page.clock.fastForward(60_000);

        const response = await failedPoll;
        await response.finished();
    }

    // Let the single test complete another poll before checking that the batch paused.
    const singlePoll = page.waitForResponse((response) =>
        response.request().postDataJSON()?.method === 'test_progress',
    );
    await page.clock.fastForward(60_000);
    const singleResponse = await singlePoll;
    await singleResponse.finished();

    expect(batchHistoryPolls).toBe(10);
    await expect(batch.getByRole('img', { name: 'Status unavailable' })).toBeVisible();

    batchStatusUnavailable = false;
    const finishRetry = Promise.withResolvers<void>();
    pendingRetry = finishRetry.promise;

    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    try {
        await expect.poll(() => batchHistoryPolls).toBe(11);

        // A slow focus retry must not delay other tests.
        singleFinished = true;
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await page.clock.fastForward(60_000);

        await expect(single.getByRole('link', { name: 'Go to test result' }))
            .toHaveAttribute('href', `/en/result/${singleId}/`);
        expect(batchHistoryPolls).toBe(11);
    } finally {
        finishRetry.resolve();
    }

    await expect(batch.getByRole('img', { name: 'Test in progress' })).toBeVisible();

    batchFinished = true;
    await page.clock.fastForward(60_000);
    await expect(batch.getByRole('img', { name: 'Test finished' })).toBeVisible();

    const completedPolls = batchHistoryPolls;
    await page.reload();
    await expect(batch.getByRole('img', { name: 'Test finished' })).toBeVisible();
    await page.clock.fastForward(60_000);
    expect(batchHistoryPolls).toBe(completedPolls);

    await batch.getByRole('link', { name: 'Show tests in batch' }).click();
    await expect(batchTest.getByRole('link', { name: 'Go to test result' }))
        .toHaveAttribute('href', `/en/result/${batchTestId}/`);

    await page.goto('/sv/my-tests/');
    const localizedTimestamp = batch.locator('time');
    await expect(localizedTimestamp).toBeVisible();
    const expectedSwedishTimestamp = await localizedTimestamp.evaluate((time: HTMLTimeElement) =>
        new Intl.DateTimeFormat('sv', {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(time.dateTime)),
    );
    await expect(localizedTimestamp).toHaveText(expectedSwedishTimestamp);

    await page.goto('/en/my-tests/');
    await batch.getByRole('button', { name: 'Remove test Saved batch' }).click();
    const deleteDialog = page.getByRole('dialog', { name: 'Remove test' });
    await expect(deleteDialog).toContainText('Remove test Saved batch from your saved tests?');
    await deleteDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(batch).toBeVisible();
    await batch.getByRole('button', { name: 'Remove test Saved batch' }).click();
    await deleteDialog.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(batch).toHaveCount(0);
    await page.reload();
    await expect(batch).toHaveCount(0);
    await single.getByRole('button', { name: 'Remove test example.org' }).click();
    await deleteDialog.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByText('You haven’t started any tests in this browser yet.')).toBeVisible();
    await expect(menuLink).toBeHidden();
});
