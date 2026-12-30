/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { CanceledError } from 'axios';
import { createPinia, setActivePinia } from 'pinia';
import type { CutBar, CutStoreDemandView, InoutProduct, RecentDestination } from '@/api/djs-warehouse/inout';
import enUS from '@/lang/warehouseInout/en_US';
import zhCN from '@/lang/warehouseInout/zh_CN';
import { useDictStore } from '@/store/modules/dict';

const api = vi.hoisted(() => ({
  getBurnPigs: vi.fn(),
  getBurnProducts: vi.fn(),
  getCutBars: vi.fn(),
  getCutProducts: vi.fn(),
  getShipStores: vi.fn(),
  getCutStoreDemands: vi.fn(),
  getRecentOutDests: vi.fn(),
  submitBurn: vi.fn(),
  submitCut: vi.fn(),
  checkBurnFinish: vi.fn(),
  checkCutFinish: vi.fn(),
  finishBurn: vi.fn(),
  finishCut: vi.fn()
}));
const messageBox = vi.hoisted(() => ({ confirm: vi.fn(), alert: vi.fn() }));
vi.mock('@/api/djs-warehouse/inout', () => api);
const tareApi = vi.hoisted(() => ({ listTareOptions: vi.fn() }));
const weighing = vi.hoisted(() => ({ confirmWeighing: vi.fn() }));
const dictApi = vi.hoisted(() => ({ getDicts: vi.fn() }));
vi.mock('@/api/djs-warehouse/tareSpec', () => tareApi);
vi.mock('../../production/packEntry/components/confirmWeighing', () => weighing);
vi.mock('@/api/system/dict/data', () => dictApi);
vi.mock('@/store/modules/user', () => ({ useUserStore: () => ({ userId: 'qa' }) }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key.split('.').pop() }) }));
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn() },
  ElMessageBox: messageBox
}));
vi.mock('../../production/packEntry/components/ScaleFillBar.vue', () => ({ default: { template: '<span />' } }));
vi.mock('../../production/packEntry/components/WeightNumpad.vue', () => ({
  default: {
    props: ['modelValue', 'displayValue', 'displayLabel', 'displayHint'],
    emits: ['update:modelValue'],
    template:
      '<div><input class="test-weight" :value="modelValue" @input="$emit(\'update:modelValue\', Number($event.target.value))" /><p v-if="displayLabel" class="test-net">{{ displayLabel }} {{ displayValue }} | {{ displayHint }}</p></div>'
  }
}));
import InoutStation from './InoutStation.vue';

