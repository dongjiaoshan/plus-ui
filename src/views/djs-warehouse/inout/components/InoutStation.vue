<template>
  <div class="inout-station" :data-mode="mode">
    <main class="station-main">
      <header class="station-heading">
        <h2>{{ tr(isBurn ? 'pigTitle' : 'cutTitle') }}</h2>
        <el-button :loading="loading" :disabled="busy" @click="refresh()">{{ tr('refresh') }}</el-button>
      </header>
      <el-alert v-if="displayedLoadError" :title="displayedLoadError" type="error" :closable="false" show-icon />
      <div v-loading="loading" class="source-strip" :aria-label="tr(isBurn ? 'pigs' : 'bars')">
        <button
          v-for="source in sources"
          :key="source.key"
          type="button"
          class="source-card"
          :class="{ active: source.key === selectedKey, 'over-age': isOverAge(source), 'source-card--cut': !isBurn }"
          :disabled="busy || loading || (!isBurn && productsLoading)"
          :aria-pressed="source.key === selectedKey"
          @click="selectSource(source.key)"
        >
          <div class="source-head">
            <strong class="source-label">{{ source.label }}</strong>
            <span v-if="sourceAgeDays(source) != null" class="age-days">{{ sourceAgeDays(source) }}{{ tr('dayUnit') }}</span>
          </div>
          <template v-if="source.pig">
            <span>{{ tr('marketingTime') }}：{{ source.pig.marketingTime || '—' }}</span>
            <span>{{ tr('marketingWeight') }}：{{ kg(source.pig.marketingWeight) }}</span>
            <span>{{ tr('receiveTime') }}：{{ source.pig.receiveTime || '—' }}</span>
            <span>{{ tr('receiveWeight') }}：{{ kg(source.pig.arriveWeight) }}</span>
          </template>
          <template v-else-if="source.bar">
            <span class="bar-product-name" :class="halfSideClass(source.bar.productName)">{{ source.bar.productName || '—' }}</span>
            <span class="bar-time bar-in-time">{{ tr('inTime') }}：{{ source.bar.inTime || '—' }}</span>
            <span class="bar-time bar-operate-time">{{ tr('operateTime') }}：{{ source.bar.operateTime || '—' }}</span>
            <span>{{ tr('inWeight') }}：{{ kg(source.bar.inWeight) }}</span>
            <span class="remaining">{{ tr('remaining') }}：{{ kg(source.bar.remainingWeight) }}</span>
          </template>
        </button>
        <el-empty v-if="!sources.length && !loading" :description="tr(isBurn ? 'noPigs' : 'noBars')" :image-size="64" />
      </div>
      <h3 class="products-heading">{{ tr('productList') }}</h3>
      <div v-loading="productsLoading" class="product-grid">
        <button
          v-for="product in products"
          :key="product.productId"
          class="product-card"
          :class="{ active: product.productId === selectedProductId, processed: isFull(product) }"
          type="button"
          :disabled="busy || loading || productsLoading || !selectedSource || isFull(product)"
          :aria-pressed="product.productId === selectedProductId"
          @click="selectProduct(product)"
        >
          <el-image
            v-if="product.imageUrl"
            :src="isBurn ? product.imageUrl : toProductThumbUrl(product.imageUrl)"
            fit="contain"
            class="product-image"
          >
            <template #error
              ><span class="image-fallback">{{ product.productName }}</span></template
            >
          </el-image>
          <el-icon v-else class="product-image product-placeholder"><Box /></el-icon>
          <strong>{{ product.productName }}</strong>
          <span v-if="isBurn" class="product-count">
            {{ !product.isWhiteBar && isFull(product) ? tr('processed') : `${product.recordedCount || 0}/${product.maxCount || 1}` }}
          </span>
          <span v-else-if="product.hasTodayDemand" class="product-demand">
            <template v-if="Number(product.todayRemainingDemandWeight) > 0">
              {{ tr('storeDemand') }}：<span class="product-demand-weight">{{ kg(product.todayRemainingDemandWeight ?? undefined) }}</span>
            </template>
            <template v-else>{{ product.todayRemainingDemandWeight == null ? tr('demandUnknown') : tr('demandSatisfied') }}</template>
          </span>
        </button>
        <el-empty v-if="selectedSource && !products.length && !productsLoading" :description="tr('noProducts')" :image-size="64" />
      </div>
    </main>
    <aside class="station-panel">
      <div class="ear-section">
        <label>{{ tr('earNo') }}</label>
        <div class="ear-row">
          <strong class="ear-chip">{{ selectedSource?.label || '—' }}</strong>
          <el-button
            v-hasPermi="['djs:warehouse:inout:finish']"
            type="primary"
            class="finish-button"
            :loading="finishing"
            :disabled="busy || loading || !selectedSource || (!isBurn && (!!cutBarsError || !selectedSource.bar?.cutRecordId))"
            @click="finish"
            >{{ tr(isBurn ? 'finishBurn' : 'finishCut') }}</el-button
          >
        </div>
      </div>
      <fieldset :disabled="busy || entryUnavailable" class="entry-fields">
        <div class="weight-label">
          <label>{{ selectedProduct?.productName || tr('productWeight') }}</label>
          <ScaleFillBar v-model="weight" :in-gram="false" />
        </div>
        <WeightNumpad
          v-model="weight"
          unit="kg"
          :precision="3"
          :placeholder="tr('weightPlaceholder')"
          collapse-on-auto-fill
          v-bind="tare.numpadProps.value"
        />
        <TareSelector :tare="tare" />
        <section class="destination-section">
          <label>{{ tr('destination') }}</label>
          <div class="destination-options">
            <button
              v-for="option in destinationOptions"
              :key="option.value"
              type="button"
              :class="{ active: destination === option.value }"
              :aria-pressed="destination === option.value"
              :disabled="!isBurn && storesLoading"
              @click="selectDestination(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
          <template v-if="destination === 'store' && isBurn">
            <label>{{ tr('store') }}</label>
            <el-select v-model="storeId" :placeholder="tr('selectStore')" :disabled="busy || storesLoading" class="destination-select">
              <el-option
                v-for="store in stores"
                :key="store.storeId"
                :value="store.storeId"
                :label="`${store.storeName} (${Number(store.copies).toFixed(0)}${tr('headUnit')})`"
              />
            </el-select>
          </template>
          <div v-if="destination === 'store' && !isBurn && selectedProduct" class="store-demands" :aria-label="tr('storeDemand')">
            <button
              v-for="demand in cutDemands"
              :key="`${demand.storeId}:${demand.productId}`"
              type="button"
              class="store-demand-card"
              :class="{ active: cutDemandKey === `${demand.storeId}:${demand.productId}` }"
              :aria-pressed="cutDemandKey === `${demand.storeId}:${demand.productId}`"
              :disabled="demand.directSaleEligible === false"
              @click="cutDemandKey = `${demand.storeId}:${demand.productId}`"
            >
              <strong>{{ demand.storeName }}</strong>
              <span>{{ demand.productName }}</span>
              <span>{{ tr('demandQuantity') }}：{{ Number(demand.demandQuantity) }} {{ demand.productUnit }}</span>
              <span v-if="demand.materialDemandWeight !== undefined">
                {{ tr('materialDemandWeight') }}：{{ kg(demand.materialDemandWeight ?? undefined) }}
              </span>
              <span v-if="demand.directSaleEligible === false" class="store-demand-preparation">{{ tr('preparationDemand') }}</span>
              <span v-else-if="Number(demand.minimumWeight) > 0">{{ tr('minimumWeight') }}：{{ kg(demand.minimumWeight) }}</span>
            </button>
            <p v-if="!storesLoading && !cutDemands.length">{{ tr('noStoreDemand') }}</p>
            <p v-if="!storesLoading && selectedProduct.hasNonDirectTodayDemand" class="store-demand-hint">
              {{ tr('otherMaterialDemand') }}
            </p>
          </div>
          <template v-if="destination === 'outbound'">
            <label>{{ tr('outDestination') }}</label>
            <el-select v-model="outDest" :placeholder="tr('selectOutDest')" :disabled="busy" clearable class="destination-select">
              <el-option v-for="option in outOptions" :key="option.value" :value="option.value" :label="option.label" />
            </el-select>
            <div v-if="recent.length" class="recent-destinations">
              <span>{{ tr('frequent') }}</span>
              <button
                v-for="option in recent"
                :key="option.value"
                type="button"
                :class="{ active: outDest === option.value }"
                @click="outDest = option.value"
              >
                {{ option.label }}
              </button>
            </div>
          </template>
        </section>
      </fieldset>
      <div class="panel-actions">
        <p v-if="underDemand" class="under-demand" role="alert">{{ tr('underDemand') }}</p>
        <el-button
          v-hasPermi="['djs:warehouse:inout:submit']"
          type="primary"
          class="submit-button"
          :loading="submitting"
          :disabled="busy || loading || productsLoading || storesLoading || !canSubmit"
          @click="submit"
          >{{ tr(isOutbound ? 'confirmOut' : 'confirmIn') }}</el-button
        >
      </div>
    </aside>
  </div>
</template>

<script lang="ts">
import { getDicts } from '@/api/system/dict/data';
import { useDictStore } from '@/store/modules/dict';

const outDestDict = 'djs_stock_out_dest';
const pendingOutDestDicts = new WeakMap<ReturnType<typeof useDictStore>, Promise<DictDataOption[]>>();

async function getOutOptions(store: ReturnType<typeof useDictStore>) {
  const cached = store.getDict(outDestDict);
  if (cached) return cached;

  const pending = pendingOutDestDicts.get(store);
  if (pending) return pending;

  const request = getDicts(outDestDict)
    .then(({ data }) => {
      const options = data.map((item) => ({
        label: item.dictLabel,
        value: String(item.dictValue),
        elTagType: item.listClass,
        elTagClass: item.cssClass
      }));
      store.setDict(outDestDict, options);
      return options;
    })
    .finally(() => pendingOutDestDicts.delete(store));
  pendingOutDestDicts.set(store, request);
  return request;
}
</script>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Box } from '@element-plus/icons-vue';
import { useUserStore } from '@/store/modules/user';
import {
  getBurnPigs,
  getBurnProducts,
  getCutBars,
  getCutProducts,
  getShipStores,
  getCutStoreDemands,
  getRecentOutDests,
  submitBurn,
  submitCut,
  checkBurnFinish,
  checkCutFinish,
  finishBurn,
  finishCut,
  type BurnPig,
  type CutBar,
  type InoutProduct,
  type ShipStore,
  type CutStoreDemand,
  type RecentDestination,
  type BurnDestination,
  type CutDestination
} from '@/api/djs-warehouse/inout';
import ScaleFillBar from '../../production/packEntry/components/ScaleFillBar.vue';
import WeightNumpad from '../../production/packEntry/components/WeightNumpad.vue';
import TareSelector from '../../production/packEntry/components/TareSelector.vue';
import { useTare } from '../../production/packEntry/components/useTare';
import { confirmWeighing } from '../../production/packEntry/components/confirmWeighing';
import { isOverAgeDays } from '../../production/packEntry/components/overAge';
import { operationKey } from './operationKey';
import { toProductThumbUrl } from './productThumb';

