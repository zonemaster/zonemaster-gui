import {test, expect} from './global-setup';

import {goToHome, mounted, setLang, showOptions} from './utils/app.utils';

test.describe('Zonemaster test FR12 - [The simple view should support an advanced view expanding when the checkbox is enabled]', () => {
    test.beforeEach(async ({page}) => {
        await goToHome(page);
        await setLang(page, 'en');
        await page.waitForLoadState('networkidle');
    });

    test('should have [Disable IPv4 checkbox] && [Disable IPv6 checkbox] NOT visible', async ({page}) => {
        await expect(page.locator('#advanced-options')).toHaveAttribute('hidden');
    });

    test('should have [IPv4 and IPv6 radio] & [IPv4 only radio] & [IPv6 only radio] visible', async ({page}) => {
        await showOptions(page);
        await expect(page.locator('input[name="iptype"][value="both"]')).toBeVisible();
        await expect(page.locator('input[name="iptype"][value="ipv4"]')).toBeVisible();
        await expect(page.locator('input[name="iptype"][value="ipv6"]')).toBeVisible();
    });

    test('should have [Profile select] visible and labelled', async ({page}) => {
        await showOptions(page);
        await expect(page.getByLabel('Profile')).toBeVisible();
        await expect(page.getByLabel('Profile')).toHaveAttribute('name', 'profile');
    });

    test('should have [Profile label] link to the FAQ entry in a new tab', async ({page}) => {
        await showOptions(page);
        const link = page.locator('label[for="profile"] a');
        await expect(link).toHaveText('Profile');
        await expect(link).toHaveAttribute('href', '/en/faq/#profiles');
        await expect(link).toHaveAttribute('target', '_blank');
    });

    test('should have [Profile label] link to the FAQ entry in the current language', async ({page}) => {
        await page.goto('/fr/');
        await mounted(page);
        await showOptions(page);
        await expect(page.locator('label[for="profile"] a')).toHaveAttribute('href', '/fr/faq/#profiles');
    });

    test('should open the FAQ entry on profiles from the [Profile label] link', async ({page}) => {
        await showOptions(page);
        const [faq] = await Promise.all([
            page.context().waitForEvent('page'),
            page.locator('label[for="profile"] a').click(),
        ]);
        await faq.waitForLoadState();
        await expect(faq).toHaveURL(/\/en\/faq\/#profiles$/);
        await expect(faq.locator('#profiles')).toBeVisible();
        await expect(faq.locator('#faq-entry-profiles')).toHaveAttribute('aria-hidden', 'false');
    });
});
