import { randomUUID } from 'crypto';

export function generateTaskId(): string {
  return `task_${Date.now()}_${randomUUID().slice(2, 7)}`;
}
