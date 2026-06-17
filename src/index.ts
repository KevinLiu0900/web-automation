// ==========================================
// 1. STEALTH & INFRASTRUCTURE LAYER
// ==========================================
import { chromium } from "playwright";
import type { BrowserContext, Page } from "playwright";
import * as fs from "fs";
import { spawn, ChildProcess } from "child_process"; // Import ChildProcess
import { Writable } from "stream"; // Import Writable for capturing stderr

interface AutomationTask {
  id: string;
  targetUrl: string;
  payload: {
    userId?: string;
    searchQuery?: string;
  };
}

const STORAGE_STATE_PATH = "auth_state.json";
const DEFAULT_CHROME_PATH =
  "C:\\Users\\kehinde\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe";

// ==========================================
// 1. STEALTH & INFRASTRUCTURE LAYER
// ==========================================
class BrowserManager {
  private context: BrowserContext | null = null;
  private browserProcess: ChildProcess | null = null;

  async getPersistentContext(port = 9222): Promise<BrowserContext> {
    if (!this.context) {
      console.log("Launching core browser engine via isolated process...");

      const uniqueTempDir = `C:/Users/kehinde/AppData/Local/Temp/playwright_isolated_${Date.now()}`;
      const chromePath = process.env.CHROME_PATH || DEFAULT_CHROME_PATH;

      const args = [
        "--headless",
        `--remote-debugging-port=${port}`,
        "--remote-debugging-address=127.0.0.1",
        `--user-data-dir=${uniqueTempDir}`,
        "--disable-blink-features=AutomationControlled",
        "--disable-gpu",
        "--single-process",
      ];

      this.browserProcess = spawn(chromePath, args, { detached: false });

      // Robust connection loop instead of fixed timeout
      let wsEndpoint: string | null = null;
      const stderrBuffer: string[] = [];

      // Capture stderr to find the DevTools WebSocket URL
      if (this.browserProcess.stderr) {
        this.browserProcess.stderr.on("data", (data) => {
          const output = data.toString();
          stderrBuffer.push(output);
          const match = output.match(/DevTools listening on (ws:\/\/.*)/);
          if (match && match[1]) {
            wsEndpoint = match[1];
          }
        });
      }

      // Wait for the WebSocket endpoint to be available
      let attempts = 0;
      const maxEndpointWaitAttempts = 20; // Max 10 seconds (20 * 500ms)
      while (!wsEndpoint && attempts < maxEndpointWaitAttempts) {
        attempts++;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      if (!wsEndpoint) {
        this.browserProcess.kill(); // Kill the process if endpoint not found
        throw new Error(
          `Could not find DevTools WebSocket endpoint in browser stderr output after ${maxEndpointWaitAttempts * 500}ms. Stderr: ${stderrBuffer.join("")}`,
        );
      }

      console.log(
        `Connecting Playwright directly over Chrome DevTools Protocol (CDP) to ${wsEndpoint}...`,
      );

      // Robust connection loop using the actual wsEndpoint
      let connected = false;
      while (!connected && attempts < 10) {
        try {
          const browser = await chromium.connectOverCDP(wsEndpoint);
          const contexts = browser.contexts();
          // @ts-ignore
          this.context =
            contexts.length > 0 ? contexts[0] : await browser.newContext();
          connected = true;
        } catch (e) {
          attempts++;
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }

      if (!this.context)
        throw new Error("Could not connect to browser via CDP");
      console.log(`Successfully connected to CDP at ${wsEndpoint}`);
    }
    return this.context;
  }

  async close() {
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
    if (this.browserProcess) {
      this.browserProcess.kill();
      this.browserProcess = null;
    }
  }
}
// ==========================================
// 2. SELF-HEALING & INTERACTION LAYER
// ==========================================
class AutomationActionEngine {
  async retryAction(action: () => Promise<void>, retries = 2): Promise<void> {
    for (let i = 0; i <= retries; i++) {
      try {
        await action();
        return;
      } catch (error) {
        if (i === retries) throw error;
        console.warn(`⚠️ Action failed, retrying (${i + 1}/${retries})...`);
      }
    }
  }

  async executeWorkflow(page: Page, task: AutomationTask) {
    console.log(`Navigating to target URL: ${task.targetUrl}`);
    await page.goto(task.targetUrl, { waitUntil: "domcontentloaded" });

    // SCENARIO 1: Session State Simulation
    if (!fs.existsSync(STORAGE_STATE_PATH)) {
      console.log(
        "No persistent state found. Initializing login workflow check...",
      );

      // Dynamic self-healing fallback locator loop
      await this.retryAction(async () => {
        try {
          console.log("Trying primary CSS selector strategy...");
          await page.locator("#login-button-v2").click({ timeout: 1500 });
        } catch {
          console.log(
            "Primary selector failed. Falling back to semantic search engine locator...",
          );
          // Fall back to a standard button fallback if layout changed
          const loginBtn = page
            .getByRole("button", { name: /download|submit/i })
            .first();
          if (await loginBtn.isVisible()) {
            await loginBtn.click({ timeout: 1500 });
          } else {
            throw new Error(
              "UI Mutation detected: Target interactions could not be matched.",
            );
          }
        }
      });

      console.log("Saving browser tokens down to persistent storage state...");
      await page.context().storageState({ path: STORAGE_STATE_PATH });
    } else {
      console.log(
        "Skipped login execution via pre-existing session state injection.",
      );
    }

    console.log("Simulating nested form navigation and input structures...");
  }
}

// ==========================================
// 3. ASYNCHRONOUS ORCHESTRATION & TELEMETRY
// ==========================================
class AutomationWorker {
  private browserManager = new BrowserManager();
  private actionEngine = new AutomationActionEngine();
  public taskQueue: AutomationTask[] = [];
  private isRunning = false;

  public addTask(task: AutomationTask) {
    this.taskQueue.push(task);
  }

  public async startWorkerLoop() {
    if (this.isRunning) return;
    this.isRunning = true;

    // FIXED: Correctly calls the matching method name on BrowserManager
    const context = await this.browserManager.getPersistentContext();

    while (this.taskQueue.length > 0) {
      const currentTask = this.taskQueue.shift();
      if (!currentTask) break;

      console.log(`\n============================`);
      console.log(`🚀 RUNNING WORKER JOB ID: ${currentTask.id}`);
      console.log(`============================`);

      try {
        const page = await context.newPage();
        await this.actionEngine.executeWorkflow(page, currentTask);
        console.log(`✅ Job ${currentTask.id} completed successfully.`);
        await page.close(); // Prevent tab memory leaks
      } catch (error) {
        console.error(`❌ Job ${currentTask.id} hit a critical error layout.`);
        const pages = context.pages();
        if (pages.length > 0) {
          await this.captureTelemetry(pages?.[0]!, currentTask.id);
        }
      }
    }
    this.isRunning = false;
    console.log(
      "\n🏁 All asynchronous pipeline jobs complete. Worker entering standby.",
    );
  }

  private async captureTelemetry(page: Page, taskId: string) {
    try {
      await page.screenshot({ path: `telemetry_${taskId}.png` });
      const html = await page.content();
      fs.writeFileSync(`telemetry_${taskId}.html`, html);
      console.log(
        `📸 Telemetry written cleanly to folder for debugging: [telemetry_${taskId}]`,
      );
    } catch (telemetryErr) {
      console.error(
        "Failed to generate debug telemetry file assets",
        telemetryErr,
      );
    }
  }
}

// ==========================================
// MAIN LOOP RUNNER
// ==========================================
const worker = new AutomationWorker();

(async () => {
  console.log("Initializing Main Automation Loop Worker Engine...");

  worker.addTask({
    id: "task_A01",
    targetUrl: "https://todomvc.com",
    payload: {},
  });
  worker.addTask({
    id: "task_A02",
    targetUrl: "https://todomvc.com",
    payload: {},
  });

  await worker.startWorkerLoop();
  console.log("\nProcess completed successfully.");
})();
