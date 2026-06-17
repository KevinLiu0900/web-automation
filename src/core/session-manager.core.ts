import { Page } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';
import crypto from 'crypto';
import { log } from '../utils/logger';
import { getOrCreateFilePath } from '../utils/ensure-exists';

interface StoredSession {
  storageState: any;
  cookies: any[];
  localStorage: any;
  sessionStorage: any;
  username: string;
  targetUrl: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

export class SessionManager {
  private sessionStoragePath: string;
  private memoryCache: Map<string, StoredSession> = new Map();

  constructor() {
    this.sessionStoragePath = getOrCreateFilePath('sessions');
  }

  /**
   * 🔐 AUTHENTICATION & SESSION PERSISTENCE
   * - Logs in to target site
   * - Handles post-login redirects
   * - Persists session state (cookies/tokens)
   * - Skips login on subsequent runs
   */
  async getOrCreateSession(
    taskId: string,
    credentials: { username: string; password: string },
    targetUrl: string,
    page: Page
  ): Promise<StoredSession> {
    const sessionKey = this.generateSessionKey(credentials.username, targetUrl);

    // 1️⃣ Try to load persisted session
    let storedSession = await this.loadPersistedSession(sessionKey);

    if (storedSession) {
      // 2️⃣ Validate session
      const isValid = await this.validateSession(storedSession, page);
      if (isValid) {
        log.info(`✅ Reusing persisted session for ${credentials.username} @ ${targetUrl}`);
        // Restore storage state
        await page.context().addInitScript({
          content: `
            const storage = ${JSON.stringify(storedSession.localStorage)};
            Object.keys(storage).forEach(key => {
              localStorage.setItem(key, storage[key]);
            });
            
            const sessionStorage = ${JSON.stringify(storedSession.sessionStorage)};
            Object.keys(sessionStorage).forEach(key => {
              sessionStorage.setItem(key, sessionStorage[key]);
            });
          `,
        });

        // Restore cookies
        await page.context().addCookies(storedSession.cookies);

        // Update last used time
        storedSession.lastUsedAt = new Date().toISOString();
        await this.persistSession(sessionKey, storedSession);

        return storedSession;
      } else {
        log.info(`⏰ Session expired for ${credentials.username}, re-authenticating...`);
      }
    }

    // 3️⃣ Perform fresh login
    log.info(`🔑 Performing fresh login for ${credentials.username} @ ${targetUrl}`);

    const session = await this.performLogin(page, credentials, targetUrl);

    // 4️⃣ Persist session
    await this.persistSession(sessionKey, session);
    this.memoryCache.set(sessionKey, session);

    log.info(`💾 Session persisted for ${credentials.username} @ ${targetUrl}`);
    return session;
  }

  private async performLogin(
    page: Page,
    credentials: { username: string; password: string },
    targetUrl: string
  ): Promise<StoredSession> {
    // Navigate to login page
    await page.goto(`${targetUrl}/login`, { waitUntil: 'networkidle' });

    // Detect login form structure
    const loginType = await this.detectLoginType(page);
    log.info(`🔍 Detected login type: ${loginType}`);

    // Fill credentials with self-healing
    await this.fillFieldWithFallback(page, 'username', credentials.username);
    await this.fillFieldWithFallback(page, 'password', credentials.password);

    // Click login button
    await this.clickWithFallback(page, 'Sign In', 'button');

    // ⚡ Handle post-login redirects
    await this.handleRedirects(page);

    // Capture session state
    const context = page.context();
    const cookies = await context.cookies();
    const storageState = await context.storageState();

    const localStorage = await page.evaluate(() => ({
      ...window.localStorage,
    }));
    const sessionStorage = await page.evaluate(() => ({
      ...window.sessionStorage,
    }));

    // Calculate expiry
    const expiresAt = this.calculateSessionExpiry(cookies);

    return {
      storageState,
      cookies,
      localStorage,
      sessionStorage,
      username: credentials.username,
      targetUrl,
      createdAt: new Date().toISOString(),
      lastUsedAt: new Date().toISOString(),
      expiresAt,
    };
  }

