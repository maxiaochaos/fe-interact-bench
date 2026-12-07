export interface PriorityTask {
  id: string;
  title: string;
  owner: string;
}

export const INITIAL_TASKS: PriorityTask[] = [
  { id: 't1', title: 'Audit Auth Tokens', owner: 'Alice' },
  { id: 't2', title: 'Database Migration', owner: 'Bob' },
  { id: 't3', title: 'Setup CI Pipeline', owner: 'Carol' },
  { id: 't4', title: 'Fix Mobile Header', owner: 'Dave' },
  { id: 't5', title: 'Write Release Notes', owner: 'Eve' },
];
