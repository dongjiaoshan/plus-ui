<template>
  <div class="p-2">
    <el-card shadow="never">
      <template #header>
        <span>{{ t('statExport.pageTitle') }}</span>
      </template>
      <el-alert :title="t('statExport.intro')" type="info" :closable="false" show-icon class="mb-4" />
      <el-form ref="formRef" :model="form" label-width="96px" class="stat-export-form">
        <el-form-item :label="t('statExport.field.domains')" required>
          <el-checkbox-group v-model="form.domains">
            <el-checkbox v-for="(label, code) in domainOptions" :key="code" :value="code">{{ label }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item :label="t('statExport.field.granularity')" required>
          <el-radio-group v-model="form.granularity" @change="handleGranularityChange">
            <el-radio-button v-for="g in GRANULARITIES" :key="g" :value="g">{{ t(`statExport.granularity.${g}`) }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="t('statExport.field.range')" required>
          <el-date-picker
            v-model="form.range"
            :type="PICKER_TYPE[form.granularity]"
            :value-format="VALUE_FORMAT[form.granularity]"
            :start-placeholder="t('statExport.placeholder.rangeStart')"
            :end-placeholder="t('statExport.placeholder.rangeEnd')"
            :disabled-date="disabledDate"
            :clearable="false"
          />
          <span v-if="form.granularity === 'DAY'" class="stat-export-hint">{{ t('statExport.hint.dayLimit') }}</span>
        </el-form-item>
        <el-form-item v-if="form.domains.includes('store')" :label="t('statExport.field.stores')">
          <el-select
            v-model="form.storeIds"
            multiple
            clearable
            collapse-tags
            collapse-tags-tooltip
            :placeholder="t('statExport.placeholder.stores')"
            style="width: 360px"
          >
            <el-option v-for="store in storeOptions" :key="store.id" :label="store.name" :value="store.id" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button v-hasPermi="['djs:stat:export:export']" type="primary" icon="Download" @click="handleExport">
            {{ t('statExport.button.export') }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup name="StatExportIndex" lang="ts">
import { getStatExportDomains, getStatExportStores } from '@/api/djs-ops/statExport';
import type { StatExportGranularity, StatExportStoreVO } from '@/api/djs-ops/statExport';
import { useI18n } from 'vue-i18n';
import { getCurrentInstance } from 'vue';
import type { ComponentInternalInstance } from 'vue';

const { t } = useI18n();
const { proxy } = getCurrentInstance() as ComponentInternalInstance;

const GRANULARITIES: StatExportGranularity[] = ['DAY', 'MONTH', 'YEAR'];
const PICKER_TYPE: Record<StatExportGranularity, 'daterange' | 'monthrange' | 'yearrange'> = {
  DAY: 'daterange',
  MONTH: 'monthrange',
  YEAR: 'yearrange'
};
const VALUE_FORMAT: Record<StatExportGranularity, string> = { DAY: 'YYYY-MM-DD', MONTH: 'YYYY-MM', YEAR: 'YYYY' };
/** 按日导出最多 366 天，与后端一致。 */
const MAX_DAY_SPAN = 366;

const domainOptions = ref<Record<string, string>>({});
const storeOptions = ref<StatExportStoreVO[]>([]);

const form = reactive<{
  domains: string[];
  granularity: StatExportGranularity;
  range: string[];
  storeIds: string[];
}>({
  domains: [],
  granularity: 'DAY',
  range: defaultRange('DAY'),
  storeIds: []
});

/** 默认：按日为近 30 天（截至昨天），按月为今年 1 月至本月，按年为今年。 */
function defaultRange(granularity: StatExportGranularity): string[] {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const year = today.getFullYear();
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (granularity === 'DAY') {
    const start = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate() - 29);
    return [day(start), day(yesterday)];
  }
  if (granularity === 'MONTH') {
    return [`${year}-01`, `${year}-${pad(today.getMonth() + 1)}`];
  }
  return [String(year), String(year)];
}

const handleGranularityChange = (granularity: StatExportGranularity) => {
  form.range = defaultRange(granularity);
};

const disabledDate = (date: Date) => date.getTime() > Date.now();

/** 把选择器的值换成后端要的闭区间日期：按月取月初至月末，按年取年初至年末。 */
function toDates(): [string, string] {
  const [start, end] = form.range;
  if (form.granularity === 'MONTH') {
    const [y, m] = end.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    return [`${start}-01`, `${end}-${String(last).padStart(2, '0')}`];
  }
  if (form.granularity === 'YEAR') {
    return [`${start}-01-01`, `${end}-12-31`];
  }
  return [start, end];
}

const handleExport = () => {
  if (form.domains.length === 0) {
    proxy?.$modal.msgWarning(t('statExport.message.selectDomain'));
    return;
  }
  if (!form.range || form.range.length !== 2) {
    proxy?.$modal.msgWarning(t('statExport.message.selectRange'));
    return;
  }
  const [from, to] = toDates();
  if (form.granularity === 'DAY') {
    const days = (new Date(to).getTime() - new Date(from).getTime()) / 86400000 + 1;
    if (days > MAX_DAY_SPAN) {
      proxy?.$modal.msgWarning(t('statExport.hint.dayLimit'));
      return;
    }
  }
  const params: Record<string, string> = {
    domains: form.domains.join(','),
    granularity: form.granularity,
    from,
    to
  };
  if (form.domains.includes('store') && form.storeIds.length > 0) {
    params.storeIds = form.storeIds.join(',');
  }
  const name = `${t('statExport.fileName')}_${t(`statExport.granularity.${form.granularity}`)}_${from}_${to}.xlsx`;
  proxy?.download('djs/stat/export', params, name);
};

onMounted(async () => {
  const [domains, stores] = await Promise.all([getStatExportDomains(), getStatExportStores()]);
  domainOptions.value = domains.data;
  form.domains = Object.keys(domains.data);
  storeOptions.value = stores.data;
});
</script>

<style scoped>
.stat-export-form {
  max-width: 760px;
}

.stat-export-hint {
  margin-left: 12px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
