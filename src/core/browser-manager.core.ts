import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { randomUserAgent } from '../utils/user-agents';
import type { BrowserOptions } from '../types/browser.type';
import { log } from '../utils/logger';

export class BrowserManager {
  private browser: Browser | null = null;
  private contexts: Map<string, BrowserContext> = new Map();
  private pages: Map<string, Page> = new Map();

  /**
   * 🛡️ STEALTH INFRASTRUCTURE & FINGERPRINTING
   * - Hides navigator.webdriver
   * - Realistic user-agents
   * - Custom headers
   * - Proxy support
   */
  async initialize(options: BrowserOptions = {}): Promise<Browser> {
    if (this.browser) {
      return this.browser;
    }

    // Stealth arguments to avoid detection
    const launchArgs = [
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-web-security',
      '--disable-features=IsolateOrigins,site-per-process',
      '--disable-site-isolation-trials',
      '--disable-features=BlockInsecurePrivateNetworkRequests',
      '--disable-features=OutOfBlinkCors',
      '--disable-gpu',
      '--disable-software-rasterizer',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-component-extensions-with-background-pages',
      '--disable-default-apps',
      '--disable-extensions',
      '--disable-plugins',
      '--disable-translate',
      '--disable-sync',
      '--metrics-recording-only',
      '--no-first-run',
      '--safebrowsing-disable-auto-update',
      '--password-store=basic',
      '--use-mock-keychain',
      '--force-webrtc-ip-handling-policy=default_public_interface_only',
    ];

    // Add proxy if configured
    if (options.useProxy && options.proxyUrl) {
      launchArgs.push(`--proxy-server=${options.proxyUrl}`);
    }

    log.info(`🚀 Launching browser with stealth configuration...`);

    this.browser = await chromium.launch({
      headless: options.headless ?? false,
      args: launchArgs,
    });

    log.info(`✅ Browser launched successfully`);
    return this.browser;
  }

  /**
   * 🔒 Create isolated context with stealth features
   */
  async createIsolatedContext(
    sessionId: string,
    options: BrowserOptions = {}
  ): Promise<{ context: BrowserContext; page: Page }> {
    const browser = await this.initialize(options);

    // Generate realistic user agent
    const userAgent = randomUserAgent();

    // Create context with stealth settings
    const context = await browser.newContext({
      userAgent: userAgent,
      viewport: options.viewport || { width: 1920, height: 1080 },
      locale: 'en-US,en;q=0.9',
      timezoneId: 'America/New_York',
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
      acceptDownloads: true,
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        Connection: 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
      },
    });

    // Add stealth scripts to hide automation
    await context.addInitScript({
      content: `
        // Hide webdriver
        Object.defineProperty(navigator, 'webdriver', {
          get: () => undefined
        });
        
        // Override navigator properties
        const originalNavigator = navigator;
        const newNavigator = {};
        Object.getOwnPropertyNames(originalNavigator).forEach(prop => {
          if (prop !== 'webdriver') {
            Object.defineProperty(newNavigator, prop, {
              value: originalNavigator[prop],
              configurable: true,
              enumerable: true,
              writable: true
            });
          }
        });
        Object.defineProperty(newNavigator, 'webdriver', {
          get: () => undefined,
          configurable: true,
          enumerable: true
        });
        
        // Chrome detection
        window.chrome = {
          runtime: {}
        };
        
        // Plugins
        Object.defineProperty(navigator, 'plugins', {
          get: () => [1, 2, 3, 4, 5]
        });
        
        // Languages
        Object.defineProperty(navigator, 'languages', {
          get: () => ['en-US', 'en']
        });
        
        // WebGL
        const getParameter = WebGLRenderingContext.prototype.getParameter;
        WebGLRenderingContext.prototype.getParameter = function(parameter) {
          if (parameter === 37445) {
            return 'Intel Inc.';
          }
          if (parameter === 37446) {
            return 'Intel Iris OpenGL Engine';
          }
          return getParameter(parameter);
        };
      `,
    });

    const page = await context.newPage();

    // Store references
    this.contexts.set(sessionId, context);
    this.pages.set(sessionId, page);

    log.info(`🔒 Created isolated context for session: ${sessionId}`);

    return { context, page };
  }

  /**
   * 🧹 Clean up resources
   */
  async closeSession(sessionId: string): Promise<void> {
    if (this.contexts.has(sessionId)) {
      await this.contexts.get(sessionId)!.close();
      this.contexts.delete(sessionId);
      this.pages.delete(sessionId);
      log.info(`🧹 Cleaned up session: ${sessionId}`);
    }
  }

  async closeAll(): Promise<void> {
    for (const [id, context] of this.contexts) {
      await context.close();
    }
    this.contexts.clear();
    this.pages.clear();

    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
    log.info(`🧹 All browser resources cleaned up`);
  }

  getPage(sessionId: string): Page | undefined {
    return this.pages.get(sessionId);
  }

  getContext(sessionId: string): BrowserContext | undefined {
    return this.contexts.get(sessionId);
  }

  private persistentContext: BrowserContext | null = null;

  async getPersistentContext(): Promise<BrowserContext> {
    if (this.persistentContext) {
      return this.persistentContext;
    }

    // Launch browser
    this.browser = await chromium.launch({
      headless: false,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage',
        '--no-sandbox',
      ],
    });

    // Create persistent context
    this.persistentContext = await this.browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    });

    return this.persistentContext;
  }

  async shutdown() {
    if (this.persistentContext) {
      await this.persistentContext.close();
      this.persistentContext = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
