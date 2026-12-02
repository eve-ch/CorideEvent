import {
    test,
    expect,
} from '@playwright/test';

test('arrangören kan öppna formuläret för ett nytt event',
    async ({ page }) => {
    await page.goto('/');

    await expect(
        page.getByRole('heading', {
            name: /Mina event/i,
        })
    ).toBeVisible();

    await expect(
        page.getByRole('button', {
            name: /Skapa nytt event/i,
        })
    ).toBeVisible();

    await page.getByRole('button', {
        name: /skapa nytt event/i,
    }).click();

    await expect(
        page.getByRole('heading', {
            name:'Skapa event',
            exact: true,
        })
    ).toBeVisible();

    await expect( //hittar formulär genom dess label
        page.getByLabel('Eventnamn *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Plats *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Startdatum och tid *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Sista anmälningsdag och tid *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Beskrivning')
    ).toBeVisible();

});