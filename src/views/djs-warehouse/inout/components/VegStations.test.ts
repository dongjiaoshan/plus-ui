/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const api = vi.hoisted(() => ({
  getVegCrops: vi.fn(),
  getPickActivityCrops: vi.fn(),
  submitPickActivitySale: vi.fn(),
  submitVegInActivity: vi.fn(),
  getVegPlots: vi.fn(),
  getVegInOptions: vi.fn(),
  submitVegIn: vi.fn(),
  finishVegIn: vi.fn(),
  getVegOutProducts: vi.fn(),
  getVegOutStocks: vi.fn(),
  getVegRecentOutDests: vi.fn(),
  submitVegOut: vi.fn(),
  finishVegOut: vi.fn()
}));
const message = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn() }));
const messageBox = vi.hoisted(() => ({ confirm: vi.fn() }));
vi.mock('@/api/djs-warehouse/inoutVeg', () => api);
const tareApi = vi.hoisted(() => ({ listTareOptions: vi.fn() }));
const weighing = vi.hoisted(() => ({ confirmWeighing: vi.fn() }));
vi.mock('@/api/djs-warehouse/tareSpec', () => tareApi);
vi.mock('../../production/packEntry/components/confirmWeighing', () => weighing);
vi.mock('@/api/system/dict/data', () => ({
  getDicts: () =>
    Promise.resolve({
      data: [
        { dictValue: 'kitchen', dictLabel: '厨房' },
        { dictValue: 'mine', dictLabel: '矿山' },
        { dictValue: 'feed', dictLabel: '猪只饲料' }
      ]
    })
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key.split('.').pop() }) }));
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: message,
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
import VegInStation from './VegInStation.vue';
import VegOutStation from './VegOutStation.vue';
import PickActivityIn from '../pickActivityIn/index.vue';
import { cardPageLayout, chunkPages, defaultProductId, isValidWeight, toCustomPercent } from './vegStation';

const stubs = {
  ElButton: { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
  ElSelect: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<select class="out-dest" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>'
  },
  ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
  ElInput: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input class="custom-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
  },
  ElAlert: { props: ['title'], template: '<p class="load-error">{{ title }}</p>' },
  ElEmpty: true,
  ElTag: { template: '<em class="tag"><slot /></em>' }
};
const global = { directives: { loading: {}, hasPermi: {} }, stubs };

const cropId = '9261008000000001';
const plotA = '9261008000000011';
const plotDone = '9261008000000012';
const product1 = '9261008000000021';
const product2 = '9261008000000022';
const team1 = '9261008000000031';
const team2 = '9261008000000032';

function buttonByText(wrapper: ReturnType<typeof mount>, selector: string, text: string) {
  const found = wrapper.findAll(selector).find((b) => b.text().includes(text));
  if (!found) throw new Error(`button ${text} not found in ${selector}`);
  return found;
}

describe('vegStation helpers', () => {
  it('uses narrow cards and no more than five rows for the available screen', () => {
    expect(cardPageLayout(1280, 600, 110)).toEqual({ columns: 5, rows: 5 });
    expect(cardPageLayout(810, 430, 110)).toEqual({ columns: 3, rows: 4 });
    // 差十几像素排不下一列 240 的卡时收窄卡片多排一列
    expect(cardPageLayout(980, 600, 110)).toEqual({ columns: 4, rows: 5 });
    // 卡被长名字撑高时按实测行高减行，不让下方区域被挤出首屏
    expect(cardPageLayout(810, 430, 143)).toEqual({ columns: 3, rows: 3 });
    expect(cardPageLayout(240, 40)).toEqual({ columns: 1, rows: 1 });
    expect(
      chunkPages(
        Array.from({ length: 26 }, (_, i) => i),
        25
      ).map((p) => p.length)
    ).toEqual([25, 1]);
  });
  it('accepts only custom percentages between 1 and 99', () => {
    expect(['0', '100', '12.5', 'a', ''].map(toCustomPercent)).toEqual([null, null, null, null, null]);
    expect(toCustomPercent('35')).toBe(35);
  });
  it('defaults to the first selectable product and validates weight precision', () => {
    expect(defaultProductId([{ productId: 'x', selectable: false }, { productId: 'y' }])).toBe('y');
    expect(defaultProductId([])).toBe('');
    expect([1.005, 0, -1, 1.0005].map(isValidWeight)).toEqual([true, false, false, false]);
  });
});