const props = defineProps<{ mode: 'burn' | 'cut' }>();
const { t } = useI18n();
const tr = (key: string) => t(`warehouseInout.${key}`);
const isBurn = computed(() => props.mode === 'burn');
interface Source {
  key: string;
  label: string;
  time: string;
  pig?: BurnPig;
  bar?: CutBar;
}
const sources = ref<Source[]>([]);
const products = ref<InoutProduct[]>([]);
const stores = ref<ShipStore[]>([]);
const cutDemands = ref<CutStoreDemand[]>([]);
const cutDemandKey = ref('');
const directCutDemands = computed(() => cutDemands.value.filter((d) => d.directSaleEligible !== false));
const selectedCutDemand = computed(() => directCutDemands.value.find((d) => `${d.storeId}:${d.productId}` === cutDemandKey.value));
const recentDestinations = ref<RecentDestination[]>([]);
const outOptions = ref<DictDataOption[]>([]);
const recent = computed(() => recentDestinations.value.filter((d) => outOptions.value.some((o) => o.value === d.value)));
const dictStore = useDictStore();
const selectedKey = ref('');
const selectedProductId = ref('');
const selectedSource = computed(() => sources.value.find((s) => s.key === selectedKey.value));
const selectedProduct = computed(() => products.value.find((p) => p.productId === selectedProductId.value));
const weight = ref<number>();
// 去皮（V7-R4）：weight 是称重，提交与需求校验一律用实重 netWeight
const tare = useTare(props.mode === 'burn' ? 'pig_in' : 'cut_out', weight);
const netWeight = tare.net;
const destination = ref<BurnDestination | CutDestination>('outbound');
const storeId = ref('');
const outDest = ref('');
const loading = ref(false);
const productsLoading = ref(false);
const storesLoading = ref(false);
const loadError = ref('');
const cutBarsError = ref('');
const cutProductsError = ref('');
const cutDemandsError = ref('');
const displayedLoadError = computed(() => cutBarsError.value || cutProductsError.value || cutDemandsError.value || loadError.value);
const entryUnavailable = computed(
  () =>
    loading.value ||
    productsLoading.value ||
    storesLoading.value ||
    !selectedProduct.value ||
    (!isBurn.value && (!selectedSource.value || !!cutBarsError.value || !!cutProductsError.value || !!cutDemandsError.value))
);
const submitting = ref(false);
const finishing = ref(false);
const busy = computed(() => submitting.value || finishing.value);
const isOutbound = computed(() => destination.value === 'store' || destination.value === 'outbound');
const requests = operationKey(sessionStorage, `${useUserStore().userId}:${props.mode}`);
let sourceGeneration = 0;
let productGeneration = 0;
let refreshGeneration = 0;
let recentGeneration = 0;
let pendingCutSourceKey = '';
let demandController: AbortController | undefined;
let disposed = false;
onBeforeUnmount(() => {
  disposed = true;
  sourceGeneration++;
  productGeneration++;
  refreshGeneration++;
  demandController?.abort();
});

