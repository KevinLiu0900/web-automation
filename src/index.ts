import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { MemoryQueue } from './queues/memory.queue';
import { AutomationTask } from './types';
import { AutomationWorker } from './worker';
import { generateTaskId } from './utils/generate-uuid';
import { log } from './utils/logger';

export class AutomationServer {
  private app: express.Application;
  private queue: MemoryQueue;
  private worker: AutomationWorker;
  private isRunning: boolean = false;

  constructor(queue: MemoryQueue) {
    this.app = express();
    this.queue = queue;
    this.worker = new AutomationWorker();

    // Set worker on queue
    this.queue.setWorker(this.worker);

    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    this.app.use(cors());
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));

    // Request logging
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      log.info(`📨 ${req?.method} ${req?.path}`);
      next();
    });
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (req: Request, res: Response) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        queueSize: this.queue['pendingQueue'].length,
        processing: this.queue['processing'].size,
        activeWorkers: this.queue['activeWorkers'],
      });
    });

    // Submit task
    this.app.post('/api/tasks', async (req: Request, res: Response) => {
      try {
        const taskData = req.body as Partial<AutomationTask>;

        // Validate required fields
        if (!taskData.target?.url) {
          return res.status(400).json({ error: 'Missing target URL' });
        }
        if (!taskData.credentials?.username || !taskData.credentials?.password) {
          return res.status(400).json({ error: 'Missing credentials' });
        }

        // Build complete task
        const task: AutomationTask = {
          id: taskData.id || generateTaskId(),
          type: taskData.type || 'search',
          target: taskData.target,
          credentials: taskData.credentials,
          params: taskData.params || {},
          execution: {
            priority: taskData.execution?.priority || 5,
            maxRetries: taskData.execution?.maxRetries || 3,
            timeout: taskData.execution?.timeout || 60000,
            headless: taskData.execution?.headless ?? false,
            useProxy: taskData.execution?.useProxy ?? false,
            proxyUrl: taskData.execution?.proxyUrl,
          },
          metadata: {
            submittedAt: new Date().toISOString(),
            submittedBy: taskData.metadata?.submittedBy || 'api',
            tags: taskData.metadata?.tags || [],
          },
        };

        // Add to queue
        const taskId = await this.queue.add(task);

        res.status(202).json({
          status: 'accepted',
          taskId: taskId,
          message: 'Task submitted successfully',
        });
      } catch (error) {
        res.status(500).json({
          error: 'Failed to submit task',
          message: (error as Error).message,
        });
      }
    });

    // Get task status
    this.app.get('/api/tasks/:taskId', async (req, res) => {
      try {
        const { taskId } = req.params;
        const status = await this.queue.getStatus(taskId);

        if (status.status === 'not_found') {
          return res.status(404).json({ error: 'Task not found' });
        }

        res.json(status);
      } catch (error) {
        res.status(500).json({
          error: 'Failed to get task status',
          message: (error as Error).message,
        });
      }
    });

    // Get all tasks
    this.app.get('/api/tasks', async (req, res) => {
      try {
        const { status } = req.query;
        const jobs = await this.queue.getJobs(status as string);

        res.json({
          tasks: jobs.map(job => ({
            id: job.task.id,
            status: job.status,
            attempts: job.attempts,
            maxAttempts: job.maxAttempts,
            startedAt: job.startedAt,
            completedAt: job.completedAt,
            result: job.result,
            error: job.error,
          })),
        });
      } catch (error) {
        res.status(500).json({
          error: 'Failed to get tasks',
          message: (error as Error).message,
        });
      }
    });

    // Delete task
    this.app.delete('/api/tasks/:taskId', async (req, res) => {
      try {
        const { taskId } = req.params;
        await this.queue.remove(taskId);
        res.json({ message: 'Task removed successfully' });
      } catch (error) {
        res.status(500).json({
          error: 'Failed to remove task',
          message: (error as Error).message,
        });
      }
    });

    // Stats endpoint
    this.app.get('/api/stats', (req, res) => {
      const allJobs = Array.from(this.queue['jobs'].values());
      const stats = {
        total: allJobs.length,
        pending: allJobs.filter(j => j.status === 'pending').length,
        processing: allJobs.filter(j => j.status === 'processing').length,
        completed: allJobs.filter(j => j.status === 'completed').length,
        failed: allJobs.filter(j => j.status === 'failed').length,
        activeWorkers: this.queue['activeWorkers'],
        concurrency: this.queue['concurrency'],
      };
      res.json(stats);
    });
  }

  private setupErrorHandling(): void {
    this.app.use(
      (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
        log.error('Server error:', err);
        res.status(500).json({
          error: 'Internal server error',
          message: err.message,
        });
      }
    );
  }

  async start(port: number = 3000): Promise<void> {
    return new Promise(resolve => {
      this.app.listen(port, () => {
        this.isRunning = true;
        log.info(`🚀 Server running on http://localhost:${port}`);
        log.info(`📊 Stats: http://localhost:${port}/api/stats`);
        resolve();
      });
    });
  }

  async shutdown(): Promise<void> {
    log.info('🛑 Shutting down server...');
    this.isRunning = false;
    await this.queue.close();
    await this.worker.shutdown();
    log.info('✅ Server shutdown complete');
  }
}

(() => {
  const queue = new MemoryQueue(200);
  const server = new AutomationServer(queue);

  server.start(3000);
})();
