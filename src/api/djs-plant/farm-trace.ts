import request, { download } from '@/utils/request';
import type { AxiosPromise } from 'axios';
import type { FarmTraceDetail, FarmTraceFilters, FarmTraceQuery, FarmTraceRow } from './farm-trace/types';

const farmTracePath = '/djs/plant/farmTrace';

export function listFarmTrace(query: FarmTraceQuery): AxiosPromise<FarmTraceRow[]> {
  return request({ url: `${farmTracePath}/list`, method: 'get', params: query });
}

export function getFarmTraceDetail(cycleId: string): AxiosPromise<FarmTraceDetail> {
  return request({ url: `${farmTracePath}/${cycleId}`, method: 'get' });
}

export function exportFarmTrace(filters: FarmTraceFilters, fileName: string) {
  return download(`${farmTracePath}/export`, filters, fileName);
}

export function exportFarmTraceFull(filters: FarmTraceFilters, fileName: string) {
  return download(`${farmTracePath}/exportFull`, filters, fileName);
}

export function exportFarmTraceDetail(cycleId: string, fileName: string) {
  return download(`${farmTracePath}/${cycleId}/export`, {}, fileName);
}
