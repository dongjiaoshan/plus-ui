import request from '@/utils/request';
import type { AxiosPromise } from 'axios';
import type { RecentDestination } from './inout';

/**
 * 出入库管理 · 果蔬入库 / 果蔬出库工作台（V6 row282 / row283）。
 * 后端：org.dromara.djs.warehouse.inout.controller.VegInoutWorkbenchController  /djs/warehouse/inout/veg
 * 雪花 ID 一律按 string 传递。
 */

/** 作物卡（与小程序毛菜处理作物列表同源）。 */
export interface VegCrop {
  cropId: string;
  cropName: string;
  thumbUrl?: string;
  /** 预计产量 kg */
  expectedYield?: string | number;
  /** 已采产量（采摘称重累计）kg */
  harvestWeight?: string | number;
  pendingPlotCount?: number;
}

/** 地块下作物配置的产品及其毛菜间剩余。 */
export interface VegPlotProduct {
  productId: string;
  productName: string;
  remainWeight?: string | number;
  /** false = 已移出作物产品配置，只展示不可选 */
  selectable?: boolean;
}

interface VegPlotCard {
  plotId: string;
  plotCode?: string;
  expectYield?: string | number;
  harvestWeight?: string | number;
  remainWeight?: string | number;
  products?: VegPlotProduct[];
  weighStatus: 'pending' | 'done';
  processStatus: 'pending' | 'done';
  handleId?: string;
}

export type VegPlot =
  | (VegPlotCard & { kind: 'ordinary'; plantingRecordId: string })
  | (VegPlotCard & { kind: 'activity'; plantDetailId: string; harvestCompleted?: boolean });

export interface PickActivityCrop {
  cropId: string;
  cropName: string;
  thumbUrl?: string;
  saleWeight: string | number;
}

export interface PickActivitySale {
  cropId: string;
  weight: string;
  grossWeight?: string;
  tareWeight?: string;
}

export interface VegTeamOption {
  teamId: string;
  teamName: string;
}

export interface VegInOptions {
  /** 去向库位名（毛菜保鲜库） */
  destinationName?: string;
  teams: VegTeamOption[];
}

export interface VegInSubmission {
  plantingRecordId: string;
  productId?: string;
  weight: string;
  /** 称重（秤读数 / 手输），kg 三位小数；与 tareWeight 另存留痕，须满足 grossWeight − tareWeight = 实重（D-0147） */
  grossWeight?: string;
  /** 去皮重量 kg 三位小数，不去皮为 "0.000"（D-0147） */
  tareWeight?: string;
  teamIds: string[];
  perfPercent: number;
}

export interface VegInActivitySubmission extends Omit<VegInSubmission, 'plantingRecordId' | 'perfPercent'> {
  plantDetailId: string;
  perfPercent?: number;
}

export type VegInFinish = { plantingRecordId: string } | { plantDetailId: string };

/** 果蔬出库产品卡：跨库位合计。 */
export interface VegOutProduct {
  productId: string;
  productName: string;
  productUnit?: string;
  plotCount: number;
  totalStock: string | number;
}

/** 果蔬出库地块卡：同产品 + 库位 + 地块的一组库存篮；plotId 为空 = 无地块库存。 */
export interface VegOutStock {
  productId: string;
  plotId?: string;
  plotCode?: string;
  plotName?: string;
  earNo?: string;
  thirdPhase?: number;
  locationId: string;
  locationName?: string;
  stockWeight: string | number;
  stockIds: string[];
}

/** warehouse 仓库出库 / feed 猪养殖饲料 / poultry_feed 家禽饲料（后两者写有机饲喂记录）。 */
export type VegOutDestination = 'warehouse' | 'feed' | 'poultry_feed';

export interface VegOutSubmission {
  productId: string;
  stockIds: string[];
  weight: string;
  /** 称重（秤读数 / 手输），kg 三位小数；与 tareWeight 另存留痕，须满足 grossWeight − tareWeight = 实重（D-0147） */
  grossWeight?: string;
  /** 去皮重量 kg 三位小数，不去皮为 "0.000"（D-0147） */
  tareWeight?: string;
  destination: VegOutDestination;
  outDest?: string;
}

/** 将所选库存组的实时剩余库存计为毛菜处理损耗；重量由后端锁读。 */
export interface VegOutFinish {
  productId: string;
  stockIds: string[];
}

const base = '/djs/warehouse/inout/veg';
export const getPickActivityCrops = (): AxiosPromise<PickActivityCrop[]> => request({ url: `${base}/pick-activity/crops` });
export const submitPickActivitySale = (data: PickActivitySale): AxiosPromise<string> =>
  request({ url: `${base}/pick-activity/sale`, method: 'post', data });
export const submitVegInActivity = (data: VegInActivitySubmission): AxiosPromise<string> =>
  request({ url: `${base}/in/activity-submit`, method: 'post', data });
export const getVegCrops = (): AxiosPromise<VegCrop[]> => request({ url: `${base}/in/crops` });
export const getVegPlots = (cropId: string): AxiosPromise<VegPlot[]> => request({ url: `${base}/in/plots`, params: { cropId } });
export const getVegInOptions = (): AxiosPromise<VegInOptions> => request({ url: `${base}/in/options` });
export const submitVegIn = (data: VegInSubmission): AxiosPromise<string> => request({ url: `${base}/in/submit`, method: 'post', data });
export const finishVegIn = (data: VegInFinish): AxiosPromise<string> => request({ url: `${base}/in/finish`, method: 'post', data });
export const getVegOutProducts = (): AxiosPromise<VegOutProduct[]> => request({ url: `${base}/out/products` });
export const getVegOutStocks = (productId: string): AxiosPromise<VegOutStock[]> => request({ url: `${base}/out/stocks`, params: { productId } });
export const getVegRecentOutDests = (): AxiosPromise<RecentDestination[]> => request({ url: `${base}/out/recentOutDests` });
export const submitVegOut = (data: VegOutSubmission): AxiosPromise<void> => request({ url: `${base}/out/submit`, method: 'post', data });
export const finishVegOut = (data: VegOutFinish): AxiosPromise<string[]> => request({ url: `${base}/out/finish`, method: 'post', data });
