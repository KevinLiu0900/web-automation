import ky from 'ky';
import chalk from 'chalk';
import { generateTestTask, generateMultipleTestTasks, testScenarios } from './generate-test-task';
import { log } from '../src/utils/logger';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3000';

interface TaskSubmissionResponse {
  status: string;
  taskId: string;
  message: string;
}

async function submitTask(task: any): Promise<TaskSubmissionResponse> {
  try {
    const response = await ky.post(`${SERVER_URL}/api/tasks`, { json: task });
    return response.json();
  } catch (error: any) {
    log.error(chalk.red(`❌ Failed to submit task: ${error.message}`));
    if (error.response) {
      log.error(chalk.red(`   Status: ${error.response.status}`));
      log.error(chalk.red(`   Data: ${JSON.stringify(error.response.data)}`));
    }
    throw error;
  }
}

async function submitMultipleTasks(count: number): Promise<void> {
  log.info(chalk.blue(`📤 Submitting ${count} test tasks...`));

  const tasks = generateMultipleTestTasks(count);
  const results: Array<{ taskId: string; status: string; error?: string }> = [];

  for (const task of tasks) {
    try {
      const response = await submitTask(task);
      results.push({
        taskId: response.taskId,
        status: response.status,
      });
      log.info(chalk.green(`✅ Task ${response.taskId} submitted successfully`));
    } catch (error: any) {
      results.push({
        taskId: task.id || 'unknown',
        status: 'failed',
        error: error.message,
      });
      log.error(chalk.red(`❌ Failed to submit task ${task.id}: ${error.message}`));
    }

    // Small delay between submissions
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  log.info(chalk.bold('\n📊 Submission Summary:'));
  log.info(chalk.gray('─'.repeat(50)));
  const succeeded = results.filter(r => r.status === 'accepted').length;
  const failed = results.filter(r => r.status === 'failed').length;
  log.info(`  Total:   ${chalk.cyan(results.length)}`);
  log.info(`  Success: ${chalk.green(succeeded)}`);
  log.info(`  Failed:  ${failed > 0 ? chalk.red(failed) : chalk.gray(failed)}`);

  if (succeeded > 0) {
    log.info(chalk.green(`\n✅ ${succeeded} task(s) submitted successfully!`));
    log.info(chalk.gray('   Check status: npm run status <task-id>'));
  }
}

async function submitScenario(scenarioName: keyof typeof testScenarios): Promise<void> {
  log.info(chalk.blue(`📤 Submitting scenario: ${chalk.cyan(scenarioName)}`));

  const scenarioFn = testScenarios[scenarioName];
  if (!scenarioFn) {
    log.error(chalk.red(`❌ Scenario "${scenarioName}" not found`));
    log.info(chalk.gray('Available scenarios:'));
    Object.keys(testScenarios).forEach(name => {
      log.info(chalk.gray(`  - ${name}`));
    });
    return;
  }

  const task = scenarioFn();
  const response = await submitTask(task);
  log.info(chalk.green(`✅ Task ${response.taskId} submitted successfully`));
  log.info(chalk.gray(`   Scenario: ${scenarioName}`));
  log.info(chalk.gray(`   Target: ${task.target.url}`));
  log.info(chalk.gray(`   User: ${task.credentials.username}`));
}

// Parse command line arguments
const args = process.argv.slice(2);
const command = args[0];

async function main() {
  log.info(chalk.cyan.bold('🚀 Bravebird Test Task Generator'));
  log.info(chalk.gray('─'.repeat(50)));

  if (!command || command === 'help') {
    log.info(chalk.bold('\nUsage:'));
    log.info(chalk.gray('  npm run test:add -- [command] [options]'));
    log.info(chalk.gray('  bun run scripts/add-test-tasks.ts [command] [options]'));
    log.info(chalk.bold('\nCommands:'));
    log.info(chalk.cyan('  help                ') + chalk.gray('Show this help message'));
    log.info(chalk.cyan('  multiple <count>    ') + chalk.gray('Submit multiple random tasks'));
    log.info(chalk.cyan('  scenario <name>     ') + chalk.gray('Submit a specific scenario'));
    log.info(chalk.cyan('  list                ') + chalk.gray('List available scenarios'));
    return;
  }

  if (command === 'list') {
    log.info(chalk.bold('\n📋 Available Scenarios:'));
    Object.keys(testScenarios).forEach(name => {
      const scenario = testScenarios[name as keyof typeof testScenarios]();
      log.info(chalk.cyan(`  ${name}`));
      log.info(chalk.gray(`    Target: ${scenario.target.url}`));
      log.info(chalk.gray(`    Type: ${scenario.type}`));
      log.info(chalk.gray(`    User: ${scenario.credentials.username}`));
      log.info('');
    });
    return;
  }

  if (command === 'multiple') {
    const count = parseInt(args[1]) || 5;
    if (count > 50) {
      log.warn(chalk.yellow(`⚠️  ${count} tasks is a lot. Consider using a smaller number.`));
    }
    await submitMultipleTasks(count);
    return;
  }

  if (command === 'scenario') {
    const scenarioName = args[1] as keyof typeof testScenarios;
    if (!scenarioName) {
      log.error(chalk.red('❌ Please specify a scenario name'));
      log.info(chalk.gray('Available scenarios:'));
      Object.keys(testScenarios).forEach(name => {
        log.info(chalk.gray(`  - ${name}`));
      });
      return;
    }
    await submitScenario(scenarioName);
    return;
  }

  log.error(chalk.red(`❌ Unknown command: ${command}`));
  log.info(chalk.gray('Run with "help" to see available commands'));
}

// Run the main function
main().catch(error => {
  log.error(chalk.red('❌ Error:'), error);
  process.exit(1);
});
