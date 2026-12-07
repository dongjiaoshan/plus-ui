<template>
  <div class="p-2">
    <SearchForm v-model:model="searchModel" :schema="searchSchema" :visible="showSearch" @search="handleSearch" @reset="handleReset" />
    <StatSummary direction="out" :summary="summary" />
    <el-alert class="mb-3" :title="t('inoutStat.summary.outScope')" type="info" :closable="false" />
    <BizTable
      ref="tableRef"
      :data="list"
      :total="total"
      :loading="loading"
      :columns="columns"
      :dict-types="['djs_stock_out_dest', 'djs_belong_type']"
      :page-num="pageNum"
      :page-size="pageSize"
      perm-prefix="djs:warehouse:inoutStat"
      show-export
      :show-add="false"
      :show-batch-del="false"
      :show-row-edit="false"
      :show-row-del="false"
      @search="handleSearch"
      @reset="handleReset"
      @export="handleExport"
      @page-change="(pn: number, ps: number) => handlePageChange(pn, ps)"
    >
      <template #toolbar-extra>
        <el-button circle icon="Search" :title="t('inoutStat.action.toggleSearch')" @click="showSearch = !showSearch" />
      </template>
      <!-- row186 第 1 点：列表最后新增操作列，功能为「查看详情」 -->
      <template #action="{ row }">
        <el-button v-hasPermi="['djs:warehouse:inoutStat:list']" link type="primary" size="small" @click="handleDetail(row as InoutStatOutVO)">
          {{ t('inoutStat.action.detail') }}
        </el-button>
      </template>
    </BizTable>

    <OutDetailDialog ref="detailRef" />
  </div>
</template>

<script setup lang="ts">
/**
 * 出库统计 Tab（V6-R167 第 4 点）：区间内按 产品 × 出库去向 的出库量。
 *
 * 后端 compute-on-read 实时 GROUP BY 出入库流水，字典 label 与「未指定」兜底都在后端完成，
 * 前端只负责搜索条件与展示 —— 这样导出的 Excel 与页面逐列一致（甲方第 5 点）。
 */
import BizTable from '@/components/BizTable/index.vue';
import SearchForm from '@/components/BizTable/SearchForm.vue';
import StatSummary from './StatSummary.vue';
import type { BizRow, BizTableColumn, BizTableExpose, SearchFieldSchema } from '@/components/BizTable/types';
import {
  getOutStatSummary,
  type InoutStatSummaryVO,
  listOutStat,
  type InoutStatDetailFilter,
  type InoutStatOutVO,
  type InoutStatQuery
} from '@/api/djs-warehouse/inoutStat';
import { listStore } from '@/api/djs-common/store';
import type { StoreVO } from '@/api/djs-common/store/types';
import OutDetailDialog from './OutDetailDialog.vue';
import { defaultDateRange } from '../options';
import { formatQtyByUnit } from '@/utils/weight';
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'OutStatPanel' });

const { t } = useI18n();
const { proxy } = getCurrentInstance() as ComponentInternalInstance;

/** 分页响应实际结构（request 拦截器已剥掉 axios 外壳） */
interface StatListPayload {
  rows?: InoutStatOutVO[];
  total?: number;
}

const tableRef = ref<BizTableExpose>();
const detailRef = ref<{
  open: (row: InoutStatOutVO, listQuery: Omit<InoutStatDetailFilter, 'productCode'>, outDest: string) => void;
}>();

const list = ref<InoutStatOutVO[]>([]);
const total = ref(0);
const summary = ref<InoutStatSummaryVO>({});
let requestSerial = 0;
const loading = ref(false);
const showSearch = ref(true);
const pageNum = ref(1);
const pageSize = ref(10);

/** 默认近一个月（上月同日 → 今天）；重置也回到这个区间，而不是清空 */
const searchModel = reactive<{
  dateRange: string[];
  productName?: string;
  belongType: Array<string | number>;
  stockOutDest: string[];
  /** 出库门店（单选；门店 ID 雪花 > 2^53 全链路 string；空 = 不限） */
  outStoreId?: string;
}>({
  dateRange: defaultDateRange(),
  productName: undefined,
  belongType: [],
  stockOutDest: [],
  outStoreId: ''
});

const storeOptions = ref<StoreVO[]>([]);
const storeSelectOptions = computed(() => storeOptions.value.map((s) => ({ label: s.storeName, value: String(s.id) })));

const searchSchema = computed<SearchFieldSchema[]>(() => [
  { field: 'dateRange', label: t('inoutStat.field.date'), type: 'daterange' },
  { field: 'productName', label: t('inoutStat.field.productName'), type: 'input' },
  { field: 'stockOutDest', label: t('inoutStat.field.outDest'), type: 'select', multiple: true, dictType: 'djs_stock_out_dest' },
  { field: 'outStoreId', label: t('inoutStat.field.outStore'), type: 'select', options: storeSelectOptions.value, clearable: true },
  { field: 'belongType', label: t('inoutStat.field.productType'), type: 'select', multiple: true, dictType: 'djs_belong_type' }
]);

