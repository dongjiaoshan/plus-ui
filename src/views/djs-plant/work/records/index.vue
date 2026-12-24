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
      :dict-types="['djs_farm_work_type', 'djs_plot_status']"
      :page-num="pageNum"
      :page-size="pageSize"
      row-key="id"
      show-export
      :show-add="false"
      :show-batch-del="false"
      :show-row-edit="false"
      :show-row-del="false"
      :action-width="120"
      perm-prefix="djs:plant:farm"
      @search="handleSearch"
      @reset="handleReset"
      @export="handleExport"
      @page-change="handlePageChange"
    >
      <template #action="{ row }">
        <el-button v-hasPermi="['djs:plant:farm:list']" link type="primary" @click="handleViewDetail(row)">
          {{ t('plantWork.action.detail') }}
        </el-button>
      </template>
      <template #empty>
        <el-empty :description="t('plantWork.empty')" :image-size="80" />
      </template>
    </BizTable>

    <RecordDetailDrawer v-model:visible="detailVisible" :id="currentId" />
  </div>
</template>

<script setup name="PlantFarmRecordsIndex" lang="ts">
import BizTable from '@/components/BizTable/index.vue';
import type { BizRow, BizTableColumn, BizTableExpose, SearchFieldSchema } from '@/components/BizTable/types';
import RecordDetailDrawer from './components/RecordDetailDrawer.vue';
import { DEFAULT_FARM_RECORD_TYPES, listFarmRecords } from '@/api/djs-plant/farm-records';
import { listAllTeam } from '@/api/djs-plant/team';
import { listAllZone } from '@/api/djs-plant/zone';
import type { FarmRecordQuery, FarmRecordVO } from '@/api/djs-plant/farm-records/types';
import { useI18n } from 'vue-i18n';
import { useDict } from '@/utils/dict';

const { t } = useI18n();
const { proxy } = getCurrentInstance() as ComponentInternalInstance;

const EXCLUDED_FILTER_TYPES = ['disaster', 'harvest_activity', 'harvest'];

const tableRef = ref<BizTableExpose>();
const list = ref<FarmRecordVO[]>([]);
const total = ref(0);
const loading = ref(false);
const pageNum = ref(1);
const pageSize = ref(10);

const detailVisible = ref(false);
const currentId = ref<string>('');

const teamOptions = ref<Array<{ label: string; value: string }>>([]);
const zoneOptions = ref<Array<{ label: string; value: string }>>([]);

const dict = useDict('djs_farm_work_type');
const farmTypeOptions = computed(() => dict.djs_farm_work_type.filter((option) => !EXCLUDED_FILTER_TYPES.includes(String(option.value))));

interface FarmRecordSearch {
  farmType?: string;
  farmDate?: [string, string];
  cropName?: string;
  zoneId?: string;
  plotCode?: string;
  plotName?: string;
  farmBy?: string;
}

const initialSearch = (): FarmRecordSearch => ({
  farmType: undefined,
  farmDate: undefined,
  cropName: undefined,
  zoneId: undefined,
  plotCode: undefined,
  plotName: undefined,
  farmBy: undefined
});
const searchModel = reactive(initialSearch());

const searchSchema = computed<SearchFieldSchema[]>(() => [
  { field: 'farmType', label: t('plantWork.field.farmType'), type: 'select', options: farmTypeOptions.value },
  { field: 'farmDate', label: t('plantWork.field.dateRange'), type: 'daterange' },
  { field: 'cropName', label: t('plantWork.field.crop'), type: 'input' },
  { field: 'zoneId', label: t('plantWork.field.plotZone'), type: 'select', options: zoneOptions.value },
  { field: 'plotCode', label: t('plantWork.field.plotCode'), type: 'input' },
  { field: 'plotName', label: t('plantWork.field.plot'), type: 'input' },
  { field: 'farmBy', label: t('plantWork.field.team'), type: 'select', options: teamOptions.value }
]);

