import * as fs from 'fs/promises';
import * as path from 'path';
import { Page } from 'playwright';
import { log } from '../utils/logger';
import { getOrCreateFilePath } from '../utils/ensure-exists';

export interface TelemetryData {
  taskId: string;
  error: string;
  timestamp: string;
  stackTrace?: string;
  screenshot?: string; // base64
  html?: string;
  url?: string;
  browserInfo?: {
    userAgent: string;
    viewport: string;
  };
}

export class TelemetryCapture {
  private telemetryPath: string;

  constructor() {
    this.telemetryPath = getOrCreateFilePath('telemetry');
  }

  /**
   * 📊 ROBUSTNESS & TELEMETRY
   * - Captures error logs, screenshots, HTML snapshots
   * - Retry mechanisms
   * - Comprehensive debugging data
   */
  async capture(taskId: string, error: Error, page?: Page, context?: any): Promise<void> {
    log.info(`📊 Capturing telemetry for task ${taskId}`);

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const sanitizedTaskId = taskId.replace(/[^a-zA-Z0-9-_]/g, '_');
    const basePath = path.join(
      this.telemetryPath,
      sanitizedTaskId,
      `${sanitizedTaskId}_${timestamp}`
    );

    // 1️⃣ Save error log
    const errorData: TelemetryData = {
      taskId,
      error: error.message,
      timestamp: new Date().toISOString(),
      stackTrace: error.stack,
      browserInfo: {
        userAgent: context?.userAgent || 'unknown',
        viewport: context?.viewport
          ? `${context.viewport.width}x${context.viewport.height}`
          : 'unknown',
      },
    };

    await fs.writeFile(`${basePath}_error.json`, JSON.stringify(errorData, null, 2));

    // 2️⃣ Capture screenshot if page available
    if (page) {
      try {
        const screenshot = await page.screenshot({
          type: 'jpeg',
          quality: 80,
          fullPage: true,
        });
        await fs.writeFile(`${basePath}_screenshot.jpg`, screenshot);
        log.info(`📸 Screenshot captured for ${taskId}`);
      } catch (err: any) {
        log.warn(`⚠️ Could not capture screenshot: ${err?.message}`);
      }

      // 3️⃣ Capture HTML snapshot
      try {
        const html = await page.content();
        await fs.writeFile(`${basePath}_page.html`, html);
        log.info(`📄 HTML snapshot captured for ${taskId}`);

        // Also capture URL
        const url = page.url();
        await fs.writeFile(`${basePath}_url.txt`, url);
      } catch (err: any) {
        log.warn(`⚠️ Could not capture HTML: ${err?.message}`);
      }

      // 4️⃣ Capture console logs
      try {
        const consoleLogs = await page.evaluate(() => {
          return (window as any).__consoleLogs || [];
        });
        if (consoleLogs && consoleLogs.length > 0) {
          await fs.writeFile(`${basePath}_console.json`, JSON.stringify(consoleLogs, null, 2));
        }
      } catch (err: any) {
        // Console logs not available
      }
    }

    // 5️⃣ Capture task context
    if (context) {
      await fs.writeFile(`${basePath}_context.json`, JSON.stringify(context, null, 2));
    }

    log.info(`✅ Telemetry saved for ${taskId}`);
  }

  /**
   * 🔄 Retry wrapper with exponential backoff
   */
  async withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelay: number = 1000,
    taskId?: string
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;
        log.info(`🔄 Retry ${attempt}/${maxRetries} for ${taskId || 'unknown'}`);

        if (attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt - 1);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError || new Error('All retries failed');
  }
}
