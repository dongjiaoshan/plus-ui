<template>
  <div>
    <BizTable
      :data="rows"
      :total="total"
      :loading="loading"
      :columns="columns"
      :search-schema="searchSchema"
      :search-model="filters"
      :page-num="pageNum"
      :page-size="pageSize"
      row-key="marketingId"
      perm-prefix="djs:warehouse:pigTrace"
      :show-add="false"
      :show-batch-del="false"
      :show-row-edit="false"
      :show-row-del="false"
      :action-width="100"
      @search="search"
      @reset="reset"
      @page-change="changePage"
    >
      <template #action="{ row }">
        <el-button v-hasPermi="['djs:warehouse:pigTrace:query']" type="primary" link @click="drawer?.open(row as PigTraceVO)">
          {{ t('pigTrace.view') }}
        </el-button>
      </template>
    </BizTable>
    <PigTraceDrawer ref="drawer" />
  </div>
</template>

<script setup name="PigTrace" lang="ts">
import { useI18n } from 'vue-i18n';
import BizTable from '@/components/BizTable/index.vue';
import type { BizTableColumn, SearchFieldSchema } from '@/components/BizTable/types';
import { listPigTrace, type PigTraceVO } from '@/api/djs-warehouse/pigTrace';
import { lastThirtyBusinessDays } from '@/api/djs-warehouse/warehouseReport';
import { formatQtyByUnit } from '@/utils/weight';
import PigTraceDrawer from './components/PigTraceDrawer.vue';

type Filters = { dateRange: string[] | null; earNo: string; processed: string };

const { t } = useI18n();
const drawer = ref<InstanceType<typeof PigTraceDrawer>>();
const rows = ref<PigTraceVO[]>([]);
const total = ref(0);
const loading = ref(false);
const pageNum = ref(1);
const pageSize = ref(20);
const defaults = (): Filters => ({ dateRange: lastThirtyBusinessDays(), earNo: '', processed: '' });
const filters = ref(defaults());
let latestRequest = 0;

const searchSchema = computed<SearchFieldSchema[]>(() => [
  { field: 'dateRange', label: t('pigTrace.marketingDate'), type: 'daterange' },
  { field: 'earNo', label: t('pigTrace.earNo'), type: 'input', clearable: true },
  {
    field: 'processed',
    label: t('pigTrace.processed'),
    type: 'select',
    allOption: true,
    options: [
      { label: t('pigTrace.yes'), value: 'true' },
      { label: t('pigTrace.no'), value: 'false' }
    ]
  }
]);

const columns = computed<BizTableColumn[]>(() => [
  { prop: 'marketingDate', label: t('pigTrace.marketingDate'), minWidth: 120 },
  { prop: 'earNo', label: t('pigTrace.earNo'), minWidth: 145, showOverflowTooltip: true },
  {
    prop: 'marketingWeight',
    label: t('pigTrace.marketingWeight'),
    minWidth: 130,
    formatter: (row) => formatQtyByUnit((row as PigTraceVO).marketingWeight, 'kg') || '—'
  },
  { prop: 'saleAgeDays', label: t('pigTrace.saleAgeDays'), minWidth: 125, formatter: (row) => String((row as PigTraceVO).saleAgeDays ?? '—') },
  {
    prop: 'dailyGain',
    label: t('pigTrace.dailyGain'),
    minWidth: 140,
    formatter: (row) => {
      const { dailyGain } = row as PigTraceVO;
      return dailyGain == null ? '—' : Number(dailyGain).toFixed(1);
    }
  },
  { prop: 'receiveDate', label: t('pigTrace.receiveDate'), minWidth: 120, formatter: (row) => (row as PigTraceVO).receiveDate ?? '—' },
  {
    prop: 'receiveWeight',
    label: t('pigTrace.receiveWeight'),
    minWidth: 130,
    formatter: (row) => formatQtyByUnit((row as PigTraceVO).receiveWeight, 'kg') || '—'
  },
  {
    prop: 'carcassYield',
    label: t('pigTrace.carcassYield'),
    minWidth: 135,
    formatter: (row) => {
      const { marketingWeight, receiveWeight } = row as PigTraceVO;
      const dispatchWeight = Number(marketingWeight);
      return receiveWeight == null || !dispatchWeight ? '-' : `${((Number(receiveWeight) / dispatchWeight) * 100).toFixed(2)}%`;
    }
  },
  {
    prop: 'processed',
    label: t('pigTrace.processed'),
    minWidth: 135,
    formatter: (row) => t((row as PigTraceVO).processed ? 'pigTrace.yes' : 'pigTrace.no')
  }
]);

async function load() {
  const requestId = ++latestRequest;
  const [dateFrom, dateTo] = filters.value.dateRange ?? lastThirtyBusinessDays();
  loading.value = true;
  try {
    const result = await listPigTrace({
      dateFrom,
      dateTo,
      earNo: filters.value.earNo?.trim() || undefined,
      processed: filters.value.processed ? filters.value.processed === 'true' : undefined,
      pageNum: pageNum.value,
      pageSize: pageSize.value
    });
    if (requestId === latestRequest) {
      rows.value = result.rows;
      total.value = result.total;
    }
  } finally {
    if (requestId === latestRequest) loading.value = false;
  }
}

function search(values?: Record<string, unknown>) {
  filters.value = { ...filters.value, ...values };
  pageNum.value = 1;
  return load();
}

function reset() {
  filters.value = defaults();
  pageNum.value = 1;
  return load();
}

function changePage(number: number, size: number) {
  pageNum.value = number;
  pageSize.value = size;
  return load();
}

onMounted(load);
</script>
