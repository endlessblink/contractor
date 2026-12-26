import { test, expect } from '@playwright/test';

test('applying a template fills the open contract, saves it, and leaves the quote alone', async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { name: 'Test owner', setupComplete: true } });
  const template = await (await request.post('/api/service-templates', { data: {
    name: 'Template spec', typicalDeliverables: 'סרטון אחד', typicalPricing: [{ desc: 'צילום', qty: 2, price: 900 }],
  } })).json();
  const { id } = await (await request.post('/api/projects', { data: { name: 'Template project' } })).json();
  const save = (docType, projectDescription) => request.put(`/api/projects/${id}/form`, {
    data: { docType, formState: { docType, clientName: 'לקוח', projectDescription } },
  });
  await save('quote', 'הצעה מקורית');
  await save('contract', 'חוזה מקורי');

  await page.goto(`/?view=document&project=${id}&doc=contract`);
  await expect(page.locator('[name="projectDescription"]')).toHaveValue('חוזה מקורי');
  await page.selectOption('#templateSelect', template.type);
  await page.click('#templateApplyBtn');

  await expect(page.locator('[name="docType"]')).toHaveValue('contract');
  await expect(page.locator('#grandTotal')).toContainText('1,800');
  await expect.poll(async () => {
    const { formStates } = await (await request.get(`/api/projects/${id}`)).json();
    return [formStates.quote.projectDescription, formStates.contract.projectDescription, formStates.contract.pricingItems?.[0]?.price];
  }).toEqual(['הצעה מקורית', 'סרטון אחד', 900]);
});
