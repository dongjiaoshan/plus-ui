<template>
  <el-drawer v-model="visible" :title="`${t('pigTrace.title')} · ${pig?.earNo ?? ''}`" size="min(1440px, 95vw)" append-to-body destroy-on-close>
    <el-alert v-if="pig?.archiveAmbiguous" :title="t('pigTrace.ambiguous')" type="warning" :closable="false" show-icon class="mb-4" />
    <section class="mb-6">
      <h3 class="mb-2 text-base font-semibold">{{ t('pigTrace.whiteBars') }}</h3>
      <el-table v-loading="whiteBarLoading" :data="whiteBars" row-key="rowKey" border size="small">
        <el-table-column
          v-for="column in whiteBarColumns"
          :key="column.prop"
          :prop="column.prop"
          :label="t(`pigTrace.${column.prop}`)"
          :min-width="column.width"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ column.text(row as WhiteBarVO) }}</template>
        </el-table-column>
      </el-table>
    </section>

    <section class="mb-6">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-base font-semibold">{{ t('pigTrace.stock') }}</h3>
        <div class="flex items-center gap-2">
          <el-input
            v-model="productName"
            :placeholder="t('pigTrace.productName')"
            :aria-label="t('pigTrace.productName')"
            class="!w-44"
            clearable
            @keyup.enter="applyStockFilter"
          />
          <el-button
            v-hasPermi="['djs:warehouse:pigTrace:export']"
            plain
            icon="Download"
            :disabled="stockLoading || !stockTotal"
            @click="download('stock')"
          >
            {{ t('pigTrace.exportStock') }}
          </el-button>
        </div>
      </div>
      <el-table v-loading="stockLoading" :data="stock" row-key="stockId" border size="small">
        <el-table-column
          v-for="column in stockColumns"
          :key="column.prop"
          :prop="column.prop"
          :label="t(`pigTrace.${column.prop}`)"
          :min-width="column.width"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ column.text(row as PigTraceStockVO) }}</template>
        </el-table-column>
      </el-table>
      <el-pagination
        v-if="stockTotal > STOCK_PAGE_SIZE"
        v-model:current-page="stockPage"
        class="mt-2 justify-end"
        layout="total, prev, pager, next"
        :page-size="STOCK_PAGE_SIZE"
        :total="stockTotal"
        @current-change="loadStock"
      />
    </section>

    <section>
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-base font-semibold">{{ t('pigTrace.flows') }}</h3>
        <div class="flex flex-wrap items-center gap-2">
          <el-select
            v-model="flowFilters.locationId"
            :placeholder="t('pigTrace.flowLocation')"
            :aria-label="t('pigTrace.flowLocation')"
            class="!w-36"
            clearable
            @change="applyFlowFilters"
          >
            <el-option v-for="option in flowOptions.locations" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-select
            v-model="flowFilters.outDest"
            :placeholder="t('pigTrace.outDestLabel')"
            :aria-label="t('pigTrace.outDestLabel')"
            class="!w-36"
            clearable
            @change="applyFlowFilters"
          >
            <el-option v-for="option in flowOptions.outDests" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-select
            v-model="flowFilters.storeId"
            :placeholder="t('pigTrace.flowStore')"
            :aria-label="t('pigTrace.flowStore')"
            class="!w-36"
            clearable
            @change="applyFlowFilters"
          >
            <el-option v-for="option in flowOptions.stores" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-select
            v-model="inoutType"
            :aria-label="t('pigTrace.inoutType')"
            :empty-values="[null, undefined]"
            class="!w-28"
            @change="applyFlowFilters"
          >
            <el-option :label="t('biz.table.search.all')" value="" />
            <el-option :label="t('pigTrace.in')" value="IN" />
            <el-option :label="t('pigTrace.out')" value="OT" />
          </el-select>
          <el-button
            v-hasPermi="['djs:warehouse:pigTrace:export']"
            plain
            icon="Download"
            :disabled="flowLoading || !flowTotal"
            @click="download('flows')"
          >
            {{ t('pigTrace.exportFlows') }}
          </el-button>
        </div>
      </div>
      <el-table v-loading="flowLoading" :data="flows" row-key="flowId" border size="small">
        <el-table-column
          v-for="column in flowColumns"
          :key="column.prop"
          :prop="column.prop"
          :label="t(`pigTrace.${column.label ?? column.prop}`)"
          :min-width="column.width"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ column.text(row as PigTraceFlowVO) }}</template>
        </el-table-column>
      </el-table>
      <el-pagination
        v-if="flowTotal > FLOW_PAGE_SIZE"
        v-model:current-page="flowPage"
        class="mt-2 justify-end"
        layout="total, prev, pager, next"
        :page-size="FLOW_PAGE_SIZE"
        :total="flowTotal"
        @current-change="loadFlows"
      />
    </section>
  </el-drawer>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import {
  getPigTraceFlowOptions,
  getWhiteBars,
  listPigTraceFlows,
  listPigTraceStock,
  pigTraceExportUrl,
  type FlowDirection,
  type PigTraceFlowFilters,
  type PigTraceFlowOptions,
  type PigTraceFlowVO,
  type PigTraceStockVO,
  type PigTraceVO,
  type WhiteBarVO
} from '@/api/djs-warehouse/pigTrace';
import { formatQtyByUnit } from '@/utils/weight';

