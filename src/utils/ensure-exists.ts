import fs from 'fs';
import path from 'path';
/**
 * Ensure the file exists!
 * @param dir
 */
export function ensureExists(dir: string): void {
  const dirPath = path.join(process.cwd(), '.brave', dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Create if it doesn't already exist.
 * @param dir
 * @returns
 */
export function getOrCreateFilePath(dir: string): string {
  const dirPath = path.join(process.cwd(), '.brave', dir);
  // create if it does not exist already
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
  return dirPath;
}
