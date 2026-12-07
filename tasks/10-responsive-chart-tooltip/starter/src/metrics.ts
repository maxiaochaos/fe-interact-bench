export interface MetricPoint {
  id: string;
  label: string;
  requests: number;
  errorRate: string;
}

export const SERIES_7D: MetricPoint[] = [
  { id: 'd1', label: 'Mon', requests: 2840, errorRate: '0.4%' },
  { id: 'd2', label: 'Tue', requests: 3420, errorRate: '0.3%' },
  { id: 'd3', label: 'Wed', requests: 3910, errorRate: '0.5%' },
  { id: 'd4', label: 'Thu', requests: 3150, errorRate: '0.2%' },
  { id: 'd5', label: 'Fri', requests: 4120, errorRate: '0.6%' },
  { id: 'd6', label: 'Sat', requests: 2250, errorRate: '0.1%' },
  { id: 'd7', label: 'Sun', requests: 4820, errorRate: '0.7%' },
];

export const SERIES_30D: MetricPoint[] = [
  { id: 'w1', label: 'W1', requests: 18200, errorRate: '0.4%' },
  { id: 'w2', label: 'W2', requests: 21450, errorRate: '0.3%' },
  { id: 'w3', label: 'W3', requests: 19800, errorRate: '0.5%' },
  { id: 'w4', label: 'W4', requests: 24900, errorRate: '0.2%' },
  { id: 'w5', label: 'W5', requests: 26300, errorRate: '0.4%' },
  { id: 'w6', label: 'W6', requests: 28750, errorRate: '0.3%' },
];
