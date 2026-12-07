import request from '@/utils/request';
import { AxiosPromise } from 'axios';

/**
 * 生产指标导出 API（D-0234）。
 *
 * 后端：org.dromara.djs.common.export.IndicatorExportController  /djs/stat/export
 * 文件下载不在此封装，走 proxy.download（POST 表单）。
 */

export type StatExportGranularity = 'DAY' | 'MONTH' | 'YEAR';

export interface StatExportStoreVO {
  id: string;
  name: string;
}

/** 可选板块：编码 → 中文名，按文件中的顺序。 */
export const getStatExportDomains = (): AxiosPromise<Record<string, string>> => {
  return request({ url: '/djs/stat/export/domains', method: 'get' });
};

/** 当前账号可见的门店。 */
export const getStatExportStores = (): AxiosPromise<StatExportStoreVO[]> => {
  return request({ url: '/djs/stat/export/stores', method: 'get' });
};
