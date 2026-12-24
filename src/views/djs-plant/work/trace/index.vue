<template>
  <div class="p-2">
    <BizTable
      :data="list"
      :total="total"
      :loading="loading"
      :columns="columns"
      :search-schema="searchSchema"
      :search-model="searchModel"
      :page-num="pageNum"
      :page-size="pageSize"
      row-key="cycleId"
      :show-add="false"
      :show-batch-del="false"
      :show-row-edit="false"
      :show-row-del="false"
      perm-prefix="djs:plant:farmTrace"
      @search="handleSearch"
      @reset="handleReset"
      @page-change="handlePageChange"
    >
      <template #toolbar-extra>
        <el-button v-hasPermi="['djs:plant:farmTrace:export']" type="warning" plain icon="Download" @click="handleListExport">
          {{ t('plantFarmTrace.listExport') }}
        </el-button>
        <el-button v-hasPermi="['djs:plant:farmTrace:export']" type="warning" plain icon="Download" @click="handleFullExport">
          {{ t('plantFarmTrace.fullExport') }}
        </el-button>
      </template>
      <template #action="{ row }">
        <el-button v-hasPermi="['djs:plant:farmTrace:list']" link type="primary" @click="openDetail(row.cycleId)">
          {{ t('plantWork.action.detail') }}
        </el-button>
      </template>
      <template #empty>
        <el-empty :description="t('plantFarmTrace.empty')" :image-size="80" />
      </template>
    </BizTable>

    <el-drawer v-model="detailVisible" :title="t('plantFarmTrace.detailTitle')" size="min(760px, 100%)" destroy-on-close>
      <el-skeleton v-if="detailLoading" :rows="6" animated />
      <template v-else-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item :label="t('plantWork.column.plotZone')">{{ detail.zoneName }}</el-descriptions-item>
          <el-descriptions-item :label="t('plantWork.column.plotCode')">{{ detail.plotCode }}</el-descriptions-item>
          <el-descriptions-item :label="t('plantWork.column.plotName')">{{ detail.plotName }}</el-descriptions-item>
          <el-descriptions-item :label="t('plantWork.column.cropName')">{{ detail.cropName }}</el-descriptions-item>
        </el-descriptions>
        <div class="my-3">
          <el-button v-hasPermi="['djs:plant:farmTrace:export']" type="warning" plain icon="Download" @click="handleExportDetail(detail.cycleId)">
            {{ t('biz.table.action.export') }}
          </el-button>
        </div>
        <el-table :data="detail.records" row-key="id" border stripe>
          <el-table-column prop="farmDate" :label="t('plantWork.column.farmDate')" width="115" align="center" />
          <el-table-column prop="farmType" :label="t('plantWork.column.farmType')" min-width="130" align="center">
            <template #default="{ row }">{{ farmTypeLabel(row.farmType) }}</template>
          </el-table-column>
          <el-table-column prop="remark" :label="t('plantWork.column.remark')" min-width="150" align="center" show-overflow-tooltip />
          <el-table-column :label="t('plantWork.column.teamName')" min-width="135" align="center" show-overflow-tooltip>
            <template #default="{ row }">{{ row.teamNames.join('、') }}</template>
          </el-table-column>
          <template #empty>
            <el-empty :description="t('plantWork.empty')" :image-size="60" />
          </template>
        </el-table>
      </template>
      <el-empty v-else :description="t('plantWork.detail.notFound')" />
    </el-drawer>
  </div>
</template>

<script setup name="PlantFarmTraceIndex" lang="ts">
import BizTable from '@/components/BizTable/index.vue';
import type { BizTableColumn, SearchFieldSchema } from '@/components/BizTable/types';
import { exportFarmTrace, exportFarmTraceDetail, exportFarmTraceFull, getFarmTraceDetail, listFarmTrace } from '@/api/djs-plant/farm-trace';
import type { FarmTraceDetail, FarmTraceFilters, FarmTraceRow } from '@/api/djs-plant/farm-trace/types';
import { listAllZone } from '@/api/djs-plant/zone';
import { farmWorkTypeLabel } from '@/api/trace/labels';
import { useDict } from '@/utils/dict';
import { useI18n } from 'vue-i18n';

interface FarmTraceSearch {
  cropName?: string;
  zoneId?: string;
  plotCode?: string;
  plotName?: string;
  startDate?: [string, string];
  endDate?: [string, string];
}

const { t } = useI18n();
const dict = useDict('djs_farm_work_type');
const list = ref<FarmTraceRow[]>([]);
const total = ref(0);
const loading = ref(false);
const pageNum = ref(1);
const pageSize = ref(10);
let listRequestId = 0;

