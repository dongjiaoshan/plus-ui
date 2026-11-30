import { to } from 'await-to-js';
import { getToken, removeToken, setToken } from '@/utils/auth';
import { login as loginApi, logout as logoutApi, getInfo as getUserInfo } from '@/api/login';
import { LoginData } from '@/api/types';
import defAva from '@/assets/images/profile.jpg';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { useStoreContextStore } from '@/store/modules/storeContext';

export const useUserStore = defineStore('user', () => {
  const token = ref(getToken());
  const name = ref('');
  const nickname = ref('');
  const userId = ref<string | number>('');
  const tenantId = ref<string>('');
  const avatar = ref('');
  const roles = ref<Array<string>>([]); // 用户角色编码集合 → 判断路由权限
  const permissions = ref<Array<string>>([]); // 用户权限编码集合 → 判断按钮权限

  /**
   * 登录
   * @param userInfo
   * @returns
   */
  const login = async (userInfo: LoginData): Promise<void> => {
    const [err, res] = await to(loginApi(userInfo));
    if (res) {
      const data = res.data;
      setToken(data.access_token);
      token.value = data.access_token;
      return Promise.resolve();
    }
    return Promise.reject(err);
  };

  // 获取用户信息
  const getInfo = async (): Promise<void> => {
    const [err, res] = await to(getUserInfo());
    if (res) {
      const data = res.data;
      const user = data.user;
      const profile = user.avatar == '' || user.avatar == null ? defAva : user.avatar;

      if (data.roles && data.roles.length > 0) {
        // 验证返回的roles是否是一个非空数组
        roles.value = data.roles;
        permissions.value = data.permissions;
      } else {
        roles.value = ['ROLE_DEFAULT'];
      }
      name.value = user.userName;
      nickname.value = user.nickName;
      avatar.value = profile;
      userId.value = user.userId;
      tenantId.value = user.tenantId;
      return Promise.resolve();
    }
    return Promise.reject(err);
  };

  // 只清本地登录信息，不调后端。会话已失效（登录过期 / token 无效）时用：后端退出接口拿失效 token 必然报错，
  // 若先等它成功再清，本地过期 token 永远清不掉，页面卡在报错进不了登录页。
  const clearSession = (): void => {
    token.value = '';
    roles.value = [];
    permissions.value = [];
    removeToken();
    // STORE-PERM-001：清空门店上下文，避免下一个账号沿用上一个账号的门店权限
    useStoreContextStore().reset();
  };

  // 注销：后端退出失败也清掉本地登录信息，错误照常抛给调用方
  const logout = async (): Promise<void> => {
    try {
      await logoutApi();
    } finally {
      clearSession();
    }
  };

  const setAvatar = (value: string) => {
    avatar.value = value;
  };

  return {
    name,
    userId,
    tenantId,
    token,
    nickname,
    avatar,
    roles,
    permissions,
    login,
    getInfo,
    logout,
    clearSession,
    setAvatar
  };
});
