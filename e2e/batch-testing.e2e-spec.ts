import { expect, test } from './global-setup';

test('uses the batch limit when the RPC result is a string', async ({ page }) => {
    await page.goto('/en/');
    await page.getByRole('switch', { name: 'Batch testing' }).check();

    const domains = page.getByPlaceholder('Domain names, one per row, 10 domains maximum');
    const allowedDomains = Array.from({ length: 10 }, (_, index) => `domain-${index + 1}.example`);

    await domains.fill([...allowedDomains, 'extra.example'].join('\n'));
    await expect(domains).toHaveValue(allowedDomains.join('\n'));
    await expect(page.getByText('10/10', { exact: true })).toBeVisible();
});
