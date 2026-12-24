import { shiftYmd } from '@/utils/date';

export interface ReportPage<T> {
  rows: T[];
  total: number;
}

export interface ReportQuery extends PageQuery {
  dateFrom?: string;
  dateTo?: string;
}

export function lastThirtyBusinessDays(): [string, string] {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  return [shiftYmd(-29, new Date(`${today}T12:00:00`)), today];
}
