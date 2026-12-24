<template>
  <div class="p-2">
    <BizTable
      ref="tableRef"
      :data="list"
      :total="total"
      :loading="loading"
      :columns="columns"
      :search-schema="searchSchema"
      :search-model="searchModel"
      :page-num="pageNum"
      :page-size="pageSize"
      perm-prefix="djs:plant:pick:activity"
      :show-add="false"
      :show-batch-del="false"
      :show-row-edit="false"
      :show-row-del="false"
      show-export
      @search="handleSearch"
      @reset="handleReset"
      @export="handleExport"
      @page-change="handlePageChange"
    >
      <template #cell-todayPickWeight="{ row }">{{ fmtKg(row.todayPickWeight) }}</template>
      <template #cell-saleWeight="{ row }">{{ fmtKg(row.saleWeight) }}</template>
      <template #cell-vegFreshWeight="{ row }">{{ fmtKg(row.vegFreshWeight) }}</template>
      <template #cell-expectedYield="{ row }">{{ fmtKg(row.expectedYield) }}</template>
      <template #cell-cumulativePickWeight="{ row }">{{ fmtKg(row.cumulativePickWeight) }}</template>
      <template #action="{ row }">
        <el-button link type="primary" @click="openDetail(row as PickActivityVO)">{{ t('pickActivity.detail.open') }}</el-button>
      </template>
    </BizTable>

    <el-drawer v-model="detailOpen" direction="rtl" :title="t('pickActivity.detail.title')" size="min(900px, 100vw)" @close="clearDetail">
      <div v-if="selected" class="mb-3 flex items-center justify-between gap-3">
        <span>{{ selected.cropName }} · {{ selected.activityDate }}</span>
        <el-button @click="exportDetails">{{ t('pickActivity.detail.export') }}</el-button>
      </div>
      <p class="mb-3 text-sm text-gray-500">{{ t('pickActivity.detail.scope') }}</p>
      <el-table v-loading="detailLoading" :data="details" row-key="id">
        <el-table-column prop="recordTime" :label="t('pickActivity.detail.recordTime')" min-width="165">
          <template #default="{ row }">{{ row.recordTime || '—' }}</template>
        </el-table-column>
        <el-table-column :label="t('pickActivity.detail.pickWeight')" min-width="110" align="right">
          <template #default="{ row }">{{ fmtKg(row.pickWeight) }}</template>
        </el-table-column>
        <el-table-column :label="t('pickActivity.detail.pickDest')" min-width="100">
          <template #default="{ row }">{{ t(row.pickDest === 'sale' ? 'pickActivity.detail.sale' : 'pickActivity.detail.fresh') }}</template>
        </el-table-column>
        <el-table-column :label="t('pickActivity.detail.plotCodes')" min-width="155" show-overflow-tooltip>
          <template #default="{ row }">{{ row.plotCodes || '—' }}</template>
        </el-table-column>
        <el-table-column :label="t('pickActivity.detail.teamNames')" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">{{ row.teamNames || '—' }}</template>
        </el-table-column>
        <el-table-column :label="t('pickActivity.detail.perfPercent')" min-width="105" align="right">
          <template #default="{ row }">{{ row.perfPercent == null ? '—' : `${row.perfPercent}%` }}</template>
        </el-table-column>
      </el-table>
      <el-pagination
        v-if="detailTotal > detailPageSize"
        class="mt-3 justify-end"
        v-model:current-page="detailPage"
        :page-size="detailPageSize"
        :total="detailTotal"
        layout="total, prev, pager, next"
        @current-change="loadDetails"
      />
    </el-drawer>
  </div>
</template>

<script setup name="PickActivityIndex" lang="ts">
import BizTable from '@/components/BizTable/index.vue';
import type { BizTableColumn, BizTableExpose, SearchFieldSchema } from '@/components/BizTable/types';
import { listPickActivity, listPickActivityDetails } from '@/api/djs-plant/pick';
import type { PickActivityDetailVO, PickActivityQuery, PickActivityVO } from '@/api/djs-plant/pick/types';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const { proxy } = getCurrentInstance() as ComponentInternalInstance;

const tableRef = ref<BizTableExpose>();

const list = ref<PickActivityVO[]>([]);
const total = ref(0);
const loading = ref(false);
const pageNum = ref(1);
const pageSize = ref(10);

const searchModel = reactive<{ activityDateRange?: [string, string]; cropName?: string }>({
  activityDateRange: undefined,
  cropName: undefined
});

const searchSchema = computed<SearchFieldSchema[]>(() => [
  { field: 'activityDateRange', label: t('pickActivity.field.activityDate'), type: 'daterange' },
  { field: 'cropName', label: t('pickActivity.field.cropName'), type: 'input', placeholder: t('pickActivity.placeholder.cropName') }
]);

