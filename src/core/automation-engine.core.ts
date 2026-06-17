import { Page } from 'playwright';
import { AutomationTask } from '../types';
import { log } from '../utils/logger';

export class AutomationEngine {
  /**
   * 🩹 SELF-HEALING & UI RESILIENCE
   * - Fallback strategies for locators
   * - Text proximity, element roles, structural relationships
   * - Handles dynamic UI mutations
   */

  async fillFormWithSelfHealing(page: Page, fields: Record<string, string>): Promise<void> {
    log.info('📝 Filling form with self-healing strategies...');

    for (const [label, value] of Object.entries(fields)) {
      await this.fillFieldWithMultipleStrategies(page, label, value);
    }
  }

  private async fillFieldWithMultipleStrategies(
    page: Page,
    label: string,
    value: string
  ): Promise<void> {
    const strategies = [
      {
        name: 'role',
        fn: async () => {
          await page.getByRole('textbox', { name: label }).fill(value);
        },
      },
      {
        name: 'label association',
        fn: async () => {
          const labelElement = page.getByText(label, { exact: false });
          const inputId = await labelElement.getAttribute('for');
          if (inputId) {
            await page.locator(`#${inputId}`).fill(value);
          } else {
            throw new Error('No input ID found');
          }
        },
      },
      {
        name: 'placeholder',
        fn: async () => {
          await page.getByPlaceholder(label).fill(value);
        },
      },
      {
        name: 'name attribute',
        fn: async () => {
          const nameVariants = [
            label.toLowerCase().replace(/\s+/g, '_'),
            label.toLowerCase().replace(/\s+/g, ''),
            label.toLowerCase().replace(/\s+/g, '-'),
          ];

          for (const variant of nameVariants) {
            const input = page.locator(`input[name="${variant}"]`);
            if ((await input.count()) > 0) {
              await input.fill(value);
              return;
            }
          }
          throw new Error('No input found with name attribute');
        },
      },
      {
        name: 'aria-label',
        fn: async () => {
          await page.locator(`[aria-label="${label}"]`).fill(value);
        },
      },
      {
        name: 'data attributes',
        fn: async () => {
          const dataAttrs = ['data-testid', 'data-qa', 'data-field', 'data-input'];
          for (const attr of dataAttrs) {
            const selector = `[${attr}*="${label.toLowerCase().replace(/\s+/g, '-')}"]`;
            const input = page.locator(selector);
            if ((await input.count()) > 0) {
              await input.fill(value);
              return;
            }
          }
          throw new Error('No input found with data attributes');
        },
      },
      {
        name: 'structural position',
        fn: async () => {
          const labelPattern = page.locator(`*:has-text("${label}")`);
          if ((await labelPattern.count()) > 0) {
            const parent = labelPattern.locator('xpath=..');
            const input = parent.locator('input, textarea, select');
            if ((await input.count()) > 0) {
              await input.fill(value);
              return;
            }
          }
          throw new Error('No input found via structural position');
        },
      },
    ];

    for (const strategy of strategies) {
      try {
        await strategy.fn();
        log.info(`✅ Filled "${label}" via ${strategy.name}`);
        return;
      } catch (error) {
        // Continue to next strategy
        log.info(`   ⚠️  Strategy "${strategy.name}" failed, trying next...`);
      }
    }

    log.warn(`❌ Could not fill field: ${label}`);
    throw new Error(`Failed to fill field: ${label}`);
  }

  /**
   * 🧭 Deep Navigation with Self-Healing
   */
  async navigateDeep(page: Page, path: string[]): Promise<void> {
    log.info(`🧭 Navigating: ${path.join(' > ')}`);

    for (const item of path) {
      await this.clickWithMultipleStrategies(page, item);
      await page.waitForTimeout(500);
      await page.waitForLoadState('domcontentloaded');
    }

    // Wait for the interface to stabilize
    await page.waitForLoadState('networkidle');
    log.info(`✅ Navigation complete`);
  }

  async clickWithMultipleStrategies(page: Page, text: string): Promise<void> {
    const strategies = [
      {
        name: 'button role',
        fn: async () => {
          await page.getByRole('button', { name: text }).click();
        },
      },
      {
        name: 'link role',
        fn: async () => {
          await page.getByRole('link', { name: text }).click();
        },
      },
      {
        name: 'text content',
        fn: async () => {
          await page.getByText(text, { exact: false }).first().click();
        },
      },
      {
        name: 'aria-label',
        fn: async () => {
          await page.locator(`[aria-label*="${text}"]`).click();
        },
      },
      {
        name: 'data attributes',
        fn: async () => {
          const dataAttrs = ['data-testid', 'data-qa', 'data-action', 'data-nav'];
          for (const attr of dataAttrs) {
            const selector = `[${attr}*="${text.toLowerCase().replace(/\s+/g, '-')}"]`;
            const el = page.locator(selector);
            if ((await el.count()) > 0) {
              await el.click();
              return;
            }
          }
          throw new Error('No element found with data attributes');
        },
      },
      {
        name: 'CSS class',
        fn: async () => {
          await page.locator(`.${text.toLowerCase().replace(/\s+/g, '-')}`).click();
        },
      },
    ];

    for (const strategy of strategies) {
      try {
        await strategy.fn();
        log.info(`🖱️  Clicked "${text}" via ${strategy.name}`);
        return;
      } catch (error) {
        // Continue to next strategy
        log.info(`   ⚠️  Strategy "${strategy.name}" failed, trying next...`);
      }
    }

    log.warn(`⚠️ Could not click: ${text}`);
    throw new Error(`Failed to click: ${text}`);
  }

