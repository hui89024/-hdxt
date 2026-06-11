import { defineStore } from 'pinia';
import { ref } from 'vue';
import { authApi } from '../api';

export const useUserStore = defineStore('user', () => {
  const token = ref(localStorage.getItem('token') || '');
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'));

  function setLogin(data) {
    token.value = data.token;
    user.value = data.user;
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
  }

  function logout() {
    token.value = '';
    user.value = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

  async function fetchMe() {
    try {
      const res = await authApi.me();
      if (res.code === 200) {
        user.value = res.data;
        localStorage.setItem('user', JSON.stringify(res.data));
      }
    } catch (e) {
      logout();
    }
  }

  const isAdmin = () => ['superadmin', 'admin'].includes(user.value?.role);
  const isJudge = () => user.value?.role === 'judge';

  return { token, user, setLogin, logout, fetchMe, isAdmin, isJudge };
});
