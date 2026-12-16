import request from '@/utils/request';
import type { ReportPage, ReportQuery } from './warehouseReport';

type Quantity = string | number | null;

export type FlowDirection = 'IN' | 'OT';

export interface PigTraceQuery extends ReportQuery {
  earNo?: string;
  processed?: boolean;
}

export interface PigTraceFlowFilters {
  inoutType?: FlowDirection;
  locationId?: string;
  outDest?: string;
  storeId?: string;
}

export interface PigTraceFlowOptions {
  locations: PigTraceOption[];
  outDests: PigTraceOption[];
  stores: PigTraceOption[];
}

interface PigTraceOption {
  value: string;
  label: string;
}

export interface PigTraceVO {
  marketingId: string;
  marketingDate: string;
  earNo: string;
  marketingWeight: Quantity;
  saleAgeDays: number | null;
  dailyGain: Quantity;
  receiveDate?: string;
  receiveWeight: Quantity;
  processed: boolean;
  archiveAmbiguous: boolean;
}

export interface WhiteBarVO {
  rowKey: string;
  halfName?: string;
  halfWeight: Quantity;
  processedDate?: string;
  destination?: 'ship' | 'cut' | 'warehouse';
  outDestLabel?: string;
  storeName?: string;
  cutTotalWeight: Quantity;
  cutProductWeight: Quantity;
  cutLossWeight: Quantity;
  cutRate: Quantity;
  cutCompleted: boolean;
  cutCompletedTime?: string;
}

export interface PigTraceStockVO {
  stockId: string;
  productName?: string;
  stockQuantity: Quantity;
  unit?: string;
  earNo?: string;
  locationName?: string;
}

export interface PigTraceFlowVO {
  flowId: string;
  flowTime?: string;
  productName?: string;
  inoutType: FlowDirection;
  quantity: Quantity;
  unit?: string;
  locationName?: string;
  outDestLabel?: string;
  storeName?: string;
}

const PIG_TRACE = '/djs/warehouse/pigTrace';

export const listPigTrace = (params: PigTraceQuery) => request.get<unknown, ReportPage<PigTraceVO>>(`${PIG_TRACE}/list`, { params });

export const getWhiteBars = (marketingId: string) => request.get<unknown, { data: WhiteBarVO[] }>(`${PIG_TRACE}/${marketingId}/white-bars`);

export const listPigTraceStock = (marketingId: string, params: PageQuery & { productName?: string }) =>
  request.get<unknown, ReportPage<PigTraceStockVO>>(`${PIG_TRACE}/${marketingId}/stock`, { params });

export const listPigTraceFlows = (marketingId: string, params: PageQuery & PigTraceFlowFilters) =>
  request.get<unknown, ReportPage<PigTraceFlowVO>>(`${PIG_TRACE}/${marketingId}/flows`, { params });

export const getPigTraceFlowOptions = (marketingId: string) =>
  request.get<unknown, { data: PigTraceFlowOptions }>(`${PIG_TRACE}/${marketingId}/flowOptions`);

export const pigTraceExportUrl = (marketingId: string, section: 'stock' | 'flows') => `${PIG_TRACE}/${marketingId}/${section}/export`;