describe('采摘活动入库管理', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tareApi.listTareOptions.mockResolvedValue({ data: [] });
    api.getPickActivityCrops.mockResolvedValue({ data: [{ cropId, cropName: '黄瓜', saleWeight: '8.000' }] });
    api.submitPickActivitySale.mockResolvedValue({ data: '80' });
  });

  it('defaults to cumulative tare and sends the weight shown in confirmation despite a new scale reading', async () => {
    let confirm: (() => void) | undefined;
    weighing.confirmWeighing.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          confirm = resolve;
        })
    );
    const wrapper = mount(PickActivityIn, { global });
    await flushPromises();
    expect(wrapper.find('.crop-card').text()).toContain('todaySaleWeight8.000 kg');
    expect(wrapper.findAll('[role=tab]')[0].attributes('aria-selected')).toBe('true');
    expect(wrapper.find('.plot-card').exists()).toBe(false);
    await wrapper.find('.test-weight').setValue('5');
    const capture = wrapper.findAll('button').find((button) => button.text() === 'capture');
    if (!capture) throw new Error('tare button missing');
    await capture.trigger('click');
    await wrapper.find('.test-weight').setValue('11.002');
    await wrapper.find('.submit-button').trigger('click');
    expect(weighing.confirmWeighing).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'out',
        destination: 'saleDestination',
        gross: 11.002,
        tare: 5,
        net: 6.002
      })
    );
    await wrapper.find('.test-weight').setValue('14');
    expect(api.submitPickActivitySale).not.toHaveBeenCalled();
    confirm?.();
    await flushPromises();
    expect(api.submitPickActivitySale).toHaveBeenCalledExactlyOnceWith({
      cropId,
      weight: '6.002',
      grossWeight: '11.002',
      tareWeight: '5.000'
    });
    expect(api.getPickActivityCrops).toHaveBeenCalledTimes(2);
    expect(wrapper.find('.test-weight').element).toHaveProperty('value', '');
  });

  it('cancels without a sale request and enforces the sale button permission', async () => {
    weighing.confirmWeighing.mockRejectedValueOnce('cancel');
    const wrapper = mount(PickActivityIn, { global });
    await flushPromises();
    await wrapper.find('.test-weight').setValue('2.125');
    await wrapper.find('.submit-button').trigger('click');
    await flushPromises();
    expect(api.submitPickActivitySale).not.toHaveBeenCalled();
    expect(wrapper.find('.test-weight').element).toHaveProperty('value', '2.125');

    const readOnly = mount(PickActivityIn, {
      global: {
        ...global,
        directives: {
          ...global.directives,
          hasPermi: {
            mounted(el: HTMLElement, binding: { value: string[] }) {
              expect(binding.value).toEqual(['djs:warehouse:inout:pickActivity:sale']);
              el.remove();
            }
          }
        }
      }
    });
    await flushPromises();
    expect(readOnly.element.querySelector('.submit-button')).toBeNull();
  });
});