interface DetailColumn<T> {
  prop: keyof T;
  width: number;
  label?: string;
  text: (row: T) => string;
}

const { t } = useI18n();
const { proxy } = getCurrentInstance() as ComponentInternalInstance;
const visible = ref(false);
const pig = ref<PigTraceVO>();
const whiteBars = ref<WhiteBarVO[]>([]);
const stock = ref<PigTraceStockVO[]>([]);
const flows = ref<PigTraceFlowVO[]>([]);
const whiteBarLoading = ref(false);
const stockLoading = ref(false);
const flowLoading = ref(false);
const stockPage = ref(1);
const flowPage = ref(1);
const stockTotal = ref(0);
const flowTotal = ref(0);
const inoutType = ref<FlowDirection | ''>('');
const productName = ref('');
const appliedProductName = ref('');
const flowFilters = ref<PigTraceFlowFilters>({});
const emptyFlowOptions = (): PigTraceFlowOptions => ({ locations: [], outDests: [], stores: [] });
const flowOptions = ref(emptyFlowOptions());
const STOCK_PAGE_SIZE = 10;
const FLOW_PAGE_SIZE = 20;
let whiteBarRequest = 0;
let stockRequest = 0;
let flowRequest = 0;
let flowOptionsRequest = 0;

const text = (value?: string) => value || '—';
function quantity(value: string | number | null, unit?: string) {
  const formatted = formatQtyByUnit(value, unit);
  return formatted ? [formatted, unit].filter(Boolean).join(' ') : '—';
}

const whiteBarColumns: DetailColumn<WhiteBarVO>[] = [
  { prop: 'halfName', width: 145, text: (row) => text(row.halfName) },
  { prop: 'halfWeight', width: 125, text: (row) => quantity(row.halfWeight, 'kg') },
  { prop: 'processedDate', width: 105, text: (row) => text(row.processedDate) },
  {
    prop: 'destination',
    width: 135,
    text: (row) => (row.destination ? [t(`pigTrace.destinations.${row.destination}`), row.outDestLabel].filter(Boolean).join(' · ') : '—')
  },
  { prop: 'storeName', width: 125, text: (row) => text(row.storeName) },
  { prop: 'cutTotalWeight', width: 115, text: (row) => quantity(row.cutTotalWeight, 'kg') },
  { prop: 'cutProductWeight', width: 125, text: (row) => quantity(row.cutProductWeight, 'kg') },
  { prop: 'cutLossWeight', width: 125, text: (row) => quantity(row.cutLossWeight, 'kg') },
  { prop: 'cutRate', width: 85, text: (row) => (row.cutRate == null ? '—' : `${(Number(row.cutRate) * 100).toFixed(2)}%`) },
  { prop: 'cutCompleted', width: 140, text: (row) => t(row.cutCompleted ? 'pigTrace.yes' : 'pigTrace.no') },
  { prop: 'cutCompletedTime', width: 165, text: (row) => text(row.cutCompletedTime) }
];

const stockColumns: DetailColumn<PigTraceStockVO>[] = [
  { prop: 'productName', width: 160, text: (row) => text(row.productName) },
  { prop: 'stockQuantity', width: 130, text: (row) => quantity(row.stockQuantity, row.unit) },
  { prop: 'earNo', width: 140, text: (row) => text(row.earNo) },
  { prop: 'locationName', width: 140, text: (row) => text(row.locationName) }
];