const pigId = '9260928000000001';
const productId = '9260928000000002';
const storeId = '9260928000000003';
const whiteBar = { productId, productCode: 'HALF', productName: '白条', isWhiteBar: true, recordedCount: 0, maxCount: 1 };
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
function render(mode: 'burn' | 'cut' = 'burn') {
  return mount(InoutStation, {
    props: { mode },
    global: {
      directives: { loading: {}, hasPermi: {} },
      stubs: {
        ElButton: { props: ['disabled', 'loading'], template: '<button :disabled="disabled || loading" :data-loading="loading"><slot /></button>' },
        ElSelect: {
          props: ['modelValue', 'disabled'],
          emits: ['update:modelValue'],
          template: '<select :value="modelValue" :disabled="disabled" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>'
        },
        ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
        ElAlert: { props: ['title'], template: '<p class="load-error">{{ title }}</p>' },
        ElEmpty: true,
        ElImage: true
      }
    }
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  sessionStorage.clear();
  dictApi.getDicts.mockResolvedValue({ data: [{ dictValue: 'kitchen', dictLabel: '食堂' }] });
  api.getBurnPigs.mockResolvedValue({
    data: [{ id: pigId, barId: 'QA-PIG', earNo: 'QA-EAR', marketingTime: '2026-09-28 08:00:00', status: 'pending_singe' }]
  });
  api.getBurnProducts.mockResolvedValue({ data: [whiteBar] });
  api.getShipStores.mockResolvedValue({ data: [{ storeId, storeName: 'QA门店', copies: 2 }] });
  api.getCutStoreDemands.mockResolvedValue({ data: [] });
  api.getRecentOutDests.mockResolvedValue({ data: [{ value: 'kitchen', label: '食堂', count: 8 }] });
  api.submitBurn.mockResolvedValue({ data: { receiptId: '9260928000000004' } });
  api.checkBurnFinish.mockResolvedValue({ data: { confirmationRequired: false, message: '' } });
  api.checkCutFinish.mockResolvedValue({ data: { confirmationRequired: false, message: '' } });
  api.finishBurn.mockResolvedValue({ data: null });
  api.finishCut.mockResolvedValue({ data: null });
  messageBox.confirm.mockResolvedValue('confirm');
  messageBox.alert.mockResolvedValue('confirm');
  tareApi.listTareOptions.mockResolvedValue({ data: [] });
  weighing.confirmWeighing.mockResolvedValue('confirm');
});

afterEach(() => vi.restoreAllMocks());

describe('V7 tare and second confirmation', () => {
  it('keeps the cut API chronology and mixed-source ID order when rendering and refreshing', async () => {
    api.getCutBars.mockResolvedValue({
      data: [
        { cutRecordId: '140', barInfoId: '1', earNo: 'OLD-CUT', inTime: '2026-10-01 08:00:00', remainingWeight: 10 },
        { inhouseId: '150', barInfoId: '2', earNo: 'OLD-IN', inTime: '2026-10-01 08:00:00', remainingWeight: 10 },
        { cutRecordId: '160', barInfoId: '3', earNo: 'NEW-CUT', inTime: '2026-11-01 08:00:00', remainingWeight: 10 },
        { cutRecordId: '170', barInfoId: '4', earNo: 'UNKNOWN', remainingWeight: 10 }
      ]
    });
    api.getCutProducts.mockResolvedValue({ data: [] });
    const wrapper = render('cut');
    await flushPromises();
    const labels = () => wrapper.findAll('.source-label').map((card) => card.text());
    expect(labels()).toEqual(['OLD-CUT', 'OLD-IN', 'NEW-CUT', 'UNKNOWN']);
    await wrapper.find('.station-heading button').trigger('click');
    await flushPromises();
    expect(labels()).toEqual(['OLD-CUT', 'OLD-IN', 'NEW-CUT', 'UNKNOWN']);
    wrapper.unmount();
  });
  it('shows each half inbound timestamp above its independent operation timestamp, keeping API order', async () => {
    api.getCutBars.mockResolvedValue({
      data: [
        { inhouseId: '150', barInfoId: '1', productName: '右半扇', earNo: 'NEW', inTime: '2026-11-10 09:25:00', remainingWeight: 10 },
        {
          cutRecordId: '140',
          barInfoId: '2',
          productName: '左半扇',
          earNo: 'OLD',
          inTime: '2026-11-09 08:00:00',
          operateTime: '2026-11-10 10:00:00',
          remainingWeight: 10
        },
        { cutRecordId: '160', barInfoId: '3', earNo: 'UNKNOWN', remainingWeight: 10 }
      ]
    });
    api.getCutProducts.mockResolvedValue({ data: [] });
    const wrapper = render('cut');
    await flushPromises();
    const cards = wrapper.findAll('.source-card');
    expect(cards.map((card) => card.find('.source-label').text())).toEqual(['NEW', 'OLD', 'UNKNOWN']);
    expect(cards[0].find('.bar-in-time').text()).toBe('inTime：2026-11-10 09:25:00');
    expect(cards[0].find('.bar-operate-time').text()).toBe('operateTime：—');
    expect(cards[1].findAll('.bar-time').map((row) => row.text())).toEqual(['inTime：2026-11-09 08:00:00', 'operateTime：2026-11-10 10:00:00']);
    expect(cards[2].findAll('.bar-time').map((row) => row.text())).toEqual(['inTime：—', 'operateTime：—']);
    wrapper.unmount();
  });
  it('submits the net weight after tare and shows gross / tare / net / destination in the confirmation', async () => {
    tareApi.listTareOptions.mockResolvedValue({ data: [{ id: 't1', specName: '塑料筐', tareWeight: 1, selected: true }] });
    const wrapper = render();
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    expect(tareApi.listTareOptions).toHaveBeenCalledWith('pig_in');
    expect(wrapper.find('.tare-options button.active').text()).toContain('塑料筐');
    await wrapper.find('.test-weight').setValue('50');
    // 大框显示实重，按键改的仍是称重；小字给称重 / 去皮
    expect(wrapper.find('.test-net').text()).toBe('net 49 | gross：50.000Kg，tareWeight：1.000Kg');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing).toHaveBeenCalledWith({ direction: 'out', gross: 50, tare: 1, net: 49, destination: 'store：QA门店' });
    expect(api.submitBurn.mock.calls[0][0]).toMatchObject({
      weight: '49.000',
      grossWeight: '50.000',
      tareWeight: '1.000',
      destination: 'store',
      storeId
    });
    wrapper.unmount();
  });
  it('puts 不去皮 first and selects it when the page has no default spec', async () => {
    tareApi.listTareOptions.mockResolvedValue({ data: [{ id: 't1', specName: '塑料筐', tareWeight: 1, selected: false }] });
    const wrapper = render();
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    const buttons = wrapper.findAll('.tare-options button');
    expect(buttons[0].text()).toBe('none');
    expect(buttons[0].classes()).toContain('active');
    wrapper.unmount();
  });
  it('shows the pig receiving age on the card, and nothing when unknown', async () => {
    api.getBurnPigs.mockResolvedValue({
      data: [
        { id: pigId, barId: 'QA-PIG', earNo: 'QA-EAR', marketingTime: '2026-09-28 08:00:00', status: 'pending_singe', ageDays: 183 },
        { id: '9260928000000099', barId: 'QA-PIG2', earNo: 'QA-EAR2', marketingTime: '2026-09-27 08:00:00', status: 'pending_singe' }
      ]
    });
    const wrapper = render();
    await flushPromises();
    const cards = wrapper.findAll('.source-card');
    // 只显示「183天」，不带「日龄」二字（V7 第34行）
    expect(cards[0].find('.age-days').text()).toBe('183dayUnit');
    expect(cards[1].find('.age-days').exists()).toBe(false);
    wrapper.unmount();
  });
  it('keeps the over-age card style without warning when sending it to a store', async () => {
    api.getBurnPigs.mockResolvedValue({
      data: [
        { id: pigId, barId: 'QA-PIG', earNo: 'QA-EAR', marketingTime: '2026-09-28 08:00:00', status: 'pending_singe', ageDays: 366 },
        { id: '9260928000000099', barId: 'QA-PIG2', earNo: 'QA-EAR2', marketingTime: '2026-09-27 08:00:00', status: 'pending_singe', ageDays: 365 }
      ]
    });
    const wrapper = render();
    await flushPromises();
    const cards = wrapper.findAll('.source-card');
    expect(cards[0].classes()).toContain('over-age');
    expect(cards[1].classes()).not.toContain('over-age');
    // 选中的超龄卡同时带 over-age + active → 走共享 overAge.scss 的「超龄选中」样式（颜色由 E2E 断言）
    expect(cards[0].classes()).toEqual(expect.arrayContaining(['over-age', 'active']));
    await cards[1].trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.source-card')[0].classes()).not.toContain('active');
    expect(wrapper.findAll('.source-card')[0].classes()).toContain('over-age');
    await wrapper.findAll('.source-card')[0].trigger('click');
    await flushPromises();
    await wrapper.find('.test-weight').setValue('50');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing.mock.calls[0][0]).toMatchObject({ destination: 'store：QA门店' });
    expect(weighing.confirmWeighing.mock.calls[0][0].warning).toBeUndefined();
    wrapper.unmount();
  });
  it.each([0, 307, 365])('warns before sending a %i-day pig to a store and keeps the final confirmation', async (ageDays) => {
    api.getBurnPigs.mockResolvedValue({
      data: [{ id: pigId, barId: 'QA-PIG', earNo: 'QA-EAR', status: 'pending_singe', ageDays }]
    });
    const wrapper = render();
    await flushPromises();
    await wrapper.find('.test-weight').setValue('50');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing).toHaveBeenCalledWith(expect.objectContaining({ warning: 'underAgeStoreWarning', direction: 'out' }));
    expect(api.submitBurn).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
  it('renders receiving age for both unpicked and picked white-bar cards and omits missing ages', async () => {
    api.getCutBars.mockResolvedValue({
      data: [
        { barInfoId: pigId, inhouseId: '1', earNo: 'EAR-1', whiteBarNo: 'BAR-1', ageDays: 400, inWeight: 40, remainingWeight: 40 },
        { barInfoId: pigId, cutRecordId: '2', earNo: 'EAR-1', whiteBarNo: 'BAR-2', ageDays: 400, inWeight: 40, remainingWeight: 30 },
        { barInfoId: '3', inhouseId: '3', whiteBarNo: 'BAR-3', inWeight: 40, remainingWeight: 40 }
      ]
    });
    api.getCutProducts.mockResolvedValue({ data: [] });
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.findAll('.age-days').map((age) => age.text())).toEqual(['400dayUnit', '400dayUnit']);
    expect(wrapper.findAll('.source-card').filter((card) => card.classes().includes('over-age'))).toHaveLength(2);
    expect(wrapper.findAll('.source-card')[2].find('.age-days').exists()).toBe(false);
    wrapper.unmount();
  });
  it('does not warn about age when the pig goes to the white-bar store', async () => {
    api.getBurnPigs.mockResolvedValue({
      data: [{ id: pigId, barId: 'QA-PIG', earNo: 'QA-EAR', marketingTime: '2026-09-28 08:00:00', status: 'pending_singe', ageDays: 400 }]
    });
    api.getShipStores.mockResolvedValue({ data: [] });
    const wrapper = render();
    await flushPromises();
    await wrapper.find('.test-weight').setValue('50');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing.mock.calls[0][0].warning).toBeUndefined();
    wrapper.unmount();
  });
  it('choosing no tare submits the gross weight', async () => {
    tareApi.listTareOptions.mockResolvedValue({ data: [{ id: 't1', specName: '塑料筐', tareWeight: 1, selected: true }] });
    const wrapper = render();
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    await wrapper.findAll('.tare-options button')[0].trigger('click');
    await wrapper.find('.test-weight').setValue('50');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitBurn.mock.calls[0][0]).toMatchObject({ weight: '50.000', grossWeight: '50.000', tareWeight: '0.000' });
    expect(wrapper.find('.test-net').exists()).toBe(false);
    wrapper.unmount();
  });
  it('blocks submit when the tare leaves no net weight', async () => {
    tareApi.listTareOptions.mockResolvedValue({ data: [{ id: 't1', specName: '大筐', tareWeight: 5, selected: true }] });
    const wrapper = render();
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    await wrapper.find('.test-weight').setValue('5');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });
  it('says tare was not applied when the specs cannot be loaded, and still submits the gross weight', async () => {
    tareApi.listTareOptions.mockRejectedValue(new Error('boom'));
    const wrapper = render();
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    expect(wrapper.find('.tare-load-failed').text()).toBe('loadFailed');
    await wrapper.find('.test-weight').setValue('12');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitBurn.mock.calls[0][0]).toMatchObject({ weight: '12.000' });
    wrapper.unmount();
  });
  it('cancelling the confirmation posts nothing and keeps the weight', async () => {
    weighing.confirmWeighing.mockRejectedValueOnce('cancel');
    const wrapper = render();
    await flushPromises();
    await wrapper.find('.test-weight').setValue('32.125');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing).toHaveBeenCalledWith(expect.objectContaining({ direction: 'out', net: 32.125, tare: 0 }));
    expect(api.submitBurn).not.toHaveBeenCalled();
    expect((wrapper.find('.test-weight').element as HTMLInputElement).value).toBe('32.125');
    wrapper.unmount();
  });
  it('asks with the stock-in title when the product goes to the warehouse', async () => {
    api.getBurnProducts.mockResolvedValue({ data: [{ ...whiteBar, isWhiteBar: false, defaultLocationName: '猪肉鲜品库' }] });
    const wrapper = render();
    await flushPromises();
    await wrapper.find('.test-weight').setValue('20');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing).toHaveBeenCalledWith(expect.objectContaining({ direction: 'in', destination: '猪肉鲜品库' }));
    wrapper.unmount();
  });
});