const destinationOptions = computed(() => {
  if (!isBurn.value)
    return [
      { value: 'outbound' as const, label: tr('warehouseOut') },
      { value: 'store' as const, label: tr('storeDemand') },
      { value: 'fresh' as const, label: tr('fresh') },
      { value: 'frozen' as const, label: tr('frozen') }
    ];
  if (selectedProduct.value?.isWhiteBar)
    return [
      { value: 'warehouse' as const, label: tr('whiteBarWarehouse') },
      { value: 'store' as const, label: tr('store') }
    ];
  return [
    { value: 'warehouse' as const, label: selectedProduct.value?.defaultLocationName || tr('defaultWarehouse') },
    { value: 'outbound' as const, label: tr('warehouseOut') }
  ];
});
function kg(value: string | number | undefined) {
  return value == null ? '—' : `${Number(value).toFixed(3)} kg`;
}
function isFull(product: InoutProduct) {
  if (!isBurn.value) return false;
  if (product.canRecord === false) return true;
  if ((product.recordedCount || 0) >= (product.maxCount || 1)) return true;
  return product.isWhiteBar && products.value.filter((p) => p.isWhiteBar).reduce((total, p) => total + (p.recordedCount || 0), 0) >= 2;
}
const underDemand = computed(
  () =>
    !isBurn.value &&
    destination.value === 'store' &&
    !!selectedCutDemand.value &&
    Number.isFinite(netWeight.value) &&
    Number(netWeight.value) < Number(selectedCutDemand.value.minimumWeight)
);
const canSubmit = computed(
  () =>
    (isBurn.value || !entryUnavailable.value) &&
    !!selectedSource.value &&
    !!selectedProduct.value &&
    !isFull(selectedProduct.value) &&
    Number.isFinite(netWeight.value) &&
    (netWeight.value || 0) > 0 &&
    (destination.value !== 'store' ||
      (isBurn.value ? !!storeId.value : !!selectedCutDemand.value && Number(netWeight.value) >= Number(selectedCutDemand.value.minimumWeight))) &&
    (destination.value !== 'outbound' || !!outDest.value)
);

function preferredProduct(keepProduct: string) {
  return products.value.find((p) => p.productId === keepProduct && !isFull(p)) || products.value.find((p) => !isFull(p));
}

async function selectSource(key: string, keepProduct = '') {
  if (!isBurn.value) {
    if (loading.value || productsLoading.value) return;
    pendingCutSourceKey = '';
    selectedKey.value = key;
    const previousProduct = keepProduct || selectedProductId.value;
    if (products.value.length) await selectProduct(preferredProduct(previousProduct));
    else await loadCutProducts(refreshGeneration, previousProduct);
    return;
  }

  const generation = ++sourceGeneration;
  productGeneration++;
  if (key) loadError.value = '';
  selectedKey.value = key;
  selectedProductId.value = '';
  weight.value = undefined;
  products.value = [];
  stores.value = [];
  cutDemands.value = [];
  cutDemandKey.value = '';
  storesLoading.value = false;
  if (!key) {
    productsLoading.value = false;
    return;
  }
  productsLoading.value = true;
  try {
    const result = await getBurnProducts(key);
    if (generation !== sourceGeneration) return;
    products.value = result.data;
    const product = preferredProduct(keepProduct);
    if (product) await selectProduct(product);
  } catch (error) {
    if (generation === sourceGeneration) loadError.value = error instanceof Error ? error.message : tr('loadFailed');
  } finally {
    if (generation === sourceGeneration) productsLoading.value = false;
  }
}

