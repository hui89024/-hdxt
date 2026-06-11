import axios from 'axios';

const request = axios.create({
  baseURL: '/api',
  timeout: 180000
});

request.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

request.interceptors.response.use(
  res => res.data,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    if (err.response?.data) return err.response.data;
    return { code: err.response?.status || 500, msg: err.message || '请求失败' };
  }
);

// Auth
export const authApi = {
  login: (data) => request.post('/auth/login', data),
  me: () => request.get('/auth/me'),
  changePassword: (data) => request.post('/auth/change-password', data)
};

// Works
export const worksApi = {
  submit: (formData) => request.post('/works/submit', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  query: (params) => request.get('/works/query', { params }),
  publicResults: () => request.get('/works/public-results'),
  submitStatus: () => request.get('/works/submit-status')
};

// Admin
export const adminApi = {
  getConfig: () => request.get('/admin/config'),
  saveConfig: (data) => request.post('/admin/config', data),
  getUsers: (params) => request.get('/admin/users', { params }),
  createUser: (data) => request.post('/admin/users', data),
  batchCreateJudges: (data) => request.post('/admin/users/batch', data),
  deleteUser: (id) => request.delete(`/admin/users/${id}`),
  updateUser: (id, data) => request.put(`/admin/users/${id}`, data),
  getWorks: (params) => request.get('/admin/works', { params }),
  getWork: (id) => request.get(`/admin/works/${id}`),
  updateWork: (id, data) => request.put(`/admin/works/${id}`, data),
  deleteWork: (id) => request.delete(`/admin/works/${id}`),
  startStage: (data) => request.post('/admin/stage/start', data),
  closeStage: (data) => request.post('/admin/stage/close', data),
  promote: (data) => request.post('/admin/stage/promote', data),
  resetStage: () => request.post('/admin/stage/reset'),
  rollbackStage: () => request.post('/admin/stage/rollback'),
  scoringProgress: () => request.get('/admin/scoring-progress'),
  stats: () => request.get('/admin/stats'),
  exportWorks: (params) => request.get('/admin/export/works', { params }),
  batchStatus: (data) => request.post('/admin/works/batch-status', data),
  recalculateScores: (data) => request.post('/admin/recalculate-scores', data),
  // Scoring dimensions
  getDimensions: () => request.get('/admin/dimensions'),
  addDimension: (data) => request.post('/admin/dimensions', data),
  updateDimension: (id, data) => request.put(`/admin/dimensions/${id}`, data),
  deleteDimension: (id) => request.delete(`/admin/dimensions/${id}`),
  sortDimensions: (data) => request.post('/admin/dimensions/sort', data)
};

// Judge
export const judgeApi = {
  getWorks: () => request.get('/judge/works'),
  submitScore: (data) => request.post('/judge/score', data),
  aiScore: (data) => request.post('/judge/ai-score', data),
  batchAiScore: (data) => request.post('/judge/ai-score/batch', data),
  myScores: (params) => request.get('/judge/my-scores', { params }),
  scoringConfig: () => request.get('/judge/scoring-config')
};