describe('row266 cut store demand', () => {
  const productionProductId = '9260929000000005';
  function arrange() {
    api.getCutBars.mockResolvedValue({
      data: [{ barInfoId: pigId, cutRecordId: '9260929000000099', whiteBarNo: 'QA-HALF', inWeight: '40', remainingWeight: '40' }]
    });
    api.getCutProducts.mockResolvedValue({ data: [{ productId, productName: '通排' }] });
    api.getCutStoreDemands.mockResolvedValue({
      data: [
        {
          storeId,
          storeName: '二七滨江',
          productId: productionProductId,
          productName: '通排散装',
          productUnit: 'kg',
          demandQuantity: '15',
          minimumWeight: '15',
          measureWeight: null
        }
      ]
    });
    api.submitCut.mockResolvedValue({ data: { cutRecordId: '9260929000000099', receiptId: '9260929000000100' } });
  }
  it('puts store demand immediately after warehouse dispatch and submits the mapped production SKU with string IDs', async () => {
    arrange();
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.findAll('.destination-options button').map((x) => x.text())).toEqual(['warehouseOut', 'storeDemand', 'fresh', 'frozen']);
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    expect(wrapper.find('.store-demand-card').text()).toContain('二七滨江');
    expect(wrapper.find('.store-demand-card').text()).toContain('15 kg');
    await wrapper.find('.store-demand-card').trigger('click');
    await wrapper.find('.test-weight').setValue('15');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitCut).toHaveBeenCalledWith(
      expect.objectContaining({ productId, productionProductId, storeId, destination: 'store', weight: '15.000' })
    );
    expect(api.submitCut.mock.calls[0][0]).not.toHaveProperty('outDest');
    wrapper.unmount();
  });
  it('selects the only demand on load and on returning to the store destination', async () => {
    arrange();
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.find('.store-demand-card').attributes('aria-pressed')).toBe('true');
    await wrapper.find('.test-weight').setValue('15');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeUndefined();
    await wrapper.findAll('.destination-options button')[0].trigger('click');
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    expect(wrapper.find('.store-demand-card').attributes('aria-pressed')).toBe('true');
    wrapper.unmount();
  });
  it('requires an explicit choice for several demand cards and clears a previous single choice', async () => {
    arrange();
    const wrapper = render('cut');
    await flushPromises();
    const single = api.getCutStoreDemands.mock.results[0];
    const response = await single.value;
    api.getCutStoreDemands.mockResolvedValue({ data: [response.data[0], { ...response.data[0], storeId: 'other', storeName: '另一门店' }] });
    await wrapper.findAll('.destination-options button')[0].trigger('click');
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.store-demand-card').map((card) => card.attributes('aria-pressed'))).toEqual(['false', 'false']);
    await wrapper.find('.test-weight').setValue('15');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    await wrapper.findAll('.store-demand-card')[1].trigger('click');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
  });
  it('blocks underweight and cancels over-measure without posting', async () => {
    arrange();
    api.getCutStoreDemands.mockResolvedValue({
      data: [
        {
          storeId,
          storeName: '二七滨江',
          productId: productionProductId,
          productName: '通排散装',
          productUnit: 'kg',
          demandQuantity: '15',
          minimumWeight: '15',
          measureWeight: '15'
        }
      ]
    });
    const wrapper = render('cut');
    await flushPromises();
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    await wrapper.find('.store-demand-card').trigger('click');
    await wrapper.find('.test-weight').setValue('14.999');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    messageBox.confirm.mockRejectedValueOnce('cancel');
    await wrapper.find('.test-weight').setValue('15.451');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(messageBox.confirm).toHaveBeenCalledTimes(1);
    // 超计量告警被取消时，最终确认框根本不出现
    expect(weighing.confirmWeighing).not.toHaveBeenCalled();
    expect(api.submitCut).not.toHaveBeenCalled();
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(messageBox.confirm.mock.invocationCallOrder[1]).toBeLessThan(weighing.confirmWeighing.mock.invocationCallOrder[0]);
    expect(api.submitCut).toHaveBeenCalledWith(expect.objectContaining({ allowOverMeasure: true }));
    wrapper.unmount();
  });
  it('never queries or displays store demand without a selected material', async () => {
    arrange();
    api.getCutProducts.mockResolvedValue({ data: [] });
    const wrapper = render('cut');
    await flushPromises();
    expect(api.getCutStoreDemands).not.toHaveBeenCalled();
    expect(wrapper.find('.store-demand-card').exists()).toBe(false);
    wrapper.unmount();
  });

  it('discards a late store lookup when the material changes and allows lookup retry after a failure', async () => {
    arrange();
    api.getCutProducts.mockResolvedValue({
      data: [
        { productId, productName: '通排' },
        { productId: '9260929000000022', productName: '板油' }
      ]
    });
    const pending = deferred<{
      data: {
        storeId: string;
        storeName: string;
        productId: string;
        productName: string;
        productUnit: string;
        demandQuantity: string;
        minimumWeight: string;
      }[];
    }>();
    const wrapper = render('cut');
    await flushPromises();
    api.getCutStoreDemands.mockReturnValueOnce(pending.promise);
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await wrapper.findAll('.product-card')[1].trigger('click');
    await flushPromises();
    pending.resolve({
      data: [
        {
          storeId,
          storeName: '过期门店',
          productId: productionProductId,
          productName: '通排',
          productUnit: 'kg',
          demandQuantity: '15',
          minimumWeight: '15'
        }
      ]
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain('过期门店');
    api.getCutStoreDemands.mockRejectedValueOnce(new Error('需求查询失败'));
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    expect(wrapper.find('.load-error').text()).toContain('需求查询失败');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    expect(wrapper.find('.store-demand-card').text()).toContain('二七滨江');
    wrapper.unmount();
  });
});