async function selectProduct(product?: InoutProduct, keepCutDemands = false) {
  const generation = ++productGeneration;
  loadError.value = '';
  cutDemandsError.value = '';
  selectedProductId.value = product?.productId ?? '';
  weight.value = undefined;
  outDest.value = '';
  storeId.value = '';
  stores.value = [];
  if (!keepCutDemands) {
    cutDemands.value = [];
    destination.value = isBurn.value ? 'warehouse' : 'outbound';
  }
  cutDemandKey.value = '';
  storesLoading.value = false;
  if (!product) return;
  if (!isBurn.value) {
    await loadCutDemands(generation, true, keepCutDemands);
    return;
  }
  if (!product.isWhiteBar) return;
  storesLoading.value = true;
  try {
    const result = await getShipStores(product.productId);
    if (generation !== productGeneration) return;
    stores.value = result.data;
    if (stores.value.length) {
      destination.value = 'store';
      storeId.value = stores.value[0].storeId;
    }
  } catch (error) {
    if (generation === productGeneration) {
      // A failed demand lookup is not evidence that no store needs stock.
      selectedProductId.value = '';
      loadError.value = error instanceof Error ? error.message : tr('loadFailed');
    }
  } finally {
    if (generation === productGeneration) storesLoading.value = false;
  }
}

async function selectDestination(value: BurnDestination | CutDestination) {
  destination.value = value;
  cutDemandKey.value = '';
  cutDemandsError.value = '';
  if (isBurn.value || value !== 'store' || !selectedProduct.value) return;
  cutDemands.value = [];
  await loadCutDemands(productGeneration, false);
}