describe('row282 果蔬入库管理', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tareApi.listTareOptions.mockResolvedValue({ data: [] });
    weighing.confirmWeighing.mockResolvedValue('confirm');
    api.getVegCrops.mockResolvedValue({
      data: [
        { cropId, cropName: '黄瓜', expectedYield: '350', harvestWeight: '120' },
        { cropId: '9261008000000002', cropName: '茄子', expectedYield: '220', harvestWeight: '90' }
      ]
    });
    api.getVegPlots.mockResolvedValue({
      data: [
        {
          kind: 'ordinary',
          plantingRecordId: plotA,
          plotId: 'p1',
          plotCode: 'C-C1西-0-001',
          expectYield: '140',
          harvestWeight: '70',
          weighStatus: 'pending',
          processStatus: 'pending',
          products: [
            { productId: product1, productName: '黄瓜', selectable: true },
            { productId: product2, productName: '黄瓜苗', selectable: true }
          ]
        },
        {
          kind: 'ordinary',
          plantingRecordId: plotDone,
          plotId: 'p2',
          plotCode: 'C-C1东-0-002',
          weighStatus: 'done',
          processStatus: 'pending',
          products: []
        }
      ]
    });
    api.getVegInOptions.mockResolvedValue({
      data: {
        destinationName: '毛菜鲜品库',
        teams: [
          { teamId: team1, teamName: '一组' },
          { teamId: team2, teamName: '二组' }
        ]
      }
    });
    api.submitVegIn.mockResolvedValue({ data: '77' });
    api.finishVegIn.mockResolvedValue({ data: '77' });
    messageBox.confirm.mockResolvedValue('confirm');
  });

  it('shows pending plot cards and keeps the fixed fresh-veg destination out of the operation panel', async () => {
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    expect(wrapper.findAll('.crop-card').map((c) => c.text())).toEqual([expect.stringContaining('黄瓜'), expect.stringContaining('茄子')]);
    expect(wrapper.find('.crop-card').classes()).toContain('active');
    expect(wrapper.find('.crop-chip').text()).toContain('黄瓜');
    expect(api.getVegPlots).toHaveBeenCalledWith(cropId);
    const plots = wrapper.findAll('.plot-card');
    expect(plots).toHaveLength(1);
    expect(wrapper.findAll('.plot-card.done')).toHaveLength(0);
    const destination = wrapper.findAll('.info-section .option').filter((b) => b.text() === '毛菜鲜品库');
    expect(destination).toHaveLength(0);
    expect(wrapper.text()).not.toContain('蔬菜保鲜');
  });

  it('defaults the product, needs a team, and submits a harvest with the chosen percent', async () => {
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    await wrapper.findAll('.plot-card')[0].trigger('click');
    expect(wrapper.find('.selected-hint').text()).toContain('黄瓜');
    await wrapper.find('.test-weight').setValue('12.5');
    const submit = buttonByText(wrapper, '.submit-button', 'confirmIn');
    expect(submit.attributes('disabled')).toBeDefined();
    await buttonByText(wrapper, '.option', '一组').trigger('click');
    await buttonByText(wrapper, '.option', '80%').trigger('click');
    expect(submit.attributes('disabled')).toBeUndefined();
    await submit.trigger('click');
    await flushPromises();
    expect(api.submitVegIn).toHaveBeenCalledWith({
      plantingRecordId: plotA,
      productId: product1,
      weight: '12.500',
      grossWeight: '12.500',
      tareWeight: '0.000',
      teamIds: [team1],
      perfPercent: 80
    });
    expect(message.success).toHaveBeenCalledWith('vegInSaved');
  });

  it('weighs in the net weight and confirms with the product as the stock-in target', async () => {
    tareApi.listTareOptions.mockResolvedValue({ data: [{ id: 't1', specName: '菜筐', tareWeight: 1.2, selected: true }] });
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    expect(tareApi.listTareOptions).toHaveBeenCalledWith('veg_in');
    await wrapper.findAll('.plot-card')[0].trigger('click');
    await wrapper.find('.test-weight').setValue('12.5');
    await buttonByText(wrapper, '.option', '一组').trigger('click');
    await buttonByText(wrapper, '.submit-button', 'confirmIn').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'in',
        gross: 12.5,
        tare: 1.2,
        net: 11.3,
        destination: '黄瓜',
        extraRows: [
          { label: 'pickTeam', value: '一组' },
          { label: 'perfPercent', value: '100%' }
        ]
      })
    );
    expect(api.submitVegIn).toHaveBeenCalledWith(expect.objectContaining({ weight: '11.300', grossWeight: '12.500', tareWeight: '1.200' }));
  });

  it('sends an activity detail to the new endpoint and keeps a separate finish action when IDs are equal', async () => {
    const ordinary = { kind: 'ordinary', plantingRecordId: plotA, plotId: 'p1', plotCode: 'A1', weighStatus: 'pending' };
    const activity = {
      kind: 'activity',
      plantDetailId: plotA,
      plotId: 'p1',
      plotCode: 'A1',
      weighStatus: 'pending',
      products: [{ productId: product1, productName: '黄瓜' }]
    };
    api.getVegPlots.mockResolvedValue({ data: [ordinary, activity] });
    api.submitVegInActivity.mockResolvedValue({ data: '81' });
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    await wrapper.findAll('.plot-card')[1].trigger('click');
    expect(wrapper.findAll('.plot-card.active')).toHaveLength(1);
    expect(wrapper.find('.plot-card.active').text()).toContain('activityPlot');
    expect(wrapper.find('.finish-button').exists()).toBe(true);
    expect(wrapper.findAll('.plot-card')[0].classes('activity-plot')).toBe(false);
    expect(wrapper.findAll('.plot-card')[1].classes('activity-plot')).toBe(true);
    await wrapper.find('.test-weight').setValue('6.002');
    await buttonByText(wrapper, '.option', '一组').trigger('click');
    await buttonByText(wrapper, '.submit-button', 'confirmIn').trigger('click');
    await flushPromises();
    expect(api.submitVegInActivity).toHaveBeenCalledWith({
      plantDetailId: plotA,
      productId: product1,
      weight: '6.002',
      grossWeight: '6.002',
      tareWeight: '0.000',
      teamIds: [team1],
      perfPercent: 100
    });
    expect(api.submitVegIn).not.toHaveBeenCalled();
    expect(api.finishVegIn).not.toHaveBeenCalled();
    expect(wrapper.find('.plot-card.active').text()).toContain('activityPlot');
  });

  it('keeps completed activity plots selectable only for processing closure and sends the activity detail ID', async () => {
    const activity = {
      kind: 'activity',
      plantDetailId: plotA,
      plotId: 'p1',
      plotCode: 'A1',
      weighStatus: 'pending',
      harvestCompleted: true,
      products: [{ productId: product1, productName: '黄瓜' }]
    };
    api.getVegPlots.mockResolvedValue({ data: [activity] });
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    await wrapper.find('.plot-card').trigger('click');
    expect(wrapper.find('.plot-card').classes()).toContain('activity-plot');
    expect(wrapper.find('.plot-card').text()).toContain('activityHarvestCompleted');
    expect(wrapper.find('.plot-card').text()).not.toContain('activityPlot');
    expect(wrapper.find('fieldset').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.submit-button').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.finish-button').attributes('disabled')).toBeUndefined();
    await wrapper.find('.finish-button').trigger('click');
    await flushPromises();
    expect(api.finishVegIn).toHaveBeenCalledWith({ plantDetailId: plotA });
    expect(api.submitVegInActivity).not.toHaveBeenCalled();
  });

  it('shows the harvest-completed marker on ordinary plots while weighing stays available', async () => {
    api.getVegPlots.mockResolvedValue({
      data: [{ kind: 'ordinary', plantingRecordId: plotA, plotId: 'p1', plotCode: 'A1', weighStatus: 'pending', harvestCompleted: true }]
    });
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    await wrapper.find('.plot-card').trigger('click');
    expect(wrapper.find('.plot-card').text()).toContain('activityHarvestCompleted');
    expect(wrapper.find('.plot-card').classes()).not.toContain('activity-plot');
    expect(wrapper.find('fieldset').attributes('disabled')).toBeUndefined();
    expect(wrapper.find('.finish-button').attributes('disabled')).toBeUndefined();
  });

  it('opens a custom percent input that only accepts 1-99', async () => {
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    await wrapper.findAll('.plot-card')[0].trigger('click');
    await wrapper.find('.test-weight').setValue('3');
    await buttonByText(wrapper, '.option', '二组').trigger('click');
    expect(wrapper.find('.custom-input').exists()).toBe(false);
    await buttonByText(wrapper, '.option', 'custom').trigger('click');
    await wrapper.find('.custom-input').setValue('100');
    expect(wrapper.find('.field-error').exists()).toBe(true);
    expect(buttonByText(wrapper, '.submit-button', 'confirmIn').attributes('disabled')).toBeDefined();
    await wrapper.find('.custom-input').setValue('45');
    await buttonByText(wrapper, '.submit-button', 'confirmIn').trigger('click');
    await flushPromises();
    expect(api.submitVegIn).toHaveBeenCalledWith(expect.objectContaining({ perfPercent: 45, teamIds: [team2] }));
  });

  it('finish = 0 kg weigh-finish of the selected plot, refused while a weight is pending', async () => {
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    const finish = buttonByText(wrapper, '.finish-button', 'vegFinishIn');
    expect(finish.attributes('disabled')).toBeDefined();
    await wrapper.findAll('.plot-card')[0].trigger('click');
    await buttonByText(wrapper, '.option', '一组').trigger('click');
    await wrapper.find('.test-weight').setValue('2');
    await finish.trigger('click');
    expect(message.warning).toHaveBeenCalledWith('vegFinishHasWeight');
    expect(api.finishVegIn).not.toHaveBeenCalled();
    await wrapper.find('.test-weight').setValue('');
    await finish.trigger('click');
    await flushPromises();
    expect(messageBox.confirm).toHaveBeenCalled();
    expect(api.finishVegIn).toHaveBeenCalledWith({ plantingRecordId: plotA });
  });

  it.each([undefined, '0'])('row300 finishes with weight %s without a team or valid performance input', async (pendingWeight) => {
    const wrapper = mount(VegInStation, { global });
    await flushPromises();
    await wrapper.findAll('.plot-card')[0].trigger('click');
    if (pendingWeight !== undefined) await wrapper.find('.test-weight').setValue(pendingWeight);
    await buttonByText(wrapper, '.option', 'custom').trigger('click');
    await wrapper.find('.custom-input').setValue('0');

    await buttonByText(wrapper, '.finish-button', 'vegFinishIn').trigger('click');
    await flushPromises();

    expect(messageBox.confirm).toHaveBeenCalled();
    expect(api.finishVegIn).toHaveBeenCalledWith({ plantingRecordId: plotA });
    expect(api.submitVegIn).not.toHaveBeenCalled();
    expect(message.warning).not.toHaveBeenCalled();
    expect(message.success).toHaveBeenCalledWith('vegFinished');
  });
});

