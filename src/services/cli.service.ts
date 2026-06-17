#!/usr/bin/env bun

import { Command } from "commander";
import { rimraf } from "rimraf";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { Logger } from "./logger.service";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const packagePath = resolve(__dirname, "../package.json");
const packageJson = JSON.parse(readFileSync(packagePath, "utf-8"));

/**
 * Known CLI commands that should not be aliased
 */
const KNOWN_COMMANDS = new Set(["run", "clean", "info", "help"]);
const KNOWN_FLAGS = new Set(["-h", "--help", "-v", "--version"]);

/**
 * Smart argv parser: if first argument is a task name (from orca.json),
 * automatically prepend 'run' so user can use `orca build` instead of `orca run build`
 */
export function parseAndAliasArgv(argv: string[]) {
  const args = [...argv];
  const firstArg = args[2]; // Skip 'bun' and script path

  // If no arguments or first arg is a known command/flag, return as-is
  if (!firstArg || KNOWN_COMMANDS.has(firstArg) || KNOWN_FLAGS.has(firstArg)) {
    return args;
  }

  // Check if first arg starts with a flag
  if (firstArg.startsWith("-")) {
    return args;
  }
  // Otherwise, assume it's a task name and insert 'run' before it

  args.splice(2, 0, "run");

  return args;
}

/**
 * Main CLI application for orca
 * Task orchestrator with intelligent caching for monorepos
 */
export const program = new Command();

program
  .name("brave")
  .description(
    "Web Automation Framework with Stealth & Anti-Detection for Complex Web Interactions",
  )
  .version(packageJson.version, "-v, --version", "Output the current version")
  .helpOption("-h, --help", "Display help for command")
  .helpCommand("help [command]", "Display help for command");

/**
 * RUN command - Execute tasks in workspaces
 *
 * Usage:
 *   brave run <task> [targets...]
 *   brave run build
 *   brave run test apps/web apps/api
 */
program
  .command("run <task> [targets...]")
  .description("Execute a task across workspaces")
  .option("--parallel", "Run tasks in parallel (default: true)", true)
  .option("--no-cache", "Disable caching for this run")
  .option("--verbose", "Show detailed execution information")
  .addHelpText(
    "after",
    `
Examples:
  $ brave run build
  Run build task in all workspaces

  $ brave run test
  Run test task only in apps/web

  $ brave run lint --no-cache
  Run lint without using cache
`,
  )
  .action(async (task: string, targets: string[], options: any) => {
    try {
      const rootDir = process.cwd();
      const orchestrator = new Orchestrator(rootDir);

      if (options.verbose) {
        Logger.info(`Running task: ${task}`);
        if (targets.length > 0) {
          Logger.info(`Target workspaces: ${targets.join(", ")}`);
        }
        if (!options.cache) {
          Logger.info("Cache disabled for this run");
        }
      }

      await orchestrator.run(task, targets);
    } catch (error) {
      Logger.errorWithContext(
        "Task Execution Failed",
        error instanceof Error ? error.message : String(error),
      );
      process.exit(1);
    }
  });

/**
 * CLEAN command - Clear build cache
 *
 * Usage:
 *   orca clean
 */
program
  .command("clean")
  .description("Clear the build cache")
  .option("--scope <workspace>", "Clear cache for specific workspace only")
  .option("--dry-run", "Show what would be deleted without deleting")
  .addHelpText(
    "after",
    `
Examples:
  $ orca clean
  Clear all cached files

  $ orca clean --scope apps/web
  Clear cache for specific workspace
`,
  )
  .action((options: any) => {
    try {
      if (options.dryRun) {
        Logger.info("🔍 Dry run enabled - no files will be deleted");
      }

      Logger.clearingCache();

      if (options.scope) {
        Logger.info(`Clearing cache for workspace: ${options.scope}`);
      } else {
        Logger.info("Clearing all cached files");
      }

      if (options.dryRun) {
        Logger.info("Dry run complete - no files were deleted");
        return;
      }

      rimraf.sync(".orca"); // Clear the entire cache directory
      Logger.success("Cache cleared successfully");
    } catch (error) {
      Logger.errorWithContext(
        "Cache Cleanup Failed",
        error instanceof Error ? error.message : String(error),
      );
      process.exit(1);
    }
  });

/**
 * INFO command - Display configuration info
 *
 * Usage:
 *   orca info
 */
program
  .command("info")
  .description("Display current configuration and environment information")
  .option("--json", "Output as JSON")
  .addHelpText(
    "after",
    `
Examples:
  $ brave info
  Show current configuration

  $ brave info --json
  Output configuration as JSON
`,
  )
  .action((options: any) => {
    try {
      const rootDir = process.cwd();

      if (options.json) {
        console.log(
          JSON.stringify(
            {
              version: packageJson.version,
              rootDir,
              // Add more info as needed
            },
            null,
            2,
          ),
        );
      } else {
        Logger.info(`brave v${packageJson.version}`);
        Logger.info(`Root directory: ${rootDir}`);
      }
    } catch (error) {
      Logger.errorWithContext(
        "Info Command Failed",
        error instanceof Error ? error.message : String(error),
      );
      process.exit(1);
    }
  });

/**
 * Custom help formatting
 */
program.on("--help", () => {
  console.log("");
  console.log("📚 Documentation:");
  console.log("  https://github.com/fasunle/brave#readme");
  console.log("");
  console.log("💡 Tips:");
  console.log('  • Use "brave.json" to configure tasks');
  console.log(
    "  • Cache is automatically enabled for tasks with outputs defined",
  );
  console.log(
    '  • Task shorthand: "brave build" is equivalent to "brave run build"',
  );
});

/**
 * Handle unknown commands
 */
program.on("command:*", (command: string[]) => {
  Logger.errorWithContext(
    "Unknown Command",
    `"${command[0]}" is not a valid command. Use "brave --help" for available commands.`,
  );
  process.exit(1);
});

/**
 * Parse CLI arguments and run
 */
export async function main() {
  try {
    // Apply smart aliasing: convert 'brave build' to 'brave run build'
    const aliasedArgv = parseAndAliasArgv(process.argv);

    // Show help if no arguments provided
    if (aliasedArgv.length < 3) {
      program.outputHelp();
      process.exit(0);
    }

    await program.parseAsync(aliasedArgv);
  } catch (error) {
    Logger.errorWithContext(
      "CLI Error",
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  }
}

// Only run main if this is the entry point (not being imported in tests)
// Use a more robust check that works with bundled files
if (process.argv[1] && process.argv[1].endsWith("cli.js")) {
  main().catch((error) => {
    Logger.errorWithContext(
      "Unhandled Error",
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  });
}
