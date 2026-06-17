import { EventEmitter } from 'events';
import { AutomationTask } from '../types';
import { log } from '../utils/logger';

interface QueuedJob {
  task: AutomationTask;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  attempts: number;
  maxAttempts: number;
  result?: any;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export class MemoryQueue extends EventEmitter {
  private jobs: Map<string, QueuedJob> = new Map();
  private pendingQueue: string[] = [];
  private processing: Set<string> = new Set();
  private concurrency: number;
  private activeWorkers: number = 0;
  private isProcessing: boolean = false;
  private worker: any;

  constructor(concurrency: number = 4) {
    super();
    this.concurrency = concurrency;
    log.info(`📦 Memory queue initialized (concurrency: ${concurrency})`);
  }

  async add(task: AutomationTask): Promise<string> {
    const job: QueuedJob = {
      task,
      status: 'pending',
      attempts: 0,
      maxAttempts: task.execution?.maxRetries || 3,
    };

    this.jobs.set(task.id, job);
    this.pendingQueue.push(task.id);

    log.info(`📝 Task ${task.id} added to queue`);

    // Start processing if not already
    if (!this.isProcessing) {
      this.processQueue();
    }

    return task.id;
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    while (this.pendingQueue.length > 0 || this.activeWorkers > 0) {
      // Start new workers if capacity available
      while (this.pendingQueue.length > 0 && this.activeWorkers < this.concurrency) {
        const taskId = this.pendingQueue.shift()!;
        this.activeWorkers++;
        this.processJob(taskId);
      }

      await new Promise(resolve => setTimeout(resolve, 100));
    }

    this.isProcessing = false;
  }

  private async processJob(taskId: string): Promise<void> {
    const job = this.jobs.get(taskId);
    if (!job) {
      this.activeWorkers--;
      return;
    }

    job.status = 'processing';
    job.startedAt = new Date().toISOString();
    this.processing.add(taskId);

    try {
      log.info(`⚙️ Processing task ${taskId}`);

      // Execute the job
      const result = await this.executeJob(job);

      job.status = 'completed';
      job.result = result;
      job.completedAt = new Date().toISOString();

      log.info(`✅ Task ${taskId} completed`);
      this.emit('completed', job);
    } catch (error) {
      job.attempts++;

      if (job.attempts < job.maxAttempts) {
        // Retry with exponential backoff
        const delay = Math.min(Math.pow(2, job.attempts) * 1000, 30000);
        log.info(
          `🔄 Task ${taskId} failed, retrying in ${delay}ms (attempt ${job.attempts}/${job.maxAttempts})`
        );

        job.status = 'pending';
        setTimeout(() => {
          this.pendingQueue.unshift(taskId);
          this.processing.delete(taskId);
          this.activeWorkers--;
          this.processQueue();
        }, delay);

        return;
      } else {
        job.status = 'failed';
        job.error = (error as Error).message;
        job.completedAt = new Date().toISOString();
        log.info(`❌ Task ${taskId} failed permanently:`, (error as Error).message);
        this.emit('failed', job, error);
      }
    }

    this.processing.delete(taskId);
    this.activeWorkers--;

    // Continue processing queue
    this.processQueue();
  }

  private async executeJob(job: QueuedJob): Promise<any> {
    // This is where the automation worker processes the task
    if (!this.worker) {
      throw new Error('Worker not set');
    }
    return await this.worker.processTask(job.task);
  }

  setWorker(worker: any): void {
    this.worker = worker;
  }

  getJob(taskId: string): QueuedJob | undefined {
    return this.jobs.get(taskId);
  }

  async getStatus(taskId: string): Promise<any> {
    const job = this.jobs.get(taskId);
    if (!job) return { status: 'not_found' };

    return {
      id: taskId,
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      result: job.result,
      error: job.error,
    };
  }

  async getJobs(status?: string): Promise<QueuedJob[]> {
    const jobs = Array.from(this.jobs.values());
    if (status) {
      return jobs.filter(j => j.status === status);
    }
    return jobs;
  }

  async remove(taskId: string): Promise<void> {
    this.jobs.delete(taskId);
    this.pendingQueue = this.pendingQueue.filter(id => id !== taskId);
    this.processing.delete(taskId);
  }

  async close(): Promise<void> {
    log.info('📦 Closing memory queue...');
    this.isProcessing = false;
    while (this.activeWorkers > 0) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
}