const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref<FarmTraceDetail>();
const cycleId = ref<string>();

const zoneOptions = ref<Array<{ label: string; value: string }>>([]);
const initialSearch = (): FarmTraceSearch => ({
  cropName: undefined,
  zoneId: undefined,
  plotCode: undefined,
  plotName: undefined,
  startDate: undefined,
  endDate: undefined
});
const searchModel = reactive(initialSearch());

const searchSchema = computed<SearchFieldSchema[]>(() => [
  { field: 'cropName', label: t('plantWork.field.crop'), type: 'input' },
  { field: 'zoneId', label: t('plantWork.field.plotZone'), type: 'select', options: zoneOptions.value },
  { field: 'plotCode', label: t('plantWork.field.plotCode'), type: 'input' },
  { field: 'plotName', label: t('plantWork.field.plot'), type: 'input' },
  { field: 'startDate', label: t('biz.table.search.startDate'), type: 'daterange' },
  { field: 'endDate', label: t('biz.table.search.endDate'), type: 'daterange' }
]);

const columns = computed<BizTableColumn[]>(() => [
  { prop: 'zoneName', label: t('plantWork.column.plotZone'), minWidth: 130, showOverflowTooltip: true },
  { prop: 'plotCode', label: t('plantWork.column.plotCode'), minWidth: 130, showOverflowTooltip: true },
  { prop: 'plotName', label: t('plantWork.column.plotName'), minWidth: 130, showOverflowTooltip: true },
  { prop: 'cropName', label: t('plantWork.column.cropName'), minWidth: 130, showOverflowTooltip: true },
  { prop: 'startDate', label: t('biz.table.search.startDate'), minWidth: 120 },
  { prop: 'endDate', label: t('biz.table.search.endDate'), minWidth: 120 }
]);

function buildFilters(search: FarmTraceSearch): FarmTraceFilters {
  return {
    cropName: search.cropName?.trim() || undefined,
    zoneId: search.zoneId || undefined,
    plotCode: search.plotCode?.trim() || undefined,
    plotName: search.plotName?.trim() || undefined,
    startDateBegin: search.startDate?.[0],
    startDateEnd: search.startDate?.[1],
    endDateBegin: search.endDate?.[0],
    endDateEnd: search.endDate?.[1]
  };
}

async function fetchList() {
  const requestId = ++listRequestId;
  loading.value = true;
  try {
    const res = await listFarmTrace({ ...buildFilters(searchModel), pageNum: pageNum.value, pageSize: pageSize.value });
    if (requestId === listRequestId) {
      list.value = res.rows;
      total.value = res.total;
    }
  } finally {
    if (requestId === listRequestId) loading.value = false;
  }
}

async function loadZoneOptions() {
  const res = await listAllZone();
  zoneOptions.value = (res.rows ?? res.data ?? []).map((zone) => ({ label: zone.zoneName, value: String(zone.id) }));
}

function handleSearch(search: FarmTraceSearch) {
  Object.assign(searchModel, search);
  pageNum.value = 1;
  return fetchList();
}

function handleReset() {
  return handleSearch(initialSearch());
}

function handlePageChange(page: number, size: number) {
  pageNum.value = page;
  pageSize.value = size;
  return fetchList();
}

function handleListExport() {
  return exportFarmTrace(buildFilters(searchModel), `农事追溯列表_${Date.now()}.xlsx`);
}

function handleFullExport() {
  return exportFarmTraceFull(buildFilters(searchModel), `农事全追溯_${Date.now()}.xlsx`);
}

function handleExportDetail(id: string) {
  return exportFarmTraceDetail(id, `${t('plantFarmTrace.detailTitle')}_${id}.xlsx`);
}

function openDetail(id: string) {
  cycleId.value = id;
  detailVisible.value = true;
}

function farmTypeLabel(type: string) {
  return dict.djs_farm_work_type.find((option) => option.value === type)?.label ?? farmWorkTypeLabel(type);
}

watch([detailVisible, cycleId], async ([visible, id], _previous, onCleanup) => {
  detail.value = undefined;
  if (!visible || !id) return;

  let current = true;
  onCleanup(() => {
    current = false;
  });
  detailLoading.value = true;
  try {
    const res = await getFarmTraceDetail(id);
    if (current) detail.value = res.data;
  } finally {
    if (current) detailLoading.value = false;
  }
});

onMounted(async () => {
  await Promise.all([loadZoneOptions(), fetchList()]);
});
</script>