const columns = computed<BizTableColumn[]>(() => [
  { prop: 'recordNo', label: t('plantWork.column.recordNo'), minWidth: 145, showOverflowTooltip: true },
  { prop: 'farmDate', label: t('plantWork.column.farmDate'), width: 110, align: 'center' },
  { prop: 'farmType', label: t('plantWork.column.farmType'), minWidth: 100, align: 'center', dictType: 'djs_farm_work_type' },
  // 地块所属片区（plotZoneName 由后端 enrichRefs 每行 enrich 返回），列在地块编号之前
  { prop: 'plotZoneName', label: t('plantWork.column.plotZone'), minWidth: 90, showOverflowTooltip: true },
  // 地块编号列对齐原型「地块编号」（如 A-D-001）；plotCode 由后端 FarmRecordsVo service enrich 返回
  { prop: 'plotCode', label: t('plantWork.column.plotCode'), minWidth: 120, showOverflowTooltip: true },
  { prop: 'plotName', label: t('plantWork.column.plotName'), minWidth: 110, showOverflowTooltip: true },
  { prop: 'cropName', label: t('plantWork.column.cropName'), minWidth: 90, showOverflowTooltip: true },
  { prop: 'remark', label: t('plantWork.column.remark'), minWidth: 140, showOverflowTooltip: true },
  {
    prop: 'teamName',
    label: t('plantWork.column.teamName'),
    minWidth: 100,
    showOverflowTooltip: true,
    formatter: (row: BizRow) => {
      const r = row as unknown as { teamNames?: string[]; teamName?: string };
      return r.teamNames && r.teamNames.length ? r.teamNames.join('、') : (r.teamName ?? '-');
    }
  },
  { prop: 'createByName', label: t('plantWork.column.createByName'), minWidth: 90, showOverflowTooltip: true },
  { prop: 'createTime', label: t('plantWork.column.createTime'), width: 160, align: 'center', formatter: 'datetime' }
]);

// 选了农事类型 → 单类；否则默认全部农事类（排除灾害 + 采摘活动）
function buildFilters(): Omit<FarmRecordQuery, keyof PageQuery> {
  const range = searchModel.farmDate;
  return {
    farmWorkTypes: searchModel.farmType ? [searchModel.farmType] : DEFAULT_FARM_RECORD_TYPES,
    cropName: searchModel.cropName || undefined,
    zoneId: searchModel.zoneId || undefined,
    plotCode: searchModel.plotCode || undefined,
    plotName: searchModel.plotName || undefined,
    farmBy: searchModel.farmBy || undefined,
    farmDateBegin: range?.[0],
    farmDateEnd: range?.[1]
  };
}

async function fetchList() {
  loading.value = true;
  try {
    const res = await listFarmRecords({ ...buildFilters(), pageNum: pageNum.value, pageSize: pageSize.value });
    list.value = (res.rows ?? res.data ?? []) as FarmRecordVO[];
    total.value = res.total ?? 0;
  } finally {
    loading.value = false;
  }
}

async function loadTeamOptions() {
  try {
    const res = await listAllTeam();
    const rows = (res.rows ?? res.data ?? []) as Array<{ id: string | number; teamName: string }>;
    teamOptions.value = rows.map((g) => ({ label: g.teamName, value: String(g.id) }));
  } catch (e) {
    console.warn('[FarmRecord] listAllTeam failed', e);
    teamOptions.value = [];
  }
}

async function loadZoneOptions() {
  try {
    const res = await listAllZone();
    const rows = (res.rows ?? res.data ?? []) as Array<{ id: string | number; zoneName: string }>;
    zoneOptions.value = rows.map((z) => ({ label: z.zoneName, value: String(z.id) }));
  } catch (e) {
    console.warn('[FarmRecord] listAllZone failed', e);
    zoneOptions.value = [];
  }
}

function handleSearch(payload: FarmRecordSearch) {
  Object.assign(searchModel, payload);
  pageNum.value = 1;
  fetchList();
}
function handleReset() {
  Object.assign(searchModel, initialSearch());
  pageNum.value = 1;
  fetchList();
}
function handlePageChange(p: number, s: number) {
  pageNum.value = p;
  pageSize.value = s;
  fetchList();
}
function handleViewDetail(row: BizRow) {
  currentId.value = String(row.id);
  detailVisible.value = true;
}
function handleExport() {
  proxy?.download('djs/plant/farm/export', buildFilters(), `farm_records_${Date.now()}.xlsx`);
}

onMounted(() => {
  loadTeamOptions();
  loadZoneOptions();
  fetchList();
});
</script>
