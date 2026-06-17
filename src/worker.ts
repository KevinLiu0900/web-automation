import { BrowserManager } from './core/browser-manager.core';
import { SessionManager } from './core/session-manager.core';
import { AutomationEngine } from './core/automation-engine.core';
import { TelemetryCapture } from './core/telemetry';
import { AutomationTask, TaskResult } from './types';
import { log } from './utils/logger';

export class AutomationWorker {
  private browserManager: BrowserManager;
  private sessionManager: SessionManager;
  private automationEngine: AutomationEngine;
  private telemetry: TelemetryCapture;
  private isProcessing: boolean = false;

  constructor() {
    this.browserManager = new BrowserManager();
    this.sessionManager = new SessionManager();
    this.automationEngine = new AutomationEngine();
    this.telemetry = new TelemetryCapture();
  }

  /**
   * ⚡ ASYNCHRONOUS ORCHESTRATION
   * - Worker receives tasks asynchronously
   * - Efficient browser context management
   * - Isolated task sessions
   */
  async processTask(task: AutomationTask): Promise<TaskResult> {
    const taskId = task.id;
    const startTime = Date.now();
    let attempts = 0;
    let page = undefined;
    let context = null;
    let sessionId = `session_${taskId}`;

    log.info(`🚀 Starting task ${taskId}`);
    log.info(`🎯 Target: ${task.target.url}`);
    log.info(`👤 User: ${task.credentials.username}`);

    try {
      // Initialize browser with stealth settings
      const browser = await this.browserManager.initialize({
        headless: task.execution?.headless ?? false,
        useProxy: task.execution?.useProxy ?? false,
        proxyUrl: task.execution?.proxyUrl,
      });

      // Create isolated context for this task
      const { context: ctx, page: pg } = await this.browserManager.createIsolatedContext(
        sessionId,
        {
          viewport: { width: 1920, height: 1080 },
        }
      );
      context = ctx;
      page = pg;

      // 🔐 Authentication & Session Persistence
      await this.sessionManager.getOrCreateSession(
        taskId,
        task.credentials,
        task.target.loginUrl || task.target.url,
        page
      );

      // 🧭 Deep Navigation
      if (task.params.navigationPath) {
        await this.automationEngine.navigateDeep(page, task.params.navigationPath);
      }

      // Navigate to search interface
      if (task.target.searchUrl) {
        await page.goto(task.target.searchUrl, { waitUntil: 'networkidle' });
      }

      // 📝 Handle dynamic forms
      const formFields: Record<string, string> = {};

      if (task.params.patientId) {
        formFields['Patient ID'] = task.params.patientId;
      }
      if (task.params.dob) {
        formFields['Date of Birth'] = task.params.dob;
      }
      if (task.params.treatmentCode) {
        // Handle as dropdown
        await this.automationEngine.handleDynamicDropdown(
          page,
          'Treatment Code',
          task.params.treatmentCode
        );
      }

      // Fill remaining form fields
      if (task.params.formFields) {
        Object.assign(formFields, task.params.formFields);
      }

      await this.automationEngine.fillFormWithSelfHealing(page, formFields);

      // Click submit with self-healing
      await this.automationEngine.clickWithMultipleStrategies(page, 'Search');
      await page.waitForLoadState('networkidle');

      // 📊 Extract data
      let result = {};
      if (task.params.extractionRules) {
        result = await this.automationEngine.extractData(page, task.params.extractionRules);
      } else {
        // Generic extraction
        result = await page.evaluate(() => ({
          title: document.title,
          url: window.location.href,
          text: document.body.textContent?.slice(0, 1000),
        }));
      }

      const completedAt = new Date().toISOString();
      const duration = Date.now() - startTime;

      // Cleanup
      await this.browserManager.closeSession(sessionId);

      return {
        taskId,
        status: 'success',
        data: result,
        metadata: {
          startedAt: new Date(startTime).toISOString(),
          completedAt,
          duration,
          attempts: attempts + 1,
          target: task.target.url,
        },
      };
    } catch (error) {
      // 📊 Capture telemetry on failure
      await this.telemetry.capture(taskId, error as Error, page, {
        task: task,
        attempt: attempts + 1,
      });

      // Cleanup
      if (page) {
        await this.browserManager.closeSession(sessionId);
      }

      throw error;
    }
  }

  async shutdown(): Promise<void> {
    await this.browserManager.closeAll();
    log.info('✅ Worker shutdown complete');
  }
}