describe('historical half-bar eligibility', () => {
  it('keeps a historical half read-only and selects the eligible right half', async () => {
    api.getBurnProducts.mockResolvedValue({
      data: [
        { ...whiteBar, productName: '半扇', canRecord: false },
        { ...whiteBar, productId: 'right', productName: '右半扇', canRecord: true }
      ]
    });
    const wrapper = render();
    await flushPromises();
    const cards = wrapper.findAll('.product-card');
    expect(cards[0].attributes('disabled')).toBeDefined();
    expect(cards[1].attributes('disabled')).toBeUndefined();
    expect(cards[1].attributes('aria-pressed')).toBe('true');
    await wrapper.find('.test-weight').setValue('25');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitBurn).toHaveBeenCalledWith(expect.objectContaining({ productId: 'right' }));
    wrapper.unmount();
  });
});

it('explains the raw material resale requirement for direct dispatch in both languages', () => {
  for (const key of ['preparationDemand', 'otherMaterialDemand'] as const) {
    expect(zhCN[key]).toContain('是否原材料外售');
    expect(zhCN[key]).not.toContain('待备料或处理');
    expect(enUS[key]).toMatch(/Raw Material Resale/i);
    expect(enUS[key]).not.toMatch(/Preparation or processing/i);
  }
  expect(zhCN.otherMaterialDemand).toContain('产品配置');
  expect(zhCN.otherMaterialDemand).not.toContain('商品配置');
});

