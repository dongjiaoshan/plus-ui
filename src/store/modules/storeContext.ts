import { defineStore } from 'pinia';
import { useStorage } from '@vueuse/core';
import { ref } from 'vue';
import { listMyStores, type StoreOptionVO } from '@/api/djs-common/store';

/**
 * 门店上下文（STORE-PERM-001）。
 *
 * 门店域行级数据权限的前端载体：
 * - currentStoreId：当前选中门店 id（localStorage 持久，切页不重选）。
 * - myStores：当前登录人有权限的门店列表（绑定关系驱动）。
 * - 请求拦截器读取 currentStoreId 注入请求头 Current-Store-Id，后端按门店过滤。
 *
 * 退出登录时 reset() 清空（user store logout 调用）。
 */
export const useStoreContextStore = defineStore('storeContext', () => {
  const currentStoreId = useStorage<string>('djs-current-store-id', '', undefined, { flush: 'sync' });
  const myStores = ref<StoreOptionVO[]>([]);
  const loaded = ref(false);
  let pendingLoad: Promise<void> | null = null;
  let loadSeq = 0;

  /**
   * 加载当前登录人有权限的门店列表。
   * 若当前选中门店已不在新列表中（失效 / 解绑），默认选第一个；列表为空则清空选中。
   * 支持并发去重与按需强刷（跨板块重新进入门店域时刷新最新门店授权）。
   */
  const loadMyStores = async (force = false): Promise<void> => {
    if (!force && loaded.value) {
      return;
    }
    if (!force && pendingLoad) {
      return pendingLoad;
    }
    const seq = ++loadSeq;
    const task = (async () => {
      const res = await listMyStores();
      if (seq !== loadSeq) return;
      myStores.value = res.data ?? [];
      const exists = myStores.value.some((s) => String(s.id) === currentStoreId.value);
      if (!exists) {
        currentStoreId.value = myStores.value.length > 0 ? String(myStores.value[0].id) : '';
      }
      loaded.value = true;
    })();
    pendingLoad = task;
    try {
      await task;
    } finally {
      if (pendingLoad === task) {
        pendingLoad = null;
      }
    }
  };

  /** 切换当前门店。 */
  const setStore = (id: string): void => {
    currentStoreId.value = id;
  };

  /** 退出登录清空（避免下一个账号沿用上一个账号的门店上下文）。 */
  const reset = (): void => {
    loadSeq++;
    pendingLoad = null;
    loaded.value = false;
    currentStoreId.value = '';
    myStores.value = [];
  };

  return {
    currentStoreId,
    myStores,
    loaded,
    loadMyStores,
    setStore,
    reset
  };
});
