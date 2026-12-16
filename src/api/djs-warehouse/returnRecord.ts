import request from '@/utils/request';
import type { ReportPage, ReportQuery } from './warehouseReport';

type Quantity = string | number | null;

export type ReturnType = 'store' | 'unit';
export type ReturnProductCategory = 'white_bar' | 'vegetable' | 'pork';

export interface ReturnRecordQuery extends ReportQuery {
  returnType?: ReturnType;
  storeId?: string;
  returnOrgCode?: string;
  productCategory?: ReturnProductCategory;
}

export interface ReturnRecordVO {
  id: string;
  returnDate: string;
  returnType: ReturnType;
  storeName?: string;
  returnOrgName?: string;
  productCategory?: string;
  productName?: string;
  productSpec?: string;
  returnQuantity: Quantity;
  returnQuantityUnit?: string;
  inboundQuantity: Quantity;
  inboundUnit?: string;
  locationName?: string;
  discardQuantity: Quantity;
  discardUnit?: string;
}

export const returnRecordExportUrl = 'djs/warehouse/returnRecord/export';

export const listReturnRecords = (params: ReturnRecordQuery) =>
  request.get<unknown, ReportPage<ReturnRecordVO>>('/djs/warehouse/returnRecord/list', { params });