describe('rows267-270 retest', () => {
  it('lets the right half be entered after the left half is recorded, with one entry per product', async () => {
    api.getBurnProducts.mockResolvedValue({
      data: [
        { ...whiteBar, productName: '左半扇', recordedCount: 1 },
        { ...whiteBar, productId: '9260928000000009', productName: '右半扇', recordedCount: 0 }
      ]
    });
    const wrapper = render();
    await flushPromises();
    const cards = wrapper.findAll('.product-card');
    expect(cards[0].attributes('disabled')).toBeDefined();
    expect(cards[1].attributes('disabled')).toBeUndefined();
    expect(cards[0].text()).toContain('1/1');
    expect(cards[1].text()).toContain('0/1');
    expect(wrapper.find('.destination-select option').text()).toBe('QA门店 (2headUnit)');
    wrapper.unmount();
  });

  it('shows 左半扇 / 右半扇 as colour-coded bold labels so the wrong half is not picked', async () => {
    api.getCutBars.mockResolvedValue({
      data: [
        { barInfoId: pigId, cutRecordId: '9260929000000081', productName: '左半扇', whiteBarNo: 'L' },
        { barInfoId: '9260929000000082', cutRecordId: '9260929000000082', productName: '右半扇', whiteBarNo: 'R' },
        { barInfoId: '9260929000000083', cutRecordId: '9260929000000083', productName: '半扇', whiteBarNo: 'N' }
      ]
    });
    api.getCutProducts.mockResolvedValue({ data: [{ productId, productName: '通排' }] });
    const wrapper = render('cut');
    await flushPromises();
    const names = wrapper.findAll('.bar-product-name');
    const byText = Object.fromEntries(names.map((n) => [n.text(), n.classes()]));
    expect(byText['左半扇']).toContain('bar-side-left');
    expect(byText['右半扇']).toContain('bar-side-right');
    expect(byText['半扇']).not.toContain('bar-side-left');
    expect(byText['半扇']).not.toContain('bar-side-right');
    wrapper.unmount();
  });
  it('automatically loads demand for a selected material and defaults to store only when demand exists', async () => {
    api.getCutBars.mockResolvedValue({ data: [{ barInfoId: pigId, cutRecordId: '9260929000000099', productName: '右半扇' }] });
    api.getCutProducts.mockResolvedValue({
      data: [
        { productId, productName: '通排', hasTodayDemand: true, todayRemainingDemandWeight: 3, hasNonDirectTodayDemand: true },
        { productId: '9260929000000022', productName: '板油' }
      ]
    });
    api.getCutStoreDemands.mockImplementation((id: string) =>
      Promise.resolve({
        data:
          id === productId
            ? [
                {
                  storeId,
                  storeName: '二七滨江',
                  productId: '9260929000000005',
                  productName: '通排',
                  productUnit: 'kg',
                  demandQuantity: '2',
                  minimumWeight: '2',
                  measureWeight: '2',
                  directSaleEligible: true,
                  materialDemandWeight: '2'
                },
                {
                  storeId: '9260929000000077',
                  storeName: '非直出门店',
                  productId: '9260929000000006',
                  productName: '通排加工品',
                  productUnit: '盒',
                  demandQuantity: '2',
                  minimumWeight: '0.5',
                  directSaleEligible: false,
                  materialDemandWeight: '1'
                }
              ]
            : []
      })
    );
    const wrapper = render('cut');
    await flushPromises();
    expect(api.getCutStoreDemands).toHaveBeenCalledWith(productId, expect.any(AbortSignal));
    expect(wrapper.find('.destination-options button.active').text()).toBe('storeDemand');
    expect(wrapper.find('.product-demand-weight').text()).toBe('3.000 kg');
    expect(wrapper.findAll('.store-demand-card')).toHaveLength(2);
    const preparation = wrapper.findAll('.store-demand-card')[1];
    expect(preparation.text()).toContain('非直出门店');
    expect(preparation.text()).toContain('materialDemandWeight：1.000 kg');
    expect(preparation.text()).toContain('preparationDemand');
    expect(preparation.attributes('disabled')).toBeDefined();
    expect(wrapper.find('.store-demand-card').attributes('aria-pressed')).toBe('true');
    expect(wrapper.find('.store-demand-hint').text()).toBe('otherMaterialDemand');
    expect(wrapper.find('.source-card').text()).toContain('右半扇');
    await wrapper.find('.store-demand-card').trigger('click');
    await wrapper.find('.test-weight').setValue('1.999');
    expect(wrapper.find('.under-demand').text()).toBe('underDemand');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    await wrapper.findAll('.product-card')[1].trigger('click');
    await flushPromises();
    expect(wrapper.find('.destination-options button.active').text()).toBe('warehouseOut');
    expect(wrapper.find('.store-demand-card').exists()).toBe(false);
    wrapper.unmount();
  });
  it('displays each raw material’s today demand in kg, fulfilled or unknown, independent of the selected product', async () => {
    api.getCutBars.mockResolvedValue({ data: [{ barInfoId: pigId, cutRecordId: '9260929000000099' }] });
    api.getCutProducts.mockResolvedValue({
      data: [
        { productId, productName: '通排', hasTodayDemand: true, todayRemainingDemandWeight: '2.375', hasNonDirectTodayDemand: true },
        { productId: '9260929000000022', productName: '板油', hasTodayDemand: true, todayRemainingDemandWeight: 0 },
        { productId: '9260929000000023', productName: '里脊肉', hasTodayDemand: true, todayRemainingDemandWeight: null },
        { productId: '9260929000000024', productName: '筒骨', hasTodayDemand: false, todayRemainingDemandWeight: 0 }
      ]
    });
    api.getCutStoreDemands.mockImplementation((id: string) =>
      Promise.resolve({
        data:
          id === productId
            ? [
                {
                  storeId,
                  storeName: '二七滨江',
                  productId: '9260929000000005',
                  productName: '通排生产品',
                  productUnit: 'kg',
                  demandQuantity: '2.375',
                  minimumWeight: '2.375',
                  materialDemandWeight: '2.375',
                  directSaleEligible: false
                }
              ]
            : []
      })
    );
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.findAll('.product-demand').map((label) => label.text())).toEqual(['storeDemand：2.375 kg', 'demandSatisfied', 'demandUnknown']);
    expect(wrapper.find('.product-demand-weight').text()).toBe('2.375 kg');
    expect(wrapper.findAll('.product-card')[3].find('.product-demand').exists()).toBe(false);
    expect(wrapper.find('.destination-options button.active').text()).toBe('storeDemand');
    expect(wrapper.find('.store-demand-card').text()).toContain('二七滨江');
    expect(wrapper.find('.store-demand-card').text()).toContain('materialDemandWeight：2.375 kg');
    expect(wrapper.find('.store-demand-card').text()).toContain('preparationDemand');
    expect(wrapper.find('.store-demand-card').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.store-demand-hint').text()).toBe('otherMaterialDemand');
    await wrapper.find('.test-weight').setValue('2.375');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    expect(api.submitCut).not.toHaveBeenCalled();
    await wrapper.findAll('.destination-options button')[0].trigger('click');
    expect(wrapper.find('.destination-options button.active').text()).toBe('warehouseOut');
    await wrapper.findAll('.product-card')[1].trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.product-demand').map((label) => label.text())).toEqual(['storeDemand：2.375 kg', 'demandSatisfied', 'demandUnknown']);
    wrapper.unmount();
  });
  it.each([
    { fulfilled: true, label: 'demandSatisfied' },
    { fulfilled: false, label: undefined }
  ])('refreshes an outdated positive raw-material card when no open store demand remains ($fulfilled)', async ({ fulfilled, label }) => {
    const materialId = '9260929000000022';
    api.getCutBars.mockResolvedValue({ data: [{ barInfoId: pigId, cutRecordId: '9260929000000099' }] });
    api.getCutProducts.mockResolvedValue({
      data: [
        { productId, productName: '通排' },
        { productId: materialId, productName: '板油', hasTodayDemand: true, todayRemainingDemandWeight: 4, hasNonDirectTodayDemand: true }
      ]
    });
    api.getCutStoreDemands.mockImplementation((id: string) =>
      Promise.resolve({
        data: { hasTodayDemand: id === materialId && fulfilled, todayRemainingDemandWeight: 0, hasNonDirectTodayDemand: false, demands: [] }
      })
    );
    const wrapper = render('cut');
    await flushPromises();
    const materialCard = wrapper.findAll('.product-card')[1];
    expect(materialCard.find('.product-demand-weight').text()).toBe('4.000 kg');
    await materialCard.trigger('click');
    await flushPromises();
    const demandLabel = materialCard.find('.product-demand');
    expect(demandLabel.exists() ? demandLabel.text() : undefined).toBe(label);
    expect(wrapper.find('.destination-options button.active').text()).toBe('warehouseOut');
    await wrapper.findAll('.destination-options button')[1].trigger('click');
    await flushPromises();
    expect(wrapper.find('.store-demand-hint').exists()).toBe(false);
    expect(wrapper.find('.store-demands').text()).toBe('noStoreDemand');
    wrapper.unmount();
  });
});

