<template>
  <div class="veg-station veg-in-station">
    <main class="station-main">
      <h2 class="station-title">{{ tr('pickActivityInTitle') }}</h2>
      <el-alert v-if="errorMessage" :title="errorMessage" type="error" :closable="false" show-icon />
      <div v-loading="loading" class="card-area">
        <VegCardPager
          :items="crops"
          :item-key="(crop: PickActivityCrop) => crop.cropId"
          :active-key="selectedCropId"
          :prev-label="tr('prevPage')"
          :next-label="tr('nextPage')"
        >
          <template #default="{ item }">
            <button
              type="button"
              class="info-card crop-card"
              :class="{ active: item.cropId === selectedCropId }"
              :aria-pressed="item.cropId === selectedCropId"
              :disabled="busy"
              @click="selectCrop(item.cropId)"
            >
              <strong class="card-title">{{ item.cropName }}</strong>
              <span class="card-kv">
                <span>{{ tr('todaySaleWeight') }}</span>
                <b class="metric">{{ toKg(item.saleWeight) }}</b>
              </span>
            </button>
          </template>
        </VegCardPager>
        <el-empty v-if="!crops.length && !loading" :description="tr('noCrops')" :image-size="64" />
      </div>
    </main>

    <aside class="station-panel">
      <div class="panel-head">
        <label>{{ tr('selectionInfo') }}</label>
        <el-button link type="primary" :icon="Refresh" :loading="loading" :disabled="busy" @click="refresh">{{ tr('refresh') }}</el-button>
      </div>
      <div class="chip-row">
        <span class="crop-chip"
          ><el-icon><Grape /></el-icon>{{ selectedCrop?.cropName || '—' }}</span
        >
      </div>
      <fieldset class="entry-fields" :disabled="busy || !selectedCrop">
        <div class="weight-label">
          <label>{{ tr('inWeight') }}</label>
          <ScaleFillBar v-model="grossWeight" :in-gram="false" />
        </div>
        <WeightNumpad
          v-model="grossWeight"
          unit="kg"
          :precision="3"
          :placeholder="tr('inWeight')"
          collapse-on-auto-fill
          v-bind="tare.numpadProps.value"
        />
        <TareSelector :tare="tare" />
      </fieldset>
      <div class="panel-actions">
        <el-button
          v-hasPermi="['djs:warehouse:inout:pickActivity:sale']"
          class="submit-button"
          type="primary"
          :loading="submitting"
          :disabled="busy || !selectedCrop || !isValidWeight(tare.net.value)"
          @click="submit"
        >
          {{ tr('activitySale') }}
        </el-button>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts" name="WarehousePickActivityIn">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import { Grape, Refresh } from '@element-plus/icons-vue';
import { getPickActivityCrops, submitPickActivitySale, type PickActivityCrop } from '@/api/djs-warehouse/inoutVeg';
import ScaleFillBar from '../../production/packEntry/components/ScaleFillBar.vue';
import WeightNumpad from '../../production/packEntry/components/WeightNumpad.vue';
import TareSelector from '../../production/packEntry/components/TareSelector.vue';
import { confirmWeighing } from '../../production/packEntry/components/confirmWeighing';
import { useTare } from '../../production/packEntry/components/useTare';
import VegCardPager from '../components/VegCardPager.vue';
import { isValidWeight, toKg } from '../components/vegStation';

const { t } = useI18n();
const tr = (key: string) => t(`warehouseInout.${key}`);
const crops = ref<PickActivityCrop[]>([]);
const selectedCropId = ref('');
const grossWeight = ref<number>();
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref('');
const busy = computed(() => loading.value || submitting.value);
const selectedCrop = computed(() => crops.value.find((crop) => crop.cropId === selectedCropId.value));
const tare = useTare('veg_in', grossWeight);

function clearWeighing() {
  grossWeight.value = undefined;
  tare.restoreTare();
}

function selectCrop(cropId: string) {
  if (selectedCropId.value === cropId) return;
  selectedCropId.value = cropId;
  clearWeighing();
}

async function refresh() {
  if (loading.value) return;
  errorMessage.value = '';
  loading.value = true;
  try {
    const { data } = await getPickActivityCrops();
    crops.value = data;
    selectCrop(data.find((crop) => crop.cropId === selectedCropId.value)?.cropId ?? data[0]?.cropId ?? '');
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : tr('loadFailed');
    crops.value = [];
    selectCrop('');
  } finally {
    loading.value = false;
  }
}

async function submit() {
  const crop = selectedCrop.value;
  const net = tare.net.value;
  const gross = tare.grossKg.value;
  if (busy.value || !crop || gross === undefined || !isValidWeight(net)) return;
  const payload = { cropId: crop.cropId, weight: net.toFixed(3), ...tare.weighPayload() };
  submitting.value = true;
  errorMessage.value = '';
  try {
    await confirmWeighing({
      direction: 'out',
      gross,
      tare: tare.tareKg.value,
      net,
      destination: tr('saleDestination'),
      extraRows: [{ label: tr('cropName'), value: crop.cropName }]
    });
    await submitPickActivitySale(payload);
    clearWeighing();
    ElMessage.success(tr('activitySaleSaved'));
    await refresh();
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') errorMessage.value = error instanceof Error ? error.message : tr('submitFailed');
  } finally {
    submitting.value = false;
  }
}

onMounted(refresh);
</script>

<style scoped lang="scss">
@use '../components/vegStation.scss';
</style>
