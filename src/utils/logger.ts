// src/utils/logger.ts

import chalk from 'chalk';

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  SILENT = 4,
}

export interface LoggerOptions {
  level?: LogLevel;
  showTimestamps?: boolean;
  showColors?: boolean;
}

export class Logger {
  private static instance: Logger;
  private level: LogLevel = LogLevel.INFO;
  private showTimestamps: boolean = true;
  private showColors: boolean = true;
  private startTime: number = Date.now();

  private constructor(options: LoggerOptions = {}) {
    this.level = options.level ?? LogLevel.INFO;
    this.showTimestamps = options.showTimestamps ?? true;
    this.showColors = options.showColors ?? true;
  }

  static getInstance(options?: LoggerOptions): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger(options);
    }
    return Logger.instance;
  }

  private formatMessage(level: string, message: string, ...args: any[]): string {
    const parts: string[] = [];

    if (this.showTimestamps) {
      const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(2);
      parts.push(chalk.gray(`[${elapsed}s]`));
    }

    parts.push(level);
    parts.push(message);

    if (args.length > 0) {
      parts.push(
        ...args.map(a => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)))
      );
    }

    return parts.join(' ');
  }

  private shouldLog(level: LogLevel): boolean {
    return level >= this.level;
  }

  private write(level: LogLevel, message: string, ...args: any[]): void {
    if (!this.shouldLog(level)) return;

    const levelNames: Record<string, any> = {
      [LogLevel.DEBUG]: chalk.gray('🐛 DEBUG:'),
      [LogLevel.INFO]: chalk.cyan('ℹ️  INFO:'),
      [LogLevel.WARN]: chalk.yellow('⚠️  WARN:'),
      [LogLevel.ERROR]: chalk.red('❌ ERROR:'),
    };

    const formatted = this.formatMessage(levelNames[level], message, ...args);

    if (level >= LogLevel.ERROR) {
      console.error(formatted);
    } else {
      console.log(formatted);
    }
  }

  // ─── Core Logging Methods ───────────────────────────────────────────────

  debug(message: string, ...args: any[]): void {
    this.write(LogLevel.DEBUG, message, ...args);
  }

  info(message: string, ...args: any[]): void {
    this.write(LogLevel.INFO, message, ...args);
  }

  warn(message: string, ...args: any[]): void {
    this.write(LogLevel.WARN, message, ...args);
  }

  error(message: string, ...args: any[]): void {
    this.write(LogLevel.ERROR, message, ...args);
  }

  // ─── Task Lifecycle Logging ─────────────────────────────────────────────

  /**
   * Log execution start with task count and layers
   */
  startExecution(totalTasks: number, totalLayers: number): void {
    this.info(
      chalk.cyan.bold(`📦 Starting task execution`) +
        chalk.gray(` (${totalTasks} tasks across ${totalLayers} layers)`)
    );
  }

  /**
   * Log layer header
   */
  layerHeader(currentLayer: number, totalLayers: number, taskCount: number): void {
    console.log(`------------------------------------------------`);
    this.info(
      chalk.cyan.bold(`📍 Layer ${currentLayer}/${totalLayers}`) +
        chalk.gray(` - ${taskCount} task(s)`)
    );
    console.log(`------------------------------------------------`);
  }

  /**
   * Log cache hit
   */
  cacheHit(executed: number, total: number, workspace: string, task: string): void {
    this.debug(
      `  ${chalk.yellow('⚡')} [${chalk.bold(executed)}/${total}] ${chalk.yellow('Cache hit:')} ${chalk.cyan(workspace)}${chalk.gray(':')}${chalk.cyan(task)}`
    );
  }

  /**
   * Log task execution start
   */
  executing(executed: number, total: number, workspace: string, task: string): void {
    this.info(
      `  ${chalk.blue('🔨')} [${chalk.bold(executed)}/${total}] ${chalk.blue('Executing:')} ${chalk.cyan(workspace)}${chalk.gray(':')}${chalk.cyan(task)}`
    );
  }

  /**
   * Log task completion
   */
  completed(
    executed: number,
    total: number,
    workspace: string,
    task: string,
    duration: number
  ): void {
    this.info(
      `  ${chalk.green('✓')} [${chalk.bold(executed)}/${total}] ${chalk.green('Completed:')} ${chalk.cyan(workspace)}${chalk.gray(':')}${chalk.cyan(task)} ${chalk.gray(`(${duration}ms)`)}`
    );
  }

  /**
   * Log task failure
   */
  failed(executed: number, total: number, workspace: string, task: string): void {
    this.error(
      `  ${chalk.red('✗')} [${chalk.bold(executed)}/${total}] ${chalk.red('Failed:')} ${chalk.cyan(workspace)}${chalk.gray(':')}${chalk.cyan(task)}`
    );
  }

  /**
   * Log all tasks completed successfully
   */
  allTasksCompleted(): void {
    console.log(`\n${chalk.green.bold('✅ All tasks completed successfully!')}\n`);
  }

  // ─── Browser & Automation Logging ──────────────────────────────────────

  /**
   * Log browser launch
   */
  browserLaunched(headless: boolean, proxy?: string): void {
    const mode = headless ? 'headless' : 'headed';
    this.debug(`🌐 Browser launched (${chalk.cyan(mode)})`);
    if (proxy) this.debug(`   Proxy: ${chalk.cyan(proxy)}`);
  }

  /**
   * Log session creation
   */
  sessionCreated(username: string, target: string): void {
    this.debug(`🔑 Session created for ${chalk.cyan(username)} @ ${chalk.cyan(target)}`);
  }

  /**
   * Log session reuse (cache hit)
   */
  sessionReused(username: string, target: string): void {
    this.debug(`♻️  Session reused for ${chalk.cyan(username)} @ ${chalk.cyan(target)}`);
  }

  /**
   * Log login attempt
   */
  loginAttempt(username: string, target: string): void {
    this.info(`🔐 Logging in as ${chalk.cyan(username)} @ ${chalk.cyan(target)}`);
  }

  /**
   * Log login success
   */
  loginSuccess(username: string, target: string): void {
    this.debug(`✅ Login successful for ${chalk.cyan(username)} @ ${chalk.cyan(target)}`);
  }

  /**
   * Log login failure
   */
  loginFailed(username: string, target: string, error: string): void {
    this.error(`❌ Login failed for ${chalk.cyan(username)} @ ${chalk.cyan(target)}: ${error}`);
  }

  /**
   * Log navigation start
   */
  navigating(path: string[]): void {
    this.debug(`🧭 Navigating: ${chalk.cyan(path.join(' > '))}`);
  }

  /**
   * Log form filling
   */
  fillingForm(fields: Record<string, string>): void {
    this.debug(`📝 Filling form: ${Object.keys(fields).join(', ')}`);
  }

  /**
   * Log dropdown selection
   */
  dropdownSelect(label: string, value: string): void {
    this.debug(`📋 Selected ${chalk.cyan(label)} = ${chalk.cyan(value)}`);
  }

  /**
   * Log field fill success
   */
  fieldFilled(label: string): void {
    this.debug(`   ✅ ${chalk.green(`Filled: ${label}`)}`);
  }

  /**
   * Log field fill failure
   */
  fieldFailed(label: string, strategy: string): void {
    this.warn(`   ⚠️  Could not fill ${chalk.cyan(label)} using ${strategy}`);
  }

  /**
   * Log submission
   */
  submittingForm(): void {
    this.debug(`📤 Submitting form`);
  }

  /**
   * Log data extraction
   */
  extractingData(fields: string[]): void {
    this.debug(`📊 Extracting: ${fields.join(', ')}`);
  }

  /**
   * Log fallback strategy usage
   */
  usingFallback(element: string, strategy: string, attempt: number): void {
    this.warn(
      `   🔄 Using fallback ${chalk.yellow(strategy)} for ${chalk.cyan(element)} (attempt ${attempt})`
    );
  }

  /**
   * Log all strategies exhausted
   */
  allStrategiesFailed(element: string): void {
    this.error(`   ❌ All strategies failed for ${chalk.cyan(element)}`);
  }

  /**
   * Log telemetry capture
   */
  telemetryCaptured(taskId: string, files: string[]): void {
    this.warn(`📊 Telemetry captured for ${chalk.cyan(taskId)}`);
    files.forEach(f => this.debug(`   📄 ${f}`));
  }

  /**
   * Log retry attempt
   */
  retryAttempt(taskId: string, attempt: number, maxAttempts: number, delay: number): void {
    this.warn(`🔄 Retry ${attempt}/${maxAttempts} for ${chalk.cyan(taskId)} (delay: ${delay}ms)`);
  }

  /**
   * Log queue status
   */
  queueStatus(pending: number, processing: number, completed: number, failed: number): void {
    const parts: string[] = [];
    if (pending > 0) parts.push(`${chalk.yellow(pending)} pending`);
    if (processing > 0) parts.push(`${chalk.blue(processing)} processing`);
    if (completed > 0) parts.push(`${chalk.green(completed)} completed`);
    if (failed > 0) parts.push(`${chalk.red(failed)} failed`);

    if (parts.length === 0) {
      this.debug('📦 Queue empty');
    } else {
      this.debug(`📦 Queue: ${parts.join(', ')}`);
    }
  }

  /**
   * Log worker status
   */
  workerStatus(active: number, total: number): void {
    this.debug(`👷 Workers: ${chalk.cyan(active)}/${chalk.cyan(total)} active`);
  }

  /**
   * Log session cleanup
   */
  sessionCleaned(taskId: string): void {
    this.debug(`🧹 Session cleaned for ${chalk.cyan(taskId)}`);
  }

  /**
   * Log browser shutdown
   */
  browserShutdown(): void {
    this.info('🛑 Browser shutdown complete');
  }

  /**
   * Log execution summary
   */
  executionSummary(total: number, succeeded: number, failed: number, duration: number): void {
    console.log('\n' + '='.repeat(60));
    console.log(chalk.bold('📊 Execution Summary'));
    console.log('='.repeat(60));
    console.log(`  Total Tasks:  ${chalk.cyan(total)}`);
    console.log(`  Succeeded:    ${chalk.green(succeeded)}`);
    console.log(`  Failed:       ${failed > 0 ? chalk.red(failed) : chalk.gray(failed)}`);
    console.log(`  Duration:     ${chalk.cyan(duration.toFixed(2))}s`);

    if (failed === 0) {
      console.log(`\n${chalk.green.bold('✅ All tasks completed successfully!')}`);
    } else {
      console.log(`\n${chalk.red.bold(`⚠️  ${failed} task(s) failed`)}`);
    }
    console.log('='.repeat(60) + '\n');
  }

  /**
   * Log cache stats
   */
  cacheStats(hits: number, misses: number): void {
    const total = hits + misses;
    const rate = total > 0 ? ((hits / total) * 100).toFixed(1) : '0.0';
    this.info(
      `💾 Cache: ${chalk.cyan(hits)} hits, ${chalk.cyan(misses)} misses (${rate}% hit rate)`
    );
  }

  // ─── Error & Warning Helpers ───────────────────────────────────────────

  /**
   * Log error with context
   */
  errorWithContext(title: string, message: string): void {
    this.error(`${chalk.red(`❌ ${title}:`)} ${message}`);
  }

  /**
   * Log success message
   */
  success(message: string): void {
    console.log(`${chalk.green('✓')} ${message}`);
  }

  /**
   * Log help text
   */
  help(): void {
    console.log(`
${chalk.cyan.bold('bravebird')} ${chalk.gray('- Browser automation system with stealth, self-healing, and async orchestration')}

${chalk.bold('Usage:')}
  ${chalk.cyan('bravebird start')}
  ${chalk.cyan('bravebird submit')}
  ${chalk.cyan('bravebird status <task-id>')}
  ${chalk.cyan('bravebird list')}
  ${chalk.cyan('bravebird clean')}

${chalk.bold('Examples:')}
  ${chalk.gray('bravebird start --port 3000 --concurrency 4')}
  ${chalk.gray('bravebird submit --username user --password pass --target https://example.com')}
  ${chalk.gray('bravebird status task_123456')}
  ${chalk.gray('bravebird list --status completed')}
    `);
  }

  /**
   * Log cache clearing
   */
  clearingCache(): void {
    this.info(`${chalk.yellow('🧹')} Clearing cache...`);
  }

  /**
   * Log task not found error
   */
  taskNotFound(task: string): void {
    this.errorWithContext('Error', `Task "${chalk.cyan(task)}" not found`);
  }

  /**
   * Log target not found warning
   */
  targetNotFound(target: string): void {
    this.warn(`⚠️  Target "${chalk.cyan(target)}" not found`);
  }

  /**
   * Log no package.json error (kept for compatibility)
   */
  noPackageJson(workspace: string): void {
    this.errorWithContext('Error', `No package.json in ${chalk.cyan(workspace)}`);
  }

  /**
   * Log missing script error (kept for compatibility)
   */
  noScript(task: string, workspace: string): void {
    this.errorWithContext(
      'Error',
      `No script "${chalk.cyan(task)}" found in ${chalk.cyan(workspace)}`
    );
  }

  /**
   * Log circular dependency error (kept for compatibility)
   */
  circularDependency(): void {
    this.errorWithContext('Error', 'Circular dependency detected in task graph');
  }

  /**
   * Log and return error
   */
  throwError(message: string, ...args: any[]): never {
    this.error(message, ...args);
    throw new Error(message);
  }

  /**
   * Log warning and return false
   */
  warnAndReturn(message: string, ...args: any[]): false {
    this.warn(message, ...args);
    return false;
  }

  // ─── Configuration Methods ─────────────────────────────────────────────

  /**
   * Set log level
   */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /**
   * Enable/disable colors
   */
  setColors(enabled: boolean): void {
    this.showColors = enabled;
    if (!enabled) {
      chalk.level = 0;
    }
  }

  /**
   * Enable/disable timestamps
   */
  setTimestamps(enabled: boolean): void {
    this.showTimestamps = enabled;
  }

  /**
   * Reset timer
   */
  resetTimer(): void {
    this.startTime = Date.now();
  }

  // ─── Color Helpers ──────────────────────────────────────────────────────

  static colors = {
    task: (id: string) => chalk.cyan(id),
    target: (url: string) => chalk.magenta(url),
    user: (name: string) => chalk.green(name),
    duration: (ms: number) => chalk.yellow(`${ms}ms`),
    status: (status: string) => {
      switch (status) {
        case 'completed':
          return chalk.green(status);
        case 'failed':
          return chalk.red(status);
        case 'processing':
          return chalk.yellow(status);
        case 'pending':
          return chalk.blue(status);
        default:
          return chalk.gray(status);
      }
    },
  };
}

// ─── Export singleton instance ────────────────────────────────────────────

export const logger = Logger.getInstance();

// ─── Convenience exports ──────────────────────────────────────────────────

export const log = {
  debug: (...args: any[]) => logger.debug(args[0], ...args.slice(1)),
  info: (...args: any[]) => logger.info(args[0], ...args.slice(1)),
  warn: (...args: any[]) => logger.warn(args[0], ...args.slice(1)),
  error: (...args: any[]) => logger.error(args[0], ...args.slice(1)),
};
