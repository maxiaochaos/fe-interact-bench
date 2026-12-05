export type Department =
  | 'Engineering'
  | 'Design'
  | 'Marketing'
  | 'Sales'
  | 'Support';

export type RecordStatus = 'Active' | 'Paused' | 'Archived';

export interface TableRecord {
  id: number;
  name: string;
  department: Department;
  status: RecordStatus;
  score: number;
}

export const DEPARTMENTS: Department[] = [
  'Engineering',
  'Design',
  'Marketing',
  'Sales',
  'Support',
];

export const STATUSES: RecordStatus[] = ['Active', 'Paused', 'Archived'];

export const RECORDS: TableRecord[] = Array.from({ length: 10_000 }, (_, i) => {
  const id = i + 1;
  const department = DEPARTMENTS[i % DEPARTMENTS.length];
  const status = STATUSES[i % STATUSES.length];
  const score = ((id * 73) % 1000) + 1;
  return {
    id,
    name: `Record #${String(id).padStart(5, '0')}`,
    department,
    status,
    score,
  };
});