describe('row283 果蔬出库管理', () => {
  const productId = '9261008000000101';
  const fresh = '9261008000000201';
  const shelf = '9261008000000202';
  beforeEach(() => {
    vi.clearAllMocks();
    tareApi.listTareOptions.mockResolvedValue({ data: [] });
    weighing.confirmWeighing.mockResolvedValue('confirm');
    api.getVegOutProducts.mockResolvedValue({
      data: [
        { productId, productName: '大白菜', plotCount: 1, totalStock: '200' },
        { productId: '9261008000000102', productName: '西红柿', plotCount: 2, totalStock: '150' }
      ]
    });
    api.getVegOutStocks.mockResolvedValue({
      data: [
        {
          productId,
          plotId: 'p1',
          plotCode: 'A-A1西-0-001',
          locationId: fresh,
          locationName: '毛菜鲜品库',
          stockWeight: '120',
          stockIds: ['s1', 's2']
        },
        { productId, locationId: shelf, locationName: '蔬菜保鲜库', stockWeight: '80', stockIds: ['s3'] }
      ]
    });
    api.getVegRecentOutDests.mockResolvedValue({
      data: [
        { value: 'mine', label: '矿山', count: 5 },
        { value: 'retired', label: '旧值', count: 9 }
      ]
    });
    api.submitVegOut.mockResolvedValue({ data: null });
    api.finishVegOut.mockResolvedValue({ data: ['loss1'] });
    messageBox.confirm.mockResolvedValue('confirm');
  });

  it('lists products with plot count and total, and plot cards with location plus a no-plot card', async () => {
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    const cards = wrapper.findAll('.product-card');
    expect(cards[0].text()).toContain('大白菜');
    expect(cards[0].text()).toContain('1plotUnit');
    expect(cards[0].text()).toContain('200.000 kg');
    const stocks = wrapper.findAll('.stock-card');
    expect(stocks.map((s) => s.text())).toEqual([expect.stringContaining('A-A1西-0-001'), expect.stringContaining('noPlot')]);
    expect(stocks[1].text()).toContain('蔬菜保鲜库');
  });

  it('defaults to warehouse dispatch; a frequent destination syncs the select and submits', async () => {
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    expect(buttonByText(wrapper, '.destination-options .option', 'warehouseOut').classes()).toContain('active');
    expect(wrapper.findAll('.recent-destinations .option').map((b) => b.text())).toEqual(['矿山']);
    await wrapper.findAll('.stock-card')[0].trigger('click');
    await wrapper.find('.test-weight').setValue('10');
    const submit = buttonByText(wrapper, '.submit-button', 'confirmOut');
    expect(submit.attributes('disabled')).toBeDefined();
    await buttonByText(wrapper, '.recent-destinations .option', '矿山').trigger('click');
    expect((wrapper.find('.out-dest').element as HTMLSelectElement).value).toBe('mine');
    expect(buttonByText(wrapper, '.recent-destinations .option', '矿山').classes()).toContain('active');
    await submit.trigger('click');
    await flushPromises();
    expect(api.submitVegOut).toHaveBeenCalledWith({
      productId,
      stockIds: ['s1', 's2'],
      weight: '10.000',
      grossWeight: '10.000',
      tareWeight: '0.000',
      destination: 'warehouse',
      outDest: 'mine'
    });
    expect(message.success).toHaveBeenCalledWith('vegOutSaved');
  });

  it('pig feed hides the destination select and submits without an out destination', async () => {
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    await wrapper.findAll('.stock-card')[1].trigger('click');
    await buttonByText(wrapper, '.destination-options .option', 'pigFeed').trigger('click');
    expect(wrapper.find('.out-dest').exists()).toBe(false);
    await wrapper.find('.test-weight').setValue('3.5');
    await buttonByText(wrapper, '.submit-button', 'confirmOut').trigger('click');
    await flushPromises();
    expect(api.submitVegOut).toHaveBeenCalledWith({
      productId,
      stockIds: ['s3'],
      weight: '3.500',
      grossWeight: '3.500',
      tareWeight: '0.000',
      destination: 'feed'
    });
  });

  it('deducts the tare before the stock check and submit, and confirms as stock-out', async () => {
    tareApi.listTareOptions.mockResolvedValue({ data: [{ id: 't1', specName: '菜筐', tareWeight: 0.5, selected: true }] });
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    // V7-R63 now defaults to cumulative; this regression exercises the fixed specification branch.
    await wrapper.find('[role=tablist] [role=tab]:last-child').trigger('click');
    expect(tareApi.listTareOptions).toHaveBeenCalledWith('veg_out');
    await wrapper.findAll('.stock-card')[1].trigger('click');
    await buttonByText(wrapper, '.destination-options .option', 'pigFeed').trigger('click');
    await wrapper.find('.test-weight').setValue('80.5');
    expect(wrapper.find('.test-net').text()).toBe('net 80 | gross：80.500Kg，tareWeight：0.500Kg');
    expect(wrapper.find('.field-error').exists()).toBe(false);
    await buttonByText(wrapper, '.submit-button', 'confirmOut').trigger('click');
    await flushPromises();
    expect(weighing.confirmWeighing).toHaveBeenCalledWith({ direction: 'out', gross: 80.5, tare: 0.5, net: 80, destination: 'pigFeed' });
    expect(api.submitVegOut).toHaveBeenCalledWith({
      productId,
      stockIds: ['s3'],
      weight: '80.000',
      grossWeight: '80.500',
      tareWeight: '0.500',
      destination: 'feed'
    });
  });

  it('a cancelled confirmation does not dispatch', async () => {
    weighing.confirmWeighing.mockRejectedValueOnce('cancel');
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    await wrapper.findAll('.stock-card')[1].trigger('click');
    await buttonByText(wrapper, '.destination-options .option', 'pigFeed').trigger('click');
    await wrapper.find('.test-weight').setValue('3');
    await buttonByText(wrapper, '.submit-button', 'confirmOut').trigger('click');
    await flushPromises();
    expect(api.submitVegOut).not.toHaveBeenCalled();
  });

  it('blocks weights above the selected card stock', async () => {
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    await wrapper.findAll('.stock-card')[1].trigger('click');
    await buttonByText(wrapper, '.destination-options .option', 'pigFeed').trigger('click');
    await wrapper.find('.test-weight').setValue('80.001');
    expect(wrapper.find('.field-error').text()).toBe('overStock');
    expect(buttonByText(wrapper, '.submit-button', 'confirmOut').attributes('disabled')).toBeDefined();
  });

  it('requires a stock group before finishing dispatch', async () => {
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    expect(buttonByText(wrapper, '.finish-button', 'vegFinishOut').attributes('disabled')).toBeDefined();
  });

  it('confirms dispatch completion and sends only the selected product and stock group', async () => {
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    await wrapper.findAll('.stock-card')[0].trigger('click');
    await buttonByText(wrapper, '.finish-button', 'vegFinishOut').trigger('click');
    await flushPromises();
    expect(messageBox.confirm).toHaveBeenCalledWith('vegOutFinishConfirm', expect.stringContaining('大白菜'), expect.any(Object));
    expect(api.finishVegOut).toHaveBeenCalledWith({ productId, stockIds: ['s1', 's2'] });
    expect(wrapper.findAll('.stock-card.active')).toHaveLength(0);
    expect(api.submitVegOut).not.toHaveBeenCalled();
  });

  it('cancel leaves the selected stock and input unchanged without calling finish', async () => {
    messageBox.confirm.mockRejectedValueOnce('cancel');
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    await wrapper.findAll('.stock-card')[0].trigger('click');
    await wrapper.find('.test-weight').setValue('10');
    await buttonByText(wrapper, '.finish-button', 'vegFinishOut').trigger('click');
    await flushPromises();
    expect(api.finishVegOut).not.toHaveBeenCalled();
    expect(wrapper.findAll('.stock-card.active')).toHaveLength(1);
    expect((wrapper.find('.test-weight').element as HTMLInputElement).value).toBe('10');
  });

  it('a rejected finish preserves the input and selected stock for correction', async () => {
    api.finishVegOut.mockRejectedValueOnce(new Error('stock changed'));
    const wrapper = mount(VegOutStation, { global });
    await flushPromises();
    await wrapper.findAll('.stock-card')[0].trigger('click');
    await wrapper.find('.test-weight').setValue('10');
    await buttonByText(wrapper, '.recent-destinations .option', '矿山').trigger('click');
    await buttonByText(wrapper, '.finish-button', 'vegFinishOut').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.stock-card.active')).toHaveLength(1);
    expect((wrapper.find('.test-weight').element as HTMLInputElement).value).toBe('10');
    expect((wrapper.find('.out-dest').element as HTMLSelectElement).value).toBe('mine');
  });
});