async function loadCutDemands(generation: number, selectDefault: boolean, preserveOnError = false) {
  const product = selectedProduct.value;
  if (!product) return;
  demandController?.abort();
  const controller = new AbortController();
  demandController = controller;
  storesLoading.value = true;
  loadError.value = '';
  cutDemandsError.value = '';
  try {
    const { data } = await getCutStoreDemands(product.productId, controller.signal);
    if (controller.signal.aborted || generation !== productGeneration || (!selectDefault && destination.value !== 'store')) return;
    if (Array.isArray(data)) {
      // Staging deployments may briefly run this UI against the previous API version.
      cutDemands.value = data;
    } else {
      const { demands, ...summary } = data;
      Object.assign(product, summary);
      cutDemands.value = demands;
    }
    const onlyDemand = directCutDemands.value.length === 1 ? directCutDemands.value[0] : undefined;
    cutDemandKey.value = onlyDemand ? `${onlyDemand.storeId}:${onlyDemand.productId}` : '';
    if (selectDefault) destination.value = cutDemands.value.length ? 'store' : 'outbound';
  } catch (error) {
    if (
      controller.signal.aborted ||
      axios.isCancel(error) ||
      (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ERR_CANCELED')
    ) {
      return;
    }
    if (generation === productGeneration && (selectDefault || destination.value === 'store')) {
      const message = error instanceof Error ? error.message : tr('loadFailed');
      if (preserveOnError) {
        cutDemandsError.value = message;
      } else {
        loadError.value = message;
        if (selectDefault) selectedProductId.value = '';
      }
    }
  } finally {
    if (demandController === controller) {
      demandController = undefined;
      if (generation === productGeneration) storesLoading.value = false;
    }
  }
}

async function loadCutBars(generation: number, preferredKey: string, strictPreferred = false) {
  loading.value = true;
  cutBarsError.value = '';
  try {
    const { data } = await getCutBars();
    if (generation !== refreshGeneration) return;
    // Keep the server's ordering across both source types.
    sources.value = data.map((bar) => ({
      key: bar.cutRecordId ? `cut:${bar.cutRecordId}` : `in:${bar.inhouseId}`,
      label: bar.earNo || bar.whiteBarNo,
      time: bar.inTime || '',
      bar
    }));
    const matched = sources.value.find((s) => s.key === preferredKey);
    if (matched) selectedKey.value = matched.key;
    else if (strictPreferred && preferredKey) selectedKey.value = '';
    else selectedKey.value = sources.value[0]?.key || '';
    pendingCutSourceKey = '';
  } catch (error) {
    if (generation === refreshGeneration) {
      if (strictPreferred && preferredKey) pendingCutSourceKey = preferredKey;
      cutBarsError.value = error instanceof Error ? error.message : tr('loadFailed');
    }
  } finally {
    if (generation === refreshGeneration) loading.value = false;
  }
}

async function loadCutProducts(generation: number, keepProduct: string) {
  productsLoading.value = true;
  cutProductsError.value = '';
  try {
    const { data } = await getCutProducts();
    if (generation !== refreshGeneration) return;
    products.value = data;
  } catch (error) {
    if (generation === refreshGeneration) cutProductsError.value = error instanceof Error ? error.message : tr('loadFailed');
    return;
  } finally {
    if (generation === refreshGeneration) productsLoading.value = false;
  }

  const product = preferredProduct(keepProduct);
  await selectProduct(product, !!product && product.productId === selectedProductId.value);
}

async function loadOutOptions() {
  try {
    const options = await getOutOptions(dictStore);
    if (!disposed) outOptions.value = options;
  } catch (error) {
    console.warn(`Failed to load ${outDestDict}`, error);
  }
}

async function loadRecentDestinations() {
  const generation = ++recentGeneration;
  try {
    const { data } = await (isBurn.value ? getRecentOutDests() : getRecentOutDests(true));
    if (!disposed && generation === recentGeneration) recentDestinations.value = data;
  } catch (error) {
    console.warn('Failed to load recent outbound destinations', error);
  }
}

async function refresh(preferredKey = selectedKey.value, keepProduct = selectedProductId.value, includeRecent = true) {
  const generation = ++refreshGeneration;
  sourceGeneration++;
  productGeneration++;
  loadError.value = '';
  if (!isBurn.value) {
    demandController?.abort();
    storesLoading.value = false;
    const strictKey = preferredKey && preferredKey !== selectedKey.value ? preferredKey : pendingCutSourceKey;
    const targetKey = strictKey || preferredKey;
    const main = Promise.all([loadCutBars(generation, targetKey, !!strictKey), loadCutProducts(generation, keepProduct)]);
    void loadOutOptions();
    if (includeRecent) void loadRecentDestinations();
    await main;
    return;
  }

  loading.value = true;
  try {
    const { data } = await getBurnPigs();
    if (generation !== refreshGeneration) return;
    sources.value = data
      .map((pig): Source => ({ key: pig.id, label: pig.earNo || pig.barId, time: pig.receiveTime || pig.marketingTime || '', pig }))
      .sort((a, b) => b.time.localeCompare(a.time) || a.key.localeCompare(b.key));
    const selected = sources.value.find((s) => s.key === preferredKey) || sources.value[0];
    await selectSource(selected?.key || '', keepProduct);
    if (generation !== refreshGeneration) return;
    await Promise.all([loadOutOptions(), loadRecentDestinations()]);
  } catch (error) {
    if (generation === refreshGeneration) {
      loadError.value = error instanceof Error ? error.message : tr('loadFailed');
      sources.value = [];
      await selectSource('');
    }
  } finally {
    if (generation === refreshGeneration) loading.value = false;
  }
}

async function submit() {
  if (busy.value || loading.value || !canSubmit.value || !selectedSource.value || !selectedProduct.value) return;
  submitting.value = true;
  const source = selectedSource.value;
  const productId = selectedProduct.value.productId;
  const common = { productId, weight: Number(netWeight.value).toFixed(3), ...tare.weighPayload() };
  let nextKey = source.key;
  let includeRecent = true;
  try {
    // 超计量告警先于最终确认：工人先知道超了，再在二次确认里看总账点「确定」
    let allowOverMeasure = false;
    const demand = selectedCutDemand.value;
    if (
      !isBurn.value &&
      destination.value === 'store' &&
      demand &&
      Number(demand.measureWeight) > 0 &&
      Math.round(Number(common.weight) * 1e6) > Math.round(Number(demand.measureWeight) * 1.03 * 1e6)
    ) {
      await ElMessageBox.confirm(t('warehouseInout.overMeasure', { actual: common.weight, rule: demand.measureWeight }), tr('storeDemand'), {
        type: 'warning'
      });
      allowOverMeasure = true;
    }
    await confirmWeighing({
      direction: isOutbound.value ? 'out' : 'in',
      gross: Number(weight.value),
      tare: tare.tareKg.value,
      net: Number(netWeight.value),
      destination: destinationText(),
      warning:
        isBurn.value && destination.value === 'store' && source.pig?.ageDays != null && source.pig.ageDays <= 365
          ? tr('underAgeStoreWarning')
          : undefined
    });
    if (isBurn.value && source.pig) {
      const payload = {
        ...common,
        barInfoId: source.pig.id,
        destination: destination.value as BurnDestination,
        ...(destination.value === 'store' ? { storeId: storeId.value } : {}),
        ...(destination.value === 'outbound' ? { outDest: outDest.value } : {})
      };
      await submitBurn({ ...payload, requestId: requests.forPayload(payload) });
      requests.acknowledge(payload);
    } else if (source.bar) {
      const payload = {
        ...common,
        ...(source.bar.cutRecordId ? { cutRecordId: source.bar.cutRecordId } : { inhouseId: source.bar.inhouseId }),
        destination: destination.value as CutDestination,
        ...(destination.value === 'store' && demand ? { storeId: demand.storeId, productionProductId: demand.productId, allowOverMeasure } : {}),
        ...(destination.value === 'outbound' ? { outDest: outDest.value } : {})
      };
      const receipt = await submitCut({ ...payload, requestId: requests.forPayload(payload) });
      requests.acknowledge(payload);
      if (receipt.data.cutRecordId) nextKey = `cut:${receipt.data.cutRecordId}`;
      includeRecent = payload.destination === 'outbound';
    }
    weight.value = undefined;
    ElMessage.success(tr('saved'));
    await refresh(nextKey, productId, includeRecent);
  } catch {
    // Cancelled confirmation, or request.ts displays the server/transport failure; preserve the weight and request ID for retry.
  } finally {
    submitting.value = false;
  }
}

/** 左 / 右半扇用不同底色的醒目标签区分，避免工人选错半扇（V7 第39行）；名称里没有左右字样时不加色。 */
function halfSideClass(name?: string): string {
  if (name?.includes('左')) return 'bar-side-left';
  if (name?.includes('右')) return 'bar-side-right';
  return '';
}
function isOverAge(source: Source): boolean {
  return isOverAgeDays(sourceAgeDays(source));
}
function sourceAgeDays(source: Source): number | undefined {
  return source.pig?.ageDays ?? source.bar?.ageDays;
}

/** 二次确认弹框里的去向文案：选项名 + 门店 / 仓库出库去向 */
function destinationText(): string {
  const option = destinationOptions.value.find((o) => o.value === destination.value)?.label || '';
  if (destination.value === 'store') {
    const store = isBurn.value ? stores.value.find((s) => s.storeId === storeId.value)?.storeName : selectedCutDemand.value?.storeName;
    return store ? `${option}：${store}` : option;
  }
  if (destination.value === 'outbound') {
    const dest = outOptions.value.find((o) => o.value === outDest.value)?.label;
    return dest ? `${option}：${dest}` : option;
  }
  return option;
}

async function finish() {
  if (busy.value || !selectedSource.value || (!isBurn.value && (loading.value || cutBarsError.value))) return;
  const source = selectedSource.value;
  const sourceId = source.pig?.id || source.bar?.cutRecordId;
  if (!sourceId) return;
  finishing.value = true;
  try {
    const { data: check } = source.pig ? await checkBurnFinish(sourceId) : await checkCutFinish(sourceId);
    if (source.pig && check.confirmationRequired) {
      await ElMessageBox.alert(check.message, source.label, { type: 'warning' });
      return;
    }
    await ElMessageBox.confirm(
      check.confirmationRequired ? check.message : tr(isBurn.value ? 'finishBurnConfirm' : 'finishCutConfirm'),
      source.label,
      { type: 'warning', ...(check.confirmationRequired ? { confirmButtonText: tr('confirmAnyway') } : {}) }
    );
    if (source.pig) await finishBurn(sourceId, check.confirmationRequired);
    else await finishCut(sourceId, check.confirmationRequired);
    ElMessage.success(tr('finished'));
    await refresh();
  } catch {
    // Cancellation or the backend's completion guard leaves the source available for correction.
  } finally {
    finishing.value = false;
  }
}
onMounted(() => refresh());
</script>

<style scoped lang="scss">
@use '../../production/packEntry/components/overAge.scss' as overAge;
.store-demands {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  max-height: 232px;
  overflow-y: auto;
}
.store-demand-hint {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.store-demand-card {
  display: grid;
  gap: 4px;
  width: 100%;
  padding: 12px;
  text-align: left;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  cursor: pointer;
  &:disabled {
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
    cursor: default;
  }
  &.active {
    color: var(--el-color-primary);
    border-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }
}
.store-demand-preparation {
  color: var(--el-color-warning);
}
.inout-station {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 370px;
  gap: 14px;
  padding: 16px;
  min-height: calc(100vh - 105px);
  background: var(--el-fill-color-light);
}
.station-main {
  min-width: 0;
}
.station-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  h2 {
    margin: 0;
    font-size: 22px;
  }
}
.source-strip {
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 10px;
  padding: 3px 2px 12px;
  min-height: 150px;
}
.source-card {
  flex: 0 0 262px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  text-align: left;
  padding: 16px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  font-size: 12px;
  cursor: pointer;
  strong {
    font-size: 15px;
    color: var(--el-text-color-primary);
  }
  @include overAge.over-age-card('.active');
}
.active {
  border-color: var(--el-color-primary) !important;
  background: var(--el-color-primary-light-9) !important;
}
.source-card--cut {
  flex-basis: 310px;
  font-size: 16px;
  font-weight: 700;
  strong {
    font-size: 19px;
    font-weight: 700;
  }
  .bar-time {
    font-size: 12px;
  }
  .remaining {
    font-weight: 700;
  }
  .bar-product-name {
    font-size: 22px;
  }
  .age-days {
    font-size: 22px;
  }
}
.source-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.source-label {
  min-width: 0;
  white-space: nowrap;
}
.age-days {
  @include overAge.age-days-badge;
  font-size: 18px;
}
/* 产品名称（左半扇 / 右半扇）：加大加粗的标签，左蓝右绿，选中卡片的浅蓝底上也靠边框和字色分得开 */
.bar-product-name {
  align-self: flex-start;
  padding: 1px 10px;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--el-text-color-primary);
  border: 1px solid transparent;
  border-radius: 4px;
  &.bar-side-left {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary-light-3);
  }
  &.bar-side-right {
    color: var(--el-color-success-dark-2);
    background: var(--el-color-success-light-9);
    border-color: var(--el-color-success-light-3);
  }
}
.remaining {
  color: var(--el-color-warning-dark-2);
  font-weight: 600;
}
.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
  gap: 12px;
  padding-top: 6px;
}
.products-heading {
  font-size: 16px;
  margin: 12px 0;
}
.product-card {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  align-items: center;
  text-align: left;
  min-height: 80px;
  padding: 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  cursor: pointer;
  gap: 10px;
}
.product-image {
  width: 36px;
  height: 36px;
  grid-row: span 2;
}
.product-placeholder {
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 20px;
}
.image-fallback {
  color: var(--el-text-color-secondary);
}
.product-count {
  grid-column: 2;
  color: var(--el-color-primary);
}
.product-demand {
  grid-column: 2;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.product-demand-weight {
  color: var(--el-color-danger);
  font-weight: 700;
}
.processed {
  opacity: 0.6;
}
.station-panel {
  background: var(--el-bg-color);
  border-radius: 8px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  align-self: start;
  position: sticky;
  top: 16px;
}
label {
  display: block;
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 10px;
}
.ear-row {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: space-between;
}
.ear-chip {
  font-size: 13px;
  overflow-wrap: anywhere;
  color: var(--el-color-primary);
}
.entry-fields {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.weight-label {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.destination-section {
  margin-top: 20px;
}
.destination-options {
  display: flex;
  gap: 6px;
  margin-bottom: 18px;
  button {
    flex: 1;
    min-height: 38px;
  }
}
.inout-station[data-mode='cut'] .destination-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.destination-options button,
.recent-destinations button {
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  border-radius: 6px;
  padding: 7px 10px;
  cursor: pointer;
}
.destination-select {
  width: 100%;
}
.recent-destinations {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  font-size: 12px;
}
.panel-actions {
  margin-top: auto;
  .under-demand {
    margin: 8px 0;
    color: var(--el-color-danger);
    font-size: 14px;
  }
  .submit-button {
    width: 100%;
    height: 46px;
    font-size: 17px;
  }
}
button:disabled {
  cursor: not-allowed;
}
@media (max-width: 1000px) {
  .inout-station {
    grid-template-columns: minmax(0, 1fr) 320px;
    padding: 10px;
    gap: 10px;
  }
  .station-panel {
    padding: 12px;
  }
}
@media (max-width: 700px) {
  .inout-station {
    grid-template-columns: minmax(0, 1fr);
  }
  .station-panel {
    position: static;
  }
}
</style>