const columns = computed<BizTableColumn[]>(() => [
  // row187：产品编码是第一列（也是后端聚合的身份键）
  { prop: 'productCode', label: t('inoutStat.column.productCode'), minWidth: 110, align: 'center' },
  { prop: 'productName', label: t('inoutStat.column.productName'), minWidth: 160, align: 'center', showOverflowTooltip: true },
  { prop: 'belongTypeName', label: t('inoutStat.column.productType'), minWidth: 100, align: 'center' },
  { prop: 'productSpec', label: t('inoutStat.column.productSpec'), minWidth: 110, align: 'center', showOverflowTooltip: true },
  { prop: 'outDestName', label: t('inoutStat.column.outDest'), minWidth: 120, align: 'center', showOverflowTooltip: true },
  { prop: 'storeName', label: t('inoutStat.column.storeName'), minWidth: 140, align: 'center', showOverflowTooltip: true },
  {
    prop: 'outboundQty',
    label: t('inoutStat.column.outboundQty'),
    minWidth: 110,
    align: 'center',
    // 按行单位分流：kg/公斤 恒 3 位小数补零，非 kg 去尾零
    formatter: (row: BizRow) => formatQtyByUnit(row.outboundQty, row.productUnit)
  },
  { prop: 'productUnit', label: t('inoutStat.column.productUnit'), minWidth: 80, align: 'center' }
]);

/** searchModel → 后端 query（daterange 拆 dateFrom/dateTo；空串 / 空数组归一 undefined） */
function buildQuery(): Omit<InoutStatQuery, 'pageNum' | 'pageSize'> {
  const [from, to] = Array.isArray(searchModel.dateRange) ? searchModel.dateRange : [undefined, undefined];
  return {
    dateFrom: from || undefined,
    dateTo: to || undefined,
    productName: searchModel.productName || undefined,
    belongTypes: Array.isArray(searchModel.belongType) && searchModel.belongType.length ? searchModel.belongType.map((v) => String(v)) : undefined,
    stockOutDests: Array.isArray(searchModel.stockOutDest) && searchModel.stockOutDest.length ? searchModel.stockOutDest : undefined,
    outStoreId: searchModel.outStoreId || undefined
  };
}

async function loadList() {
  const serial = ++requestSerial;
  const query = buildQuery();
  loading.value = true;
  try {
    const [res, totals] = await Promise.all([listOutStat({ ...query, pageNum: pageNum.value, pageSize: pageSize.value }), getOutStatSummary(query)]);
    if (serial !== requestSerial) return;
    const page = res as unknown as StatListPayload;
    list.value = page.rows ?? [];
    total.value = page.total ?? 0;
    summary.value = totals.data ?? {};
  } finally {
    if (serial === requestSerial) loading.value = false;
  }
}

function handleSearch(payload?: Record<string, unknown>) {
  Object.assign(searchModel, payload ?? {});
  pageNum.value = 1;
  loadList();
}

/** 重置回「近一个月」默认区间（甲方要的默认值，清空日期等于统计全历史，不是他要的） */
function handleReset() {
  searchModel.dateRange = defaultDateRange();
  searchModel.productName = undefined;
  searchModel.belongType = [];
  searchModel.stockOutDest = [];
  searchModel.outStoreId = '';
  pageNum.value = 1;
  loadList();
}

async function loadStoreOptions() {
  const res = (await listStore({ pageNum: 1, pageSize: 500 })) as unknown as { rows?: StoreVO[] };
  storeOptions.value = res.rows ?? [];
}

function handlePageChange(pn: number, ps: number) {
  pageNum.value = pn;
  pageSize.value = ps;
  loadList();
}

/**
 * row186：打开该汇总行的出库明细。
 *
 * 出库去向传**原始值** stockOutDest 而不是列上的 outDestName：
 * 「未指定」是后端兜出来的展示串，拿它回查匹配不到任何一行。
 */
function handleDetail(row: InoutStatOutVO) {
  detailRef.value?.open(row, buildQuery(), row.stockOutDest ?? '');
}

/** 导出当前搜索条件下的全量（后端与列表走同一份聚合 SQL，甲方第 5 点） */
function handleExport() {
  const query = buildQuery();
  const suffix = query.dateFrom && query.dateTo ? `${query.dateFrom}_${query.dateTo}` : String(new Date().getTime());
  proxy?.download('/djs/warehouse/inoutStat/out/export', query, `出库统计_${suffix}.xlsx`);
}

onMounted(() => {
  loadList();
  loadStoreOptions();
});
</script>
