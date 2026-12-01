import {test, expect} from '@loki/test';
import config, {themes, withTheme} from './config/config';
import {
    AdminLogin,
    CountryFormatFormPage,
    CountryFormatGridPage,
    FORM_PATH,
    configureWithTheme,
    deleteTestCountryFormats,
    expectMessage,
    getButton,
    uniqueMarker,
    waitForLokiPost,
} from './helpers/admin-objects';

test.describe('Loki_DirectoryCountryFormatManager required fields', () => {
    for (const theme of themes) {
        test(`marks the required fields as required (${theme.name})`, async ({page}) => {
            await configureWithTheme(page, withTheme(config, theme));
            await new AdminLogin(page).login();

            const form = new CountryFormatFormPage(page);
            await form.open();

            await expect(form.getCountryField()).toHaveAttribute('required', '');
            await expect(form.getTypeField()).toHaveAttribute('required', '');
            await expect(form.getFormatField()).not.toHaveAttribute('required');
            await expect(page.locator('label[for="item-country-id"]')).toContainText('*');
            await expect(page.locator('label[for="item-format"]')).not.toContainText('*');
        });

        test(`blocks saving an empty required field in the browser (${theme.name})`, async ({page}) => {
            await configureWithTheme(page, withTheme(config, theme));
            await new AdminLogin(page).login();

            const form = new CountryFormatFormPage(page);
            await form.open();
            await form.getCountryField().selectOption('LI');
            await form.fillFormat(uniqueMarker('BLOCKED'));
            await form.getTypeField().evaluate((element: HTMLSelectElement) => {
                element.selectedIndex = -1;
            });

            let posted = false;
            page.on('request', request => {
                if (request.url().includes('loki_components/index/html')) {
                    posted = true;
                }
            });

            await getButton(page, 'Save & Close').click();
            await page.waitForTimeout(1500);

            expect(posted).toBe(false);
            await expect(page).toHaveURL(new RegExp(FORM_PATH));
            expect(await form.getTypeField().evaluate((element: HTMLSelectElement) => element.validity.valueMissing))
                .toBe(true);
        });

        test(`rejects an empty required field on the server (${theme.name})`, async ({page}) => {
            await configureWithTheme(page, withTheme(config, theme));
            await new AdminLogin(page).login();
            await deleteTestCountryFormats(page);

            const marker = uniqueMarker('SERVER');
            const form = new CountryFormatFormPage(page);

            try {
                await form.open();
                await form.fill('LI', 'text', marker);

                const response = waitForLokiPost(page);
                await form.getFormatField().evaluate((element: HTMLElement) => {
                    const component = (element.closest('[x-data]') as any)._x_dataStack[0];
                    component.submit({actions: ['save'], item: {...component.item, type: ''}});
                });
                await response;

                await expectMessage(page, 'error', '"Type" is a required field.');

                const grid = new CountryFormatGridPage(page);
                await grid.open();
                await expect(grid.getRow(marker)).toHaveCount(0);
            } finally {
                await deleteTestCountryFormats(page);
            }
        });

        test(`saves the preselected option of an untouched required select (${theme.name})`, async ({page}) => {
            await configureWithTheme(page, withTheme(config, theme));
            await new AdminLogin(page).login();
            await deleteTestCountryFormats(page);

            const marker = uniqueMarker('PRESELECTED');
            const form = new CountryFormatFormPage(page);

            try {
                await form.open();
                const preselectedType = await form.getTypeField().evaluate(
                    (element: HTMLSelectElement) => element.selectedOptions[0]?.textContent?.trim() ?? ''
                );
                expect(preselectedType).not.toBe('');

                await form.getCountryField().selectOption('LI');
                await form.fillFormat(marker);
                await form.saveAndClose();

                const row = new CountryFormatGridPage(page).getRow(marker);
                await expect(row).toHaveCount(1);
                await expect(row).toContainText(preselectedType);
            } finally {
                await deleteTestCountryFormats(page);
            }
        });
    }
});
