import request from '@/utils/request';
import type { AxiosPromise } from 'axios';

export interface BurnPig {
  id: string;
  barId: string;
  earNo?: string;
  marketingTime?: string;
  marketingWeight?: string | number;
  receiveTime?: string;
  arriveWeight?: string | number;
  status: string;
  /** 接收时日龄；尚未接收按当前日期，外购 / 无出生来源时缺省 */
  ageDays?: number;
}

export interface CutBar {
  barInfoId: string;
  inhouseId?: string;
  cutRecordId?: string;
  whiteBarNo: string;
  /** 白条产品名称（左半扇/右半扇）。 */
  productName?: string;
  earNo?: string;
  /** 首次接收日减出生日期，缺少来源时不显示 */
  ageDays?: number;
  inTime?: string;
  inWeight: string | number;
  operateTime?: string;
  remainingWeight: string | number;
  cutStatus?: string;
}

export interface InoutProduct {
  productId: string;
  productCode: string;
  productName: string;
  imageUrl?: string;
  productType?: string;
  defaultLocationId?: string;
  defaultLocationName?: string;
  maxCount?: number;
  recordedCount?: number;
  recordedWeight?: string | number;
  todayRemainingDemandWeight?: string | number | null;
  hasTodayDemand?: boolean;
  hasNonDirectTodayDemand?: boolean;
  isWhiteBar?: boolean;
  canRecord?: boolean;
}

export interface ShipStore {
  storeId: string;
  storeName: string;
  copies: number;
}
export interface RecentDestination {
  value: string;
  label: string;
  count: number;
}
export interface InoutReceipt {
  requestId: string;
  receiptId: string;
  cutRecordId?: string;
}
export interface CompletionCheck {
  confirmationRequired: boolean;
  message: string;
}
export type BurnDestination = 'warehouse' | 'store' | 'outbound';
export type CutDestination = 'fresh' | 'frozen' | 'outbound' | 'store';
export interface CutStoreDemand {
  storeId: string;
  storeName: string;
  productId: string;
  productName: string;
  productUnit: string;
  demandQuantity: string | number;
  minimumWeight: string | number;
  measureWeight?: string | number;
  materialDemandWeight?: string | number | null;
  directSaleEligible?: boolean;
}
export interface CutStoreDemandView {
  hasTodayDemand: boolean;
  todayRemainingDemandWeight: string | number | null;
  hasNonDirectTodayDemand: boolean;
  demands: CutStoreDemand[];
}
export interface BurnSubmission {
  requestId: string;
  barInfoId: string;
  productId: string;
  weight: string;
  /** 称重（秤读数 / 手输），kg 三位小数；与 tareWeight 另存留痕，须满足 grossWeight − tareWeight = 实重（D-0147） */
  grossWeight?: string;
  /** 去皮重量 kg 三位小数，不去皮为 "0.000"（D-0147） */
  tareWeight?: string;
  destination: BurnDestination;
  storeId?: string;
  outDest?: string;
}
export interface CutSubmission {
  requestId: string;
  inhouseId?: string;
  cutRecordId?: string;
  productId: string;
  weight: string;
  /** 称重（秤读数 / 手输），kg 三位小数；与 tareWeight 另存留痕，须满足 grossWeight − tareWeight = 实重（D-0147） */
  grossWeight?: string;
  /** 去皮重量 kg 三位小数，不去皮为 "0.000"（D-0147） */
  tareWeight?: string;
  destination: CutDestination;
  outDest?: string;
  storeId?: string;
  productionProductId?: string;
  allowOverMeasure?: boolean;
}

const base = '/djs/warehouse/inout';
export const getBurnPigs = (): AxiosPromise<BurnPig[]> => request({ url: `${base}/burn/pigs` });
export const getBurnProducts = (barInfoId: string): AxiosPromise<InoutProduct[]> => request({ url: `${base}/burn/products`, params: { barInfoId } });
export const getCutBars = (): AxiosPromise<CutBar[]> => request({ url: `${base}/cut/bars` });
export const getCutProducts = (): AxiosPromise<InoutProduct[]> => request({ url: `${base}/cut/products` });
export const getCutStoreDemands = (materialProductId: string, signal?: AbortSignal): AxiosPromise<CutStoreDemandView | CutStoreDemand[]> =>
  request({ url: `${base}/cut/store-demands`, params: { materialProductId, includePreparation: true }, signal });
export const getShipStores = (productId: string): AxiosPromise<ShipStore[]> => request({ url: `${base}/shipStores`, params: { productId } });
export const getRecentOutDests = (suppressErrorMsg = false): AxiosPromise<RecentDestination[]> => {
  const config = { url: `${base}/recentOutDests`, suppressErrorMsg };
  return request(config);
};
export const submitBurn = (data: BurnSubmission): AxiosPromise<InoutReceipt> => request({ url: `${base}/burn/submit`, method: 'post', data });
export const submitCut = (data: CutSubmission): AxiosPromise<InoutReceipt> => request({ url: `${base}/cut/submit`, method: 'post', data });
export const checkBurnFinish = (barInfoId: string): AxiosPromise<CompletionCheck> =>
  request({ url: `${base}/burn/finish-check`, params: { barInfoId } });
export const checkCutFinish = (cutRecordId: string): AxiosPromise<CompletionCheck> =>
  request({ url: `${base}/cut/finish-check`, params: { cutRecordId } });
export const finishBurn = (barInfoId: string, confirmAbnormalWeight = false) =>
  request({ url: `${base}/burn/finish`, method: 'post', data: { barInfoId, confirmAbnormalWeight } });
export const finishCut = (cutRecordId: string, confirmAbnormalWeight = false) =>
  request({ url: `${base}/cut/finish`, method: 'post', data: { cutRecordId, confirmAbnormalWeight } });