describe('completion confirmation', () => {
  const cutRecordId = '9260928000000099';
  function arrange(mode: 'burn' | 'cut', abnormal = false) {
    const check = mode === 'burn' ? api.checkBurnFinish : api.checkCutFinish;
    const finish = mode === 'burn' ? api.finishBurn : api.finishCut;
    const message = mode === 'burn' ? '当前白条重量有误，请联系管理员处理。' : '请确认白条是否已分割完成。';
    check.mockResolvedValue({ data: { confirmationRequired: abnormal, message: abnormal ? message : '' } });
    api.getCutBars.mockResolvedValue({ data: [{ barInfoId: pigId, cutRecordId, whiteBarNo: 'QA-HALF', inWeight: '40', remainingWeight: '35' }] });
    api.getCutProducts.mockResolvedValue({ data: [] });
    return { check, finish, message, id: mode === 'burn' ? pigId : cutRecordId };
  }

  it.each(['burn', 'cut'] as const)('sends no override when %s meets the server rule', async (mode) => {
    const { check, finish, id } = arrange(mode);
    const wrapper = render(mode);
    await flushPromises();
    await wrapper.find('.finish-button').trigger('click');
    await flushPromises();
    expect(check).toHaveBeenCalledWith(id);
    expect(finish).toHaveBeenCalledExactlyOnceWith(id, false);
    expect(messageBox.confirm).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it.each(['cut'] as const)('does not finish %s when the weight warning is cancelled', async (mode) => {
    const { finish, message } = arrange(mode, true);
    messageBox.confirm.mockRejectedValueOnce('cancel');
    const wrapper = render(mode);
    await flushPromises();
    await wrapper.find('.finish-button').trigger('click');
    await flushPromises();
    expect(messageBox.confirm).toHaveBeenCalledWith(message, expect.any(String), expect.objectContaining({ confirmButtonText: 'confirmAnyway' }));
    expect(finish).not.toHaveBeenCalled();
    expect(wrapper.find('.finish-button').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
  });

  it.each(['cut'] as const)('requires explicit confirmation and prevents duplicate %s completion while the warning is open', async (mode) => {
    const { finish, id, message } = arrange(mode, true);
    const dialog = deferred<'confirm'>();
    messageBox.confirm.mockReturnValueOnce(dialog.promise);
    const wrapper = render(mode);
    await flushPromises();
    await wrapper.find('.finish-button').trigger('click');
    await flushPromises();
    await wrapper.find('.finish-button').trigger('click');
    expect(messageBox.confirm).toHaveBeenCalledWith(message, expect.any(String), expect.any(Object));
    expect(messageBox.confirm).toHaveBeenCalledTimes(1);
    expect(finish).not.toHaveBeenCalled();
    dialog.resolve('confirm');
    await flushPromises();
    expect(finish).toHaveBeenCalledExactlyOnceWith(id, true);
    wrapper.unmount();
  });

  it('blocks low-yield burn with alert only even after acknowledgement', async () => {
    const { finish, message } = arrange('burn', true);
    const wrapper = render();
    await flushPromises();
    await wrapper.find('.finish-button').trigger('click');
    await flushPromises();
    expect(messageBox.alert).toHaveBeenCalledWith(message, expect.any(String), expect.any(Object));
    expect(messageBox.confirm).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('does not submit completion or show a success confirmation when the server precheck fails', async () => {
    const { check, finish } = arrange('burn');
    check.mockRejectedValueOnce(new Error('必须录入两片半扇'));
    const wrapper = render();
    await flushPromises();
    await wrapper.find('.finish-button').trigger('click');
    await flushPromises();
    expect(messageBox.confirm).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

describe('intake workstation interactions', () => {
  it('caps the combined half-bar count across different configured white-bar products', async () => {
    api.getBurnProducts.mockResolvedValue({
      data: [
        { ...whiteBar, recordedCount: 1 },
        { ...whiteBar, productId: '9260928000000009', productName: '另一白条产品', recordedCount: 1 }
      ]
    });
    const wrapper = render();
    await flushPromises();
    expect(wrapper.findAll('.product-card').every((card) => card.attributes('disabled') !== undefined)).toBe(true);
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    expect(api.getShipStores).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('keeps a list-load failure visible and leaves no previously selectable source', async () => {
    api.getBurnPigs.mockRejectedValueOnce(new Error('猪只列表加载失败'));
    const wrapper = render();
    await flushPromises();
    expect(wrapper.find('.load-error').text()).toContain('猪只列表加载失败');
    expect(wrapper.findAll('.source-card')).toHaveLength(0);
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('defaults a white bar to the first unmet store and submits string IDs with decimal kg exactly once', async () => {
    const pending = deferred<{ data: { receiptId: string } }>();
    api.submitBurn.mockReturnValue(pending.promise);
    const wrapper = render();
    await flushPromises();
    expect(wrapper.find('.ear-chip').text()).toBe('QA-EAR');
    expect(wrapper.find('.destination-select').element).toHaveProperty('value', storeId);
    expect(wrapper.find('.submit-button').text()).toBe('confirmOut');
    await wrapper.find('.test-weight').setValue('32.125');
    await wrapper.find('.submit-button').trigger('click');
    await wrapper.find('.submit-button').trigger('click');
    expect(api.submitBurn).toHaveBeenCalledTimes(1);
    expect(api.submitBurn.mock.calls[0][0]).toMatchObject({ barInfoId: pigId, productId, weight: '32.125', destination: 'store', storeId });
    expect(api.submitBurn.mock.calls[0][0].requestId).toHaveLength(36);
    pending.resolve({ data: { receiptId: '9260928000000004' } });
    await flushPromises();
    wrapper.unmount();
  });

  it('does not allow a late product response to overwrite the newly selected pig', async () => {
    const second = deferred<{ data: (typeof whiteBar)[] }>();
    api.getBurnPigs.mockResolvedValue({
      data: [
        { id: pigId, barId: 'A', marketingTime: '2026-09-28 10:00:00' },
        { id: 'B', barId: 'B', marketingTime: '2026-09-28 09:00:00' },
        { id: 'C', barId: 'C', marketingTime: '2026-09-28 08:00:00' }
      ]
    });
    api.getBurnProducts.mockImplementation((id: string) =>
      id === 'B' ? second.promise : Promise.resolve({ data: [{ ...whiteBar, productName: `产品-${id}` }] })
    );
    const wrapper = render();
    await flushPromises();
    await wrapper.findAll('.source-card')[1].trigger('click');
    await wrapper.findAll('.source-card')[2].trigger('click');
    await flushPromises();
    second.resolve({ data: [{ ...whiteBar, productName: '过期产品B' }] });
    await flushPromises();
    expect(wrapper.find('.ear-chip').text()).toBe('C');
    expect(api.getBurnProducts.mock.calls).toEqual([[pigId], ['B'], ['C']]);
    expect(api.getCutProducts).not.toHaveBeenCalled();
    expect(wrapper.find('.product-grid').text()).toContain('产品-C');
    expect(wrapper.find('.product-grid').text()).not.toContain('过期产品B');
    wrapper.unmount();
  });

  it('fails closed on demand lookup failure instead of treating it as no store demand', async () => {
    api.getShipStores.mockRejectedValue(new Error('门店需求加载失败'));
    const wrapper = render();
    await flushPromises();
    expect(wrapper.find('.load-error').text()).toContain('门店需求加载失败');
    await wrapper.find('.test-weight').setValue('20');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    expect(api.submitBurn).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('uses the returned cutting record for the next product, keeping frequent destinations synchronized', async () => {
    const cutRecordId = '9260928000000099';
    api.getCutBars
      .mockResolvedValueOnce({
        data: [{ barInfoId: pigId, inhouseId: '9260928000000088', whiteBarNo: 'QA-HALF', inWeight: '40', remainingWeight: '40' }]
      })
      .mockResolvedValue({ data: [{ barInfoId: pigId, cutRecordId, whiteBarNo: 'QA-HALF', inWeight: '40', remainingWeight: '35' }] });
    api.getCutProducts.mockResolvedValue({ data: [{ productId, productName: '通排' }] });
    api.submitCut.mockResolvedValue({ data: { cutRecordId, receiptId: '9260928000000100' } });
    const wrapper = render('cut');
    await flushPromises();
    await wrapper.find('.recent-destinations button').trigger('click');
    expect(wrapper.find('.destination-select').element).toHaveProperty('value', 'kitchen');
    await wrapper.find('.test-weight').setValue('5');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    await wrapper.find('.recent-destinations button').trigger('click');
    await wrapper.find('.test-weight').setValue('5');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    const first = api.submitCut.mock.calls[0][0];
    const next = api.submitCut.mock.calls[1][0];
    expect(first).toMatchObject({ inhouseId: '9260928000000088', destination: 'outbound', outDest: 'kitchen', weight: '5.000' });
    expect(next).toMatchObject({ cutRecordId, destination: 'outbound', outDest: 'kitchen', weight: '5.000' });
    expect(next).not.toHaveProperty('inhouseId');
    expect(api.getRecentOutDests).toHaveBeenCalledTimes(3);
    wrapper.unmount();
  });
});

describe('cut workstation refresh', () => {
  const bar: CutBar = { barInfoId: pigId, inhouseId: '41', whiteBarNo: 'QA-HALF', inWeight: '40', remainingWeight: '40' };
  const nextBar: CutBar = { ...bar, inhouseId: '42', whiteBarNo: 'QA-NEXT' };
  const material: InoutProduct = { productId, productCode: 'CUT', productName: '通排' };
  const secondMaterial: InoutProduct = { productId: '52', productCode: 'FAT', productName: '板油' };

  function demands(quantity: number): { data: CutStoreDemandView } {
    return {
      data: {
        hasTodayDemand: true,
        todayRemainingDemandWeight: quantity * 2,
        hasNonDirectTodayDemand: false,
        demands: [
          { storeId, storeName: 'QA门店', productId: '61', productName: '通排盒装', productUnit: '盒', demandQuantity: quantity, minimumWeight: 2 }
        ]
      }
    };
  }

  beforeEach(() => {
    api.getCutBars.mockResolvedValue({ data: [bar, nextBar] });
    api.getCutProducts.mockResolvedValue({ data: [material, secondMaterial] });
    api.getCutStoreDemands.mockResolvedValue(demands(2));
    api.submitCut.mockResolvedValue({ data: { cutRecordId: '71', receiptId: '81' } });
  });

  it('loads products and demands before the initial bars and auxiliaries finish', async () => {
    const bars = deferred<{ data: CutBar[] }>();
    const dict = deferred<{ data: { dictValue: string; dictLabel: string }[] }>();
    const recent = deferred<{ data: RecentDestination[] }>();
    api.getCutBars.mockReturnValueOnce(bars.promise);
    dictApi.getDicts.mockReturnValueOnce(dict.promise);
    api.getRecentOutDests.mockReturnValueOnce(recent.promise);
    const wrapper = render('cut');
    expect(api.getCutBars).toHaveBeenCalledTimes(1);
    expect(api.getCutProducts).toHaveBeenCalledTimes(1);
    expect(api.getRecentOutDests).toHaveBeenCalledTimes(1);
    await flushPromises();
    expect(wrapper.find('.source-card').exists()).toBe(false);
    expect(wrapper.find('.product-demand-weight').text()).toBe('4.000 kg');
    expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：2 盒');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    bars.resolve({ data: [bar] });
    await flushPromises();
    expect(wrapper.find('.ear-chip').text()).toBe('QA-HALF');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeUndefined();
    recent.resolve({ data: [] });
    dict.resolve({ data: [] });
    await flushPromises();
    wrapper.unmount();
  });

  it('keeps the material DOM and selection when switching bars and reloads only demands', async () => {
    const wrapper = render('cut');
    await flushPromises();
    await wrapper.findAll('.product-card')[1].trigger('click');
    await flushPromises();
    await wrapper.find('.test-weight').setValue('3');
    const cards = wrapper.findAll('.product-card').map((card) => card.element);
    api.getCutStoreDemands.mockResolvedValueOnce(demands(1));
    await wrapper.findAll('.source-card')[1].trigger('click');
    await flushPromises();
    expect(api.getCutProducts).toHaveBeenCalledTimes(1);
    expect(api.getCutStoreDemands).toHaveBeenCalledTimes(3);
    expect(api.getCutStoreDemands).toHaveBeenLastCalledWith(secondMaterial.productId, expect.any(AbortSignal));
    expect(wrapper.findAll('.product-card').every((card, index) => card.element === cards[index])).toBe(true);
    expect(wrapper.find('.product-card.active').text()).toContain('板油');
    expect(wrapper.find('.ear-chip').text()).toBe('QA-NEXT');
    expect(wrapper.find('.test-weight').element).toHaveProperty('value', '');
    expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：1 盒');
    wrapper.unmount();
  });

  it('updates demand after store dispatch while the old source is still locked, then selects the returned cut record', async () => {
    const bars = deferred<{ data: CutBar[] }>();
    const wrapper = render('cut');
    await flushPromises();
    const card = wrapper.find('.product-card').element;
    api.getCutBars.mockReturnValueOnce(bars.promise);
    api.getCutStoreDemands.mockResolvedValueOnce(demands(1));
    await wrapper.find('.test-weight').setValue('2');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitCut).toHaveBeenCalledTimes(1);
    expect(api.getCutProducts).toHaveBeenCalledTimes(2);
    expect(api.getRecentOutDests).toHaveBeenCalledTimes(1);
    expect(wrapper.find('.product-card').element).toBe(card);
    expect(wrapper.find('.product-demand-weight').text()).toBe('2.000 kg');
    expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：1 盒');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    bars.resolve({ data: [nextBar, { ...bar, inhouseId: undefined, cutRecordId: '71', whiteBarNo: 'QA-PICKED' }] });
    await flushPromises();
    expect(wrapper.find('.ear-chip').text()).toBe('QA-PICKED');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeUndefined();
    expect(wrapper.find('.submit-button').attributes('data-loading')).toBe('false');
    wrapper.unmount();
  });

  it('releases the submit spinner on bar timeout while keeping the updated demand and old source visible, then restores receipt cut record on retry', async () => {
    const bars = deferred<{ data: CutBar[] }>();
    const wrapper = render('cut');
    await flushPromises();
    api.getCutBars.mockReturnValueOnce(bars.promise);
    api.getCutStoreDemands.mockResolvedValueOnce(demands(1));
    await wrapper.find('.test-weight').setValue('2');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    bars.reject(new Error('白条请求超时'));
    await flushPromises();
    expect(wrapper.find('.load-error').text()).toBe('白条请求超时');
    expect(wrapper.find('.ear-chip').text()).toBe('QA-HALF');
    expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：1 盒');
    expect(wrapper.find('.submit-button').attributes('data-loading')).toBe('false');
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.station-heading button').attributes('disabled')).toBeUndefined();
    // Retry refresh when cut:71 is NOT the first bar: must keep cut:71 instead of falling back to sources[0]
    api.getCutBars.mockResolvedValueOnce({ data: [nextBar, { ...bar, inhouseId: undefined, cutRecordId: '71', whiteBarNo: 'QA-PICKED' }] });
    api.getCutStoreDemands.mockResolvedValueOnce(demands(1));
    await wrapper.find('.station-heading button').trigger('click');
    await flushPromises();
    expect(wrapper.find('.load-error').exists()).toBe(false);
    expect(wrapper.find('.ear-chip').text()).toBe('QA-PICKED');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
  });

  it('requires explicit re-selection on retry if receipt cut record vanished after bar timeout', async () => {
    const wrapper = render('cut');
    await flushPromises();
    api.getCutBars.mockRejectedValueOnce(new Error('白条请求超时'));
    api.getCutStoreDemands.mockResolvedValueOnce(demands(1));
    await wrapper.find('.test-weight').setValue('2');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    // Retry returns only another bar (cut:71 vanished): must NOT silently pick nextBar
    api.getCutBars.mockResolvedValueOnce({ data: [nextBar] });
    api.getCutStoreDemands.mockResolvedValueOnce(demands(1));
    await wrapper.find('.station-heading button').trigger('click');
    await flushPromises();
    expect(wrapper.find('.ear-chip').text()).toBe('—');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('keeps right-hand demand panel visible and locked when only store-demands fails during refresh', async () => {
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：2 盒');
    api.getCutStoreDemands.mockRejectedValueOnce(new Error('需求明细超时'));
    await wrapper.find('.station-heading button').trigger('click');
    await flushPromises();
    expect(wrapper.find('.load-error').text()).toBe('需求明细超时');
    expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：2 盒');
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    // Retrying refresh unlocks once demands succeed
    api.getCutStoreDemands.mockResolvedValueOnce(demands(2));
    await wrapper.find('.station-heading button').trigger('click');
    await flushPromises();
    expect(wrapper.find('.load-error').exists()).toBe(false);
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
  });

  it.each(['fresh', 'frozen'] as const)('does not refresh frequent destinations after a %s submission', async (destination) => {
    const wrapper = render('cut');
    await flushPromises();
    const option = wrapper.findAll('.destination-options button').find((button) => button.text() === destination);
    await option?.trigger('click');
    await wrapper.find('.test-weight').setValue('2');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitCut).toHaveBeenCalledWith(expect.objectContaining({ destination }));
    expect(api.getRecentOutDests).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it.each(['getCutBars', 'getCutProducts'] as const)(
    'retains existing sources, products and demands on %s failure and allows a retry',
    async (request) => {
      const wrapper = render('cut');
      await flushPromises();
      const source = wrapper.find('.source-card').element;
      const materialCard = wrapper.find('.product-card').element;
      api[request].mockRejectedValueOnce(new Error('刷新请求超时'));
      await wrapper.find('.station-heading button').trigger('click');
      await flushPromises();
      expect(wrapper.find('.load-error').text()).toBe('刷新请求超时');
      expect(wrapper.find('.source-card').element).toBe(source);
      expect(wrapper.find('.product-card').element).toBe(materialCard);
      expect(wrapper.find('.store-demand-card').text()).toContain('demandQuantity：2 盒');
      expect(wrapper.find('.entry-fields').attributes('disabled')).toBeDefined();
      await wrapper.find('.station-heading button').trigger('click');
      await flushPromises();
      expect(wrapper.find('.load-error').exists()).toBe(false);
      expect(wrapper.find('.entry-fields').attributes('disabled')).toBeUndefined();
      wrapper.unmount();
    }
  );

  it('retries the product list on source selection when the first list request failed', async () => {
    api.getCutProducts.mockRejectedValueOnce(new Error('产品加载失败'));
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.find('.product-card').exists()).toBe(false);
    expect(wrapper.find('.load-error').text()).toBe('产品加载失败');
    await wrapper.findAll('.source-card')[1].trigger('click');
    await flushPromises();
    expect(api.getCutProducts).toHaveBeenCalledTimes(2);
    expect(wrapper.find('.ear-chip').text()).toBe('QA-NEXT');
    expect(wrapper.find('.product-card').exists()).toBe(true);
    expect(wrapper.find('.load-error').exists()).toBe(false);
    wrapper.unmount();
  });

  it('aborts outdated demand requests without showing an error or unlocking a newer request', async () => {
    const pending = deferred<{ data: CutStoreDemandView }>();
    const next = deferred<{ data: CutStoreDemandView }>();
    const signals: AbortSignal[] = [];
    const abort = vi.fn(() => pending.reject(new CanceledError()));
    api.getCutStoreDemands
      .mockImplementationOnce((_id: string, signal: AbortSignal) => {
        signals.push(signal);
        signal.addEventListener('abort', abort, { once: true });
        return pending.promise;
      })
      .mockImplementationOnce((_id: string, signal: AbortSignal) => {
        signals.push(signal);
        return next.promise;
      });
    const wrapper = render('cut');
    await flushPromises();
    await wrapper.findAll('.product-card')[1].trigger('click');
    await flushPromises();
    expect(signals[0].aborted).toBe(true);
    expect(abort).toHaveBeenCalledTimes(1);
    expect(signals[1].aborted).toBe(false);
    expect(wrapper.find('.load-error').exists()).toBe(false);
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeDefined();
    wrapper.unmount();
    expect(signals[1].aborted).toBe(true);
    next.reject(new CanceledError());
    await flushPromises();
  });

  it('reuses cached destination labels without a dictionary request on mount or refresh', async () => {
    useDictStore().setDict('djs_stock_out_dest', [{ value: 'kitchen', label: '缓存食堂' }]);
    api.getCutStoreDemands.mockResolvedValue({ data: [] });
    const wrapper = render('cut');
    await flushPromises();
    expect(wrapper.find('.destination-select option').text()).toBe('缓存食堂');
    await wrapper.find('.station-heading button').trigger('click');
    await flushPromises();
    expect(dictApi.getDicts).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('shares a pending dictionary request between stations and writes through to Pinia', async () => {
    const pending = deferred<{ data: { dictValue: string; dictLabel: string }[] }>();
    dictApi.getDicts.mockReturnValueOnce(pending.promise);
    const first = render('cut');
    const second = render('burn');
    await flushPromises();
    expect(dictApi.getDicts).toHaveBeenCalledExactlyOnceWith('djs_stock_out_dest');
    pending.resolve({ data: [{ dictValue: 'kitchen', dictLabel: '食堂' }] });
    await flushPromises();
    expect(useDictStore().getDict('djs_stock_out_dest')).toMatchObject([{ value: 'kitchen', label: '食堂' }]);
    first.unmount();
    second.unmount();
  });

  it.each(['cut', 'burn'] as const)('keeps the %s main list usable when auxiliary requests fail', async (mode) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    dictApi.getDicts.mockRejectedValueOnce(new Error('字典加载失败'));
    api.getRecentOutDests.mockRejectedValueOnce(new Error('常用去向加载失败'));
    const wrapper = render(mode);
    await flushPromises();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(wrapper.find('.load-error').exists()).toBe(false);
    expect(wrapper.find('.source-card').exists()).toBe(true);
    expect(wrapper.find('.product-card').exists()).toBe(true);
    expect(wrapper.find('.entry-fields').attributes('disabled')).toBeUndefined();
    wrapper.unmount();
  });
});