const columns = computed<BizTableColumn[]>(() => [
  { prop: 'activityDate', label: t('pickActivity.column.activityDate'), minWidth: 140, align: 'center' },
  { prop: 'cropName', label: t('pickActivity.column.cropName'), minWidth: 130, showOverflowTooltip: true, align: 'center' },
  { prop: 'plotCount', label: t('pickActivity.column.plotCount'), minWidth: 120, align: 'center' },
  { prop: 'todayPickWeight', label: t('pickActivity.column.todayPickWeight'), minWidth: 150, align: 'right' },
  { prop: 'saleWeight', label: t('pickActivity.column.saleWeight'), minWidth: 130, align: 'right' },
  { prop: 'vegFreshWeight', label: t('pickActivity.column.vegFreshWeight'), minWidth: 150, align: 'right' },
  { prop: 'expectedYield', label: t('pickActivity.column.expectedYield'), minWidth: 150, align: 'right' },
  { prop: 'cumulativePickWeight', label: t('pickActivity.column.cumulativePickWeight'), minWidth: 150, align: 'right' }
]);

/** kg 格式化（null/undefined → '-'，否则保留 3 位 + 单位）。 */
function fmtKg(v: number | string | null | undefined): string {
  return v != null ? `${Number(v).toFixed(3)} kg` : '-';
}

/** daterange 字段绑成 [start, end] 数组，拆成 beginDate / endDate 传后端。 */
function rangeOf(v: unknown): { begin?: string; end?: string } {
  return Array.isArray(v) && v.length === 2 ? { begin: v[0] || undefined, end: v[1] || undefined } : {};
}

function buildQuery(): PickActivityQuery {
  const { begin, end } = rangeOf(searchModel.activityDateRange);
  return {
    cropName: searchModel.cropName || undefined,
    beginDate: begin,
    endDate: end,
    pageNum: pageNum.value,
    pageSize: pageSize.value
  };
}

async function loadList() {
  loading.value = true;
  try {
    const res = await listPickActivity(buildQuery());
    const r = res as unknown as { rows?: PickActivityVO[]; total?: number };
    list.value = r.rows ?? [];
    total.value = r.total ?? 0;
  } finally {
    loading.value = false;
  }
}

function handleSearch(payload?: Record<string, unknown>) {
  Object.assign(searchModel, payload ?? {});
  pageNum.value = 1;
  loadList();
}

function handleReset() {
  searchModel.activityDateRange = undefined;
  searchModel.cropName = undefined;
  pageNum.value = 1;
  loadList();
}

function handlePageChange(pn: number, ps: number) {
  pageNum.value = pn;
  pageSize.value = ps;
  loadList();
}

function handleExport() {
  const { begin, end } = rangeOf(searchModel.activityDateRange);
  proxy?.download(
    'djs/plant/pick/activity/export',
    { cropName: searchModel.cropName || undefined, beginDate: begin, endDate: end },
    `${t('pickActivity.pageTitle')}_${new Date().getTime()}.xlsx`
  );
}

const detailOpen = ref(false);
const selected = ref<PickActivityVO>();
const details = ref<PickActivityDetailVO[]>([]);
const detailLoading = ref(false);
const detailTotal = ref(0);
const detailPage = ref(1);
const detailPageSize = 10;
let detailRequest = 0;

function clearDetail() {
  detailRequest++;
  details.value = [];
  detailTotal.value = 0;
  selected.value = undefined;
  detailLoading.value = false;
}

function openDetail(row: PickActivityVO) {
  clearDetail();
  selected.value = row;
  detailPage.value = 1;
  detailOpen.value = true;
  return loadDetails();
}

async function loadDetails() {
  if (!selected.value) return;
  const { cropId, activityDate } = selected.value;
  const requestId = ++detailRequest;
  details.value = [];
  detailLoading.value = true;
  try {
    const result = await listPickActivityDetails({ cropId, activityDate, pageNum: detailPage.value, pageSize: detailPageSize });
    if (requestId === detailRequest) {
      details.value = result.rows;
      detailTotal.value = result.total;
    }
  } finally {
    if (requestId === detailRequest) detailLoading.value = false;
  }
}

function exportDetails() {
  if (!selected.value) return;
  const { cropId, activityDate } = selected.value;
  proxy?.download('djs/plant/pick/activity/detail/export', { cropId, activityDate }, `${t('pickActivity.detail.title')}_${activityDate}.xlsx`);
}

onMounted(() => {
  loadList();
});
</script>