  /**
   * 📋 Handle lazy-loading dropdowns and dependent fields
   */
  async handleDynamicDropdown(page: Page, label: string, value: string): Promise<void> {
    log.info(`📋 Selecting dropdown: ${label} = ${value}`);

    // Find the dropdown with multiple strategies
    const dropdown = await this.findDropdown(page, label);

    // Click to open (triggers lazy-loading)
    await dropdown.click();

    // Wait for options to load
    await page.waitForTimeout(1000);

    // Handle loading states
    await this.waitForLoadingComplete(page);

    // Wait for the specific option to appear
    await page.waitForSelector(`option:has-text("${value}"), li:has-text("${value}")`, {
      timeout: 5000,
    });

    // Select the option
    await this.selectOption(page, value);

    log.info(`✅ Selected: ${value}`);
  }

  private async findDropdown(page: Page, label: string): Promise<any> {
    const strategies = [
      {
        name: 'label + select',
        fn: () => page.locator(`label:has-text("${label}") + select`),
      },
      {
        name: 'combobox role',
        fn: () => page.getByRole('combobox', { name: label }),
      },
      { name: 'placeholder', fn: () => page.getByPlaceholder(label) },
      { name: 'aria-label', fn: () => page.locator(`[aria-label="${label}"]`) },
      {
        name: 'select with text',
        fn: () => page.locator(`select`).filter({ hasText: label }),
      },
      {
        name: 'data-testid',
        fn: () => page.locator(`[data-testid*="${label.toLowerCase().replace(/\s+/g, '-')}"]`),
      },
    ];

    for (const strategy of strategies) {
      try {
        const locator = strategy.fn();
        await locator.waitFor({ timeout: 2000 });
        log.info(`✅ Found dropdown "${label}" via ${strategy.name}`);
        return locator;
      } catch (error) {
        // Continue to next strategy
        log.info(`   ⚠️  Strategy "${strategy.name}" failed, trying next...`);
      }
    }

    throw new Error(`Could not find dropdown: ${label}`);
  }

  private async selectOption(page: Page, value: string): Promise<void> {
    const strategies = [
      {
        name: 'select option',
        fn: () => page.selectOption('select', { label: value }),
      },
      { name: 'li click', fn: () => page.click(`li:has-text("${value}")`) },
      {
        name: 'role option',
        fn: () => page.locator(`[role="option"]:has-text("${value}")`).click(),
      },
      {
        name: 'option click',
        fn: () => page.click(`option:has-text("${value}")`),
      },
    ];

    for (const strategy of strategies) {
      try {
        await strategy.fn();
        log.info(`✅ Selected option "${value}" via ${strategy.name}`);
        return;
      } catch (error) {
        // Continue to next strategy
        log.info(`   ⚠️  Strategy "${strategy.name}" failed, trying next...`);
      }
    }

    throw new Error(`Could not select option: ${value}`);
  }

  private async waitForLoadingComplete(page: Page): Promise<void> {
    const loadingSelectors = [
      '.loading-spinner',
      '.loader',
      '.loading',
      '[class*="loading"]',
      '[class*="spinner"]',
    ];

    for (const selector of loadingSelectors) {
      try {
        await page.waitForSelector(selector, {
          state: 'hidden',
          timeout: 3000,
        });
        log.info(`✅ Loading indicator "${selector}" disappeared`);
      } catch (error) {
        // Ignore - selector might not exist or already gone
        log.info(`   ⚠️  Loading indicator "${selector}" not found or already hidden`);
      }
    }
  }

  /**
   * 🔄 Extract data with flexible selectors
   */
  async extractData(
    page: Page,
    extractionRules: {
      fields: Array<{
        name: string;
        selector: string;
        transform?: string;
        attribute?: string;
      }>;
    }
  ): Promise<Record<string, any>> {
    const result: Record<string, any> = {};

    for (const rule of extractionRules.fields) {
      try {
        const elements = page.locator(rule.selector);
        const count = await elements.count();

        if (count > 0) {
          if (count === 1) {
            const el = elements.first();
            result[rule.name] = await this.extractValue(el, rule);
          } else {
            const values = [];
            for (let i = 0; i < Math.min(count, 10); i++) {
              const el = elements.nth(i);
              values.push(await this.extractValue(el, rule));
            }
            result[rule.name] = values;
          }
          log.info(`✅ Extracted "${rule.name}" (${count} items)`);
        } else {
          log.warn(`⚠️ No elements found for "${rule.name}" with selector: ${rule.selector}`);
          result[rule.name] = null;
        }
      } catch (error: any) {
        log.warn(`⚠️ Could not extract ${rule.name}: ${error?.message}`);
        result[rule.name] = null;
      }
    }

    return result;
  }

  private async extractValue(element: any, rule: any): Promise<any> {
    const transform = rule.transform || 'text';

    try {
      switch (transform) {
        case 'text':
          return await element.textContent();
        case 'html':
          return await element.innerHTML();
        case 'attribute':
          return await element.getAttribute(rule.attribute || 'value');
        case 'json':
          const text = await element.textContent();
          try {
            return JSON.parse(text);
          } catch {
            return text;
          }
        default:
          return await element.textContent();
      }
    } catch (error: any) {
      log.warn(`⚠️ Could not extract value: ${error?.message}`);
      return null;
    }
  }

  async executeWorkflow(page: Page, task: AutomationTask): Promise<void> {
    log.info(`🔧 Executing workflow for task: ${task.id}`);

    try {
      // Navigate to target URL
      await page.goto(task.target.url, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      log.info(`✅ Workflow completed for task: ${task.id}`);
    } catch (error: any) {
      log.error(`❌ Workflow failed for task ${task.id}:`, error);
      throw error;
    }
  }
}
