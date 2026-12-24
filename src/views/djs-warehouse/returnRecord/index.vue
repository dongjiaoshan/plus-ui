<template>
  <div>
    <div class="px-2 pt-2">
      <SearchForm v-model:model="filters" :schema="searchSchema" :visible="true" @search="search" @reset="reset" />
    </div>
    <BizTable
      :data="rows"
      :total="total"
      :loading="loading"
      :columns="columns"
      :page-num="pageNum"
      :page-size="pageSize"
      perm-prefix="djs:warehouse:returnRecord"
      :show-add="false"
      :show-batch-del="false"
      :show-row-edit="false"
      :show-row-del="false"
      show-export
      @export="exportRecords"
      @search="load"
      @page-change="changePage"
    />
  </div>
</template>

<script setup name="WarehouseReturnRecord" lang="ts">
import { useI18n } from 'vue-i18n';
import BizTable from '@/components/BizTable/index.vue';
import SearchForm from '@/components/BizTable/SearchForm.vue';
import type { BizTableColumn, SearchFieldSchema } from '@/components/BizTable/types';
import { listStore } from '@/api/djs-common/store';
import type { StoreVO } from '@/api/djs-common/store/types';
import {
  listReturnRecords,
  returnRecordExportUrl,
  type ReturnProductCategory,
  type ReturnRecordQuery,
  type ReturnRecordVO,
  type ReturnType
} from '@/api/djs-warehouse/returnRecord';
import { lastThirtyBusinessDays } from '@/api/djs-warehouse/warehouseReport';
import { useDict } from '@/utils/dict';
import { formatQtyByUnit } from '@/utils/weight';

type Filters = {
  dateRange: string[] | null;
  returnType: ReturnType | '';
  storeId: string;
  returnOrgCode: string;
  productCategory: ReturnProductCategory | '';
};

const { t } = useI18n();
const { proxy } = getCurrentInstance() as ComponentInternalInstance;
const dictionaries = useDict('djs_return_unit');
const typeOptions: ReturnType[] = ['store', 'unit'];
const categoryOptions: ReturnProductCategory[] = ['white_bar', 'vegetable', 'pork'];
const defaults = (): Filters => ({ dateRange: lastThirtyBusinessDays(), returnType: '', storeId: '', returnOrgCode: '', productCategory: '' });
const filters = ref(defaults());
const appliedFilters = ref(defaults());
const stores = ref<StoreVO[]>([]);
const rows = ref<ReturnRecordVO[]>([]);
const total = ref(0);
const loading = ref(false);
const pageNum = ref(1);
const pageSize = ref(20);
let latestRequest = 0;

watch(
  () => filters.value.returnType,
  (type) => {
    if (type === 'unit') filters.value.storeId = '';
    if (type === 'store') filters.value.returnOrgCode = '';
  }
);
watch(
  () => filters.value.storeId,
  (id) => {
    if (id) filters.value.returnOrgCode = '';
  }
);
watch(
  () => filters.value.returnOrgCode,
  (code) => {
    if (code) filters.value.storeId = '';
  }
);

const searchSchema = computed<SearchFieldSchema[]>(() => [
  { field: 'dateRange', label: t('returnRecord.returnDate'), type: 'daterange' },
  {
    field: 'returnType',
    label: t('returnRecord.returnType'),
    type: 'select',
    allOption: true,
    options: typeOptions.map((value) => ({ value, label: t(`returnRecord.types.${value}`) }))
  },
  {
    field: 'storeId',
    label: t('returnRecord.storeName'),
    type: 'select',
    allOption: true,
    disabled: filters.value.returnType === 'unit',
    options: stores.value.map((store) => ({ value: String(store.id), label: store.storeName }))
  },
  {
    field: 'returnOrgCode',
    label: t('returnRecord.returnOrgName'),
    type: 'select',
    allOption: true,
    disabled: filters.value.returnType === 'store',
    options: dictionaries.djs_return_unit.map((item) => ({ value: item.value, label: item.label }))
  },
  {
    field: 'productCategory',
    label: t('returnRecord.productCategory'),
    type: 'select',
    allOption: true,
    options: categoryOptions.map((value) => ({ value, label: t(`returnRecord.categories.${value}`) }))
  }
]);

type Column = { prop: keyof ReturnRecordVO; width: number; text?: (row: ReturnRecordVO) => string };
const columnSpecs: Column[] = [
  { prop: 'returnDate', width: 115 },
  { prop: 'returnType', width: 115, text: (row) => t(`returnRecord.types.${row.returnType}`) },
  { prop: 'storeName', width: 130 },
  { prop: 'returnOrgName', width: 130 },
  {
    prop: 'productCategory',
    width: 110,
    text: (row) => {
      if (!row.productCategory) return '—';
      const category = categoryOptions.find((option) => option === row.productCategory);
      return t(`returnRecord.categories.${category ?? 'other'}`);
    }
  },
  { prop: 'productName', width: 135 },
  { prop: 'productSpec', width: 120 },
  { prop: 'returnQuantity', width: 100, text: (row) => formatQtyByUnit(row.returnQuantity, row.returnQuantityUnit) },
  { prop: 'returnQuantityUnit', width: 110 },
  { prop: 'inboundQuantity', width: 135, text: (row) => formatQtyByUnit(row.inboundQuantity, row.inboundUnit) },
  { prop: 'inboundUnit', width: 155 },
  { prop: 'locationName', width: 120 },
  { prop: 'discardQuantity', width: 115, text: (row) => formatQtyByUnit(row.discardQuantity, row.discardUnit) },
  { prop: 'discardUnit', width: 135 }
];

const columns = computed<BizTableColumn[]>(() =>
  columnSpecs.map((column) => ({
    prop: column.prop,
    label: t(`returnRecord.${column.prop}`),
    minWidth: column.width,
    showOverflowTooltip: true,
    formatter: (record) => {
      const row = record as ReturnRecordVO;
      return (column.text ? column.text(row) : String(row[column.prop] ?? '')) || '—';
    }
  }))
);

function buildQuery(): Omit<ReturnRecordQuery, 'pageNum' | 'pageSize'> {
  const { dateRange, returnType, storeId, returnOrgCode, productCategory } = appliedFilters.value;
  const [dateFrom, dateTo] = dateRange ?? lastThirtyBusinessDays();
  return {
    dateFrom,
    dateTo,
    returnType: returnType || undefined,
    storeId: returnType === 'unit' ? undefined : storeId || undefined,
    returnOrgCode: returnType === 'store' ? undefined : returnOrgCode || undefined,
    productCategory: productCategory || undefined
  };
}

function exportRecords() {
  return proxy?.download(returnRecordExportUrl, buildQuery(), `${t('returnRecord.title')}_${Date.now()}.xlsx`);
}

async function load() {
  const requestId = ++latestRequest;
  loading.value = true;
  try {
    const result = await listReturnRecords({ ...buildQuery(), pageNum: pageNum.value, pageSize: pageSize.value });
    if (requestId === latestRequest) {
      rows.value = result.rows;
      total.value = result.total;
    }
  } finally {
    if (requestId === latestRequest) loading.value = false;
  }
}

function search() {
  appliedFilters.value = { ...filters.value };
  pageNum.value = 1;
  return load();
}

function reset() {
  filters.value = defaults();
  return search();
}

function changePage(number: number, size: number) {
  pageNum.value = number;
  pageSize.value = size;
  return load();
}

async function loadStores() {
  const result = (await listStore({ pageNum: 1, pageSize: 500 })) as unknown as { rows: StoreVO[] };
  stores.value = result.rows;
}

onMounted(() => Promise.all([load(), loadStores()]));
</script>
