import ky from 'ky';
import chalk from 'chalk';
import { generateTestTask } from './generate-test-task';
import { TaskResult } from '../src/types';
import { log } from '../src/utils/logger';

const SERVER_URL = 'http://localhost:3000';

async function addTaskViaHTTP(task: any): Promise<void> {
  try {
    log.info(chalk.blue(`📤 Submitting task via HTTP...`));

    const response = await ky.post<TaskResult>(`${SERVER_URL}/api/tasks`, {
      json: task,
    });

    const taskResponse = await response.json();

    log.info(chalk.green(`✅ Task submitted successfully!`));
    log.info(chalk.gray(`   Task ID: ${taskResponse.taskId}`));
    log.info(chalk.gray(`   Status: ${taskResponse.status}`));
    log.info(chalk.gray(`   Data: ${taskResponse.data}`));

    if (taskResponse.data.links) {
      log.info(chalk.gray(`   Check status: GET ${SERVER_URL}${taskResponse.data.links.status}`));
    }
  } catch (error: any) {
    log.error(chalk.red(`❌ Failed to submit task: ${error.message}`));
    if (error.response) {
      log.error(chalk.red(`   Status: ${error.response.status}`));
      log.error(chalk.red(`   Error: ${JSON.stringify(error.response.data)}`));
    }
  }
}

async function main() {
  log.info(chalk.cyan.bold('🚀 Adding Test Task to Queue'));
  log.info(chalk.gray('─'.repeat(50)));

  // Generate a test task
  const task = generateTestTask({
    metadata: {
      submittedAt: new Date().toISOString(),
      submittedBy: 'http-client',
      tags: ['test', 'http', 'generated'],
    },
  });

  log.info(chalk.gray(`   Task ID: ${task.id}`));
  log.info(chalk.gray(`   Target: ${task.target.url}`));
  log.info(chalk.gray(`   User: ${task.credentials.username}`));
  log.info(chalk.gray(`   Headless: ${task.execution.headless}`));
  log.info('');

  await addTaskViaHTTP(task);
}

main().catch(error => {
  log.error(chalk.red('❌ Error:'), error);
  process.exit(1);
});