  private async detectLoginType(page: Page): Promise<string> {
    const hasEmail = await page.isVisible(
      'input[type="email"], input[name="email"], input[placeholder*="email"]'
    );
    if (hasEmail) return 'email';

    const hasUsername = await page.isVisible('input[name="username"], input[name="user"]');
    if (hasUsername) return 'standard';

    // Check for SSO
    const hasSSO = await page.isVisible(
      'button:has-text("SSO"), button:has-text("Single Sign-On")'
    );
    if (hasSSO) return 'sso';

    return 'standard';
  }

  private async handleRedirects(page: Page): Promise<void> {
    let redirectCount = 0;
    const maxRedirects = 5;

    while (redirectCount < maxRedirects) {
      const currentUrl = page.url();
      await page.waitForTimeout(500);
      const newUrl = page.url();

      if (currentUrl === newUrl) {
        break;
      }
      redirectCount++;
      await page.waitForLoadState('networkidle');
    }

    log.info(`🔄 Handled ${redirectCount} redirects`);
  }

  private async validateSession(session: StoredSession, page: Page): Promise<boolean> {
    // Check if session has expired
    if (new Date(session.expiresAt) < new Date()) {
      return false;
    }

    // Check session age (max 24 hours)
    const age = Date.now() - new Date(session.createdAt).getTime();
    if (age > 24 * 60 * 60 * 1000) {
      return false;
    }

    // Quick validation: try to navigate to protected page
    try {
      await page.goto(session.targetUrl, {
        waitUntil: 'networkidle',
        timeout: 5000,
      });

      // Check for login indicator
      const isLoggedIn = await page.isVisible('user-profile-selector, .user-menu, .logout-button');
      return isLoggedIn;
    } catch (error) {
      return false;
    }
  }

  private async persistSession(sessionKey: string, session: StoredSession): Promise<void> {
    const filePath = path.join(this.sessionStoragePath, `${sessionKey}.session.json`);
    await fs.writeFile(filePath, JSON.stringify(session, null, 2));
  }

  private async loadPersistedSession(sessionKey: string): Promise<StoredSession | null> {
    if (this.memoryCache.has(sessionKey)) {
      return this.memoryCache.get(sessionKey)!;
    }

    const filePath = path.join(this.sessionStoragePath, `${sessionKey}.session.json`);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const session = JSON.parse(content);
      this.memoryCache.set(sessionKey, session);
      return session;
    } catch (error) {
      return null;
    }
  }

  private generateSessionKey(username: string, targetUrl: string): string {
    const normalizedUrl = new URL(targetUrl).hostname;
    return crypto.createHash('md5').update(`${username}_${normalizedUrl}`).digest('hex');
  }

  private calculateSessionExpiry(cookies: any[]): string {
    let minExpiry = new Date();
    minExpiry.setDate(minExpiry.getDate() + 1); // Default 1 day

    for (const cookie of cookies) {
      if (cookie.expires) {
        const expiry = new Date(cookie.expires * 1000);
        if (expiry < minExpiry) {
          minExpiry = expiry;
        }
      }
    }

    return minExpiry.toISOString();
  }

  private async fillFieldWithFallback(page: Page, label: string, value: string): Promise<void> {
    const strategies = [
      () => page.getByLabel(label, { exact: false }),
      () => page.getByPlaceholder(label),
      () => page.getByRole('textbox', { name: label }),
      () => page.locator(`input[name*="${label.toLowerCase()}"]`),
      () => page.locator(`input[placeholder*="${label}"]`),
    ];

    for (const strategy of strategies) {
      try {
        const locator = strategy();
        await locator.waitFor({ timeout: 2000 });
        await locator.fill(value);
        return;
      } catch (error) {
        // Continue to next strategy
      }
    }

    log.warn(`⚠️ Could not find field: ${label}`);
  }

  private async clickWithFallback(
    page: Page,
    text: string,
    type: string = 'button'
  ): Promise<void> {
    const strategies = [
      () => page.getByRole('button', { name: text }),
      () => page.getByText(text),
      () => page.locator(`${type}:has-text("${text}")`),
      () => page.locator(`input[type="submit"][value*="${text}"]`),
      () => page.locator(`[aria-label*="${text}"]`),
    ];

    for (const strategy of strategies) {
      try {
        await strategy().click();
        return;
      } catch (error) {
        // Continue to next strategy
      }
    }

    log.warn(`⚠️ Could not click: ${text}`);
  }
}