const flowColumns: DetailColumn<PigTraceFlowVO>[] = [
  { prop: 'flowTime', width: 165, text: (row) => text(row.flowTime) },
  { prop: 'productName', width: 130, text: (row) => text(row.productName) },
  { prop: 'inoutType', width: 90, text: (row) => t(row.inoutType === 'IN' ? 'pigTrace.in' : 'pigTrace.out') },
  { prop: 'quantity', width: 115, text: (row) => quantity(row.quantity, row.unit) },
  { prop: 'locationName', label: 'flowLocation', width: 115, text: (row) => text(row.locationName) },
  { prop: 'outDestLabel', width: 105, text: (row) => text(row.outDestLabel) },
  { prop: 'storeName', label: 'flowStore', width: 125, text: (row) => text(row.storeName) }
];

async function loadWhiteBars(marketingId: string) {
  const requestId = ++whiteBarRequest;
  whiteBarLoading.value = true;
  try {
    const result = await getWhiteBars(marketingId);
    if (requestId === whiteBarRequest) whiteBars.value = result.data;
  } finally {
    if (requestId === whiteBarRequest) whiteBarLoading.value = false;
  }
}

async function loadFlowOptions(marketingId: string) {
  const requestId = ++flowOptionsRequest;
  const result = await getPigTraceFlowOptions(marketingId);
  if (requestId === flowOptionsRequest) flowOptions.value = result.data;
}

function stockQuery() {
  return { productName: appliedProductName.value || undefined };
}

function flowQuery(): PigTraceFlowFilters {
  const { locationId, outDest, storeId } = flowFilters.value;
  return {
    inoutType: inoutType.value || undefined,
    locationId: locationId || undefined,
    outDest: outDest || undefined,
    storeId: storeId || undefined
  };
}

async function loadStock() {
  if (!pig.value) return;
  const requestId = ++stockRequest;
  stockLoading.value = true;
  try {
    const result = await listPigTraceStock(pig.value.marketingId, {
      ...stockQuery(),
      pageNum: stockPage.value,
      pageSize: STOCK_PAGE_SIZE
    });
    if (requestId === stockRequest) {
      stock.value = result.rows;
      stockTotal.value = result.total;
    }
  } finally {
    if (requestId === stockRequest) stockLoading.value = false;
  }
}

async function loadFlows() {
  if (!pig.value) return;
  const requestId = ++flowRequest;
  flowLoading.value = true;
  try {
    const result = await listPigTraceFlows(pig.value.marketingId, {
      ...flowQuery(),
      pageNum: flowPage.value,
      pageSize: FLOW_PAGE_SIZE
    });
    if (requestId === flowRequest) {
      flows.value = result.rows;
      flowTotal.value = result.total;
    }
  } finally {
    if (requestId === flowRequest) flowLoading.value = false;
  }
}

function applyStockFilter() {
  const value = productName.value.trim();
  if (!visible.value || value === appliedProductName.value) return;
  appliedProductName.value = value;
  stockPage.value = 1;
  stock.value = [];
  stockTotal.value = 0;
  return loadStock();
}

watch([productName, visible], ([, isOpen], _, onCleanup) => {
  if (!isOpen) return;
  const timer = setTimeout(applyStockFilter, 300);
  onCleanup(() => clearTimeout(timer));
});

function applyFlowFilters() {
  flowPage.value = 1;
  flows.value = [];
  flowTotal.value = 0;
  return loadFlows();
}

function download(section: 'stock' | 'flows') {
  if (!pig.value) return;
  const params = section === 'stock' ? stockQuery() : flowQuery();
  const label = t(section === 'stock' ? 'pigTrace.stock' : 'pigTrace.flows');
  proxy?.download(pigTraceExportUrl(pig.value.marketingId, section), params, `${label}_${pig.value.earNo}.xlsx`);
}

function open(row: PigTraceVO) {
  pig.value = row;
  whiteBars.value = [];
  stock.value = [];
  flows.value = [];
  stockTotal.value = 0;
  flowTotal.value = 0;
  stockPage.value = 1;
  flowPage.value = 1;
  productName.value = '';
  appliedProductName.value = '';
  flowFilters.value = {};
  flowOptions.value = emptyFlowOptions();
  inoutType.value = '';
  visible.value = true;
  return Promise.all([loadWhiteBars(row.marketingId), loadStock(), loadFlows(), loadFlowOptions(row.marketingId)]);
}

defineExpose({ open });
</script>
