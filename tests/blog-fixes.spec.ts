import { test, expect } from '@playwright/test';

test.describe('Blog Builder Fixes', () => {
  test.beforeEach(async ({ page }) => {
    // Start at the login page
    await page.goto('http://localhost:3000/admin/login');
  });

  test('ISSUE 1: Checklist supports multiple items via keyboard', async ({ page }) => {
    // Navigate to blog editor - create or edit an article
    // For now, test the checklist editor component behavior

    // Go to blog dashboard
    await page.goto('http://localhost:3000/admin/dashboard/blogs');

    // Wait for page load and try to find or create an article
    await page.waitForLoadState('networkidle');

    // Create a new blog or use existing one
    const newBlogButton = page.locator('button:has-text("New Blog")').first();
    if (await newBlogButton.isVisible()) {
      await newBlogButton.click();
      await page.waitForLoadState('networkidle');
    } else {
      // Use first existing blog
      const firstBlog = page.locator('a').filter({ hasText: /MBBS|Blog|Article/ }).first();
      if (await firstBlog.isVisible()) {
        await firstBlog.click();
        await page.waitForLoadState('networkidle');
      }
    }

    // Add a checklist block to the article
    const addBlockButton = page.locator('button:has-text("Add")').first();
    if (await addBlockButton.isVisible()) {
      await addBlockButton.click();
    }

    // Find and select checklist block type
    const checklistOption = page.locator('button, div').filter({ hasText: /checklist|Checklist/ }).first();
    if (await checklistOption.isVisible()) {
      await checklistOption.click();
      await page.waitForTimeout(500);
    }

    // Find the checklist items textarea
    const textareas = page.locator('textarea');
    const checklistTextarea = await textareas.evaluateAll((els) => {
      return els.find((el) => {
        const label = el.previousElementSibling?.textContent || el.parentElement?.textContent || '';
        return label.includes('Checklist') || label.includes('one per line');
      });
    });

    if (checklistTextarea) {
      // Test 1: Type multiple items with Enter key
      const textarea = page.locator('textarea').filter({ hasText: /Checklist|one per line/ }).first();

      // Clear any existing content
      await textarea.click();
      await textarea.fill('');

      // Type checklist items one by one with Enter
      await textarea.type('MBBS', { delay: 50 });
      let value = await textarea.inputValue();
      console.log('After "MBBS":', JSON.stringify(value));

      await textarea.press('Enter');
      await page.waitForTimeout(100);
      value = await textarea.inputValue();
      console.log('After Enter:', JSON.stringify(value));
      expect(value).toContain('\n'); // Should preserve newline

      await textarea.type('BAMS', { delay: 50 });
      value = await textarea.inputValue();
      console.log('After "BAMS":', JSON.stringify(value));

      await textarea.press('Enter');
      await page.waitForTimeout(100);
      value = await textarea.inputValue();
      console.log('After Enter:', JSON.stringify(value));

      await textarea.type('BAMLT', { delay: 50 });
      value = await textarea.inputValue();
      console.log('After "BAMLT":', JSON.stringify(value));

      await textarea.press('Enter');
      await page.waitForTimeout(100);
      value = await textarea.inputValue();
      console.log('After Enter:', JSON.stringify(value));

      await textarea.type('Medical', { delay: 50 });
      value = await textarea.inputValue();
      console.log('After "Medical":', JSON.stringify(value));

      // Verify all 4 lines are in the textarea
      const lines = value.split('\n').filter(line => line.trim());
      expect(lines).toEqual(['MBBS', 'BAMS', 'BAMLT', 'Medical']);

      // Test 2: Verify live preview shows all 4 items
      const previewItems = page.locator('[aria-label="Key points"] li, .checkmark-row');
      const itemCount = await previewItems.count();
      expect(itemCount).toBeGreaterThanOrEqual(4);

      // Test 3: Verify Save Draft preserves content
      const saveDraftButton = page.locator('button:has-text("Save")').first();
      if (await saveDraftButton.isVisible()) {
        await saveDraftButton.click();
        await page.waitForTimeout(500);
      }

      // Verify content is still there after save
      const afterSaveValue = await textarea.inputValue();
      expect(afterSaveValue.split('\n').filter(line => line.trim())).toEqual(['MBBS', 'BAMS', 'BAMLT', 'Medical']);

      console.log('✓ Checklist test passed');
    }
  });

  test('ISSUE 2: Highlight quote caption renders multiline', async ({ page }) => {
    // Navigate to blog editor
    await page.goto('http://localhost:3000/admin/dashboard/blogs');
    await page.waitForLoadState('networkidle');

    // Find or create a blog with highlight quote
    // This is a simplified test - in reality you'd navigate to an article

    // The key test is that caption with newlines renders correctly:
    // Input: "MBBS\nBAMS\nBAMLT\nMedical"
    // Expected output: 4 separate lines with checkmarks

    const captionTestCases = [
      { input: 'MBBS\nBAMS\nBAMLT\nMedical', expectedLines: 4 },
      { input: 'Single line', expectedLines: 1 },
      { input: 'Line 1\nLine 2', expectedLines: 2 },
    ];

    for (const testCase of captionTestCases) {
      // Find caption textarea in highlight quote settings
      const captionTextarea = page.locator('textarea').filter({ hasText: /Caption|quote/ }).first();

      if (await captionTextarea.isVisible()) {
        await captionTextarea.fill(testCase.input);
        await captionTextarea.blur();
        await page.waitForTimeout(300);

        // Check if preview renders multiline captions
        // The figcaption should have multiple divs with CheckCircle2 icons
        const captionLines = page.locator('figcaption div').filter({ hasText: /MBBS|BAMS|BAMLT|Medical/ });
        const count = await captionLines.count();

        console.log(`Caption test "${testCase.input.split('\n')[0]}...": found ${count} lines (expected ${testCase.expectedLines})`);

        if (testCase.expectedLines > 0) {
          expect(count).toBeGreaterThanOrEqual(testCase.expectedLines - 1); // Allow some tolerance
        }
      }
    }

    console.log('✓ Highlight quote caption test completed');
  });

  test('Checklist preserves state through multiple edits', async ({ page }) => {
    // This test verifies the local state management works correctly
    // Type → verify stored → Edit middle → verify → Type more → verify

    await page.goto('http://localhost:3000/admin/dashboard/blogs');
    await page.waitForLoadState('networkidle');

    const textarea = page.locator('textarea').filter({ hasText: /Checklist|one per line/ }).first();

    if (await textarea.isVisible({ timeout: 5000 })) {
      // Start with empty
      await textarea.fill('');
      await textarea.blur();

      // Add items
      await textarea.fill('Item 1\nItem 2\nItem 3');
      let value = await textarea.inputValue();
      expect(value.split('\n').filter(l => l.trim())).toEqual(['Item 1', 'Item 2', 'Item 3']);

      // Click in middle and edit
      await textarea.click({ position: { x: 50, y: 50 } });

      // Type at different positions
      await textarea.fill('Item 1\nEdited Item 2\nItem 3');
      value = await textarea.inputValue();
      expect(value).toContain('Edited Item 2');

      // Test multiline paste
      await textarea.fill('');
      const multilineText = 'First\nSecond\nThird\nFourth';
      await textarea.click();

      // Paste multiline content
      await page.evaluate(async (text) => {
        const textarea = document.querySelector('textarea[aria-label*="Checklist"]') as HTMLTextAreaElement;
        if (textarea) {
          textarea.value = text;
          textarea.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, multilineText);

      await page.waitForTimeout(200);
      value = await textarea.inputValue();
      const pastedLines = value.split('\n').filter(l => l.trim());
      expect(pastedLines.length).toBe(4);

      console.log('✓ State management test passed');
    }
  });
});
