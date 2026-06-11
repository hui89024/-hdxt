import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  // Student pages
  { path: '/', name: 'Home', component: () => import('../views/student/HomePage.vue') },
  { path: '/submit', name: 'Submit', component: () => import('../views/student/SubmitWork.vue') },
  { path: '/query', name: 'Query', component: () => import('../views/student/QueryWork.vue') },
  { path: '/results', name: 'Results', component: () => import('../views/student/PublicResults.vue') },
  
  // Auth
  { path: '/login', name: 'Login', component: () => import('../views/LoginPage.vue') },
  
  // Admin pages
  { path: '/admin', name: 'AdminDashboard', component: () => import('../views/admin/Dashboard.vue'), meta: { requiresAuth: true, roles: ['superadmin', 'admin'] } },
  { path: '/admin/config', name: 'AdminConfig', component: () => import('../views/admin/ActivityConfig.vue'), meta: { requiresAuth: true, roles: ['superadmin', 'admin'] } },
  { path: '/admin/users', name: 'AdminUsers', component: () => import('../views/admin/UserManage.vue'), meta: { requiresAuth: true, roles: ['superadmin', 'admin'] } },
  { path: '/admin/works', name: 'AdminWorks', component: () => import('../views/admin/WorkManage.vue'), meta: { requiresAuth: true, roles: ['superadmin', 'admin'] } },
  { path: '/admin/stage', name: 'AdminStage', component: () => import('../views/admin/StageControl.vue'), meta: { requiresAuth: true, roles: ['superadmin', 'admin'] } },
  { path: '/admin/export', name: 'AdminExport', component: () => import('../views/admin/DataExport.vue'), meta: { requiresAuth: true, roles: ['superadmin', 'admin'] } },
  
  // Judge pages
  { path: '/judge', name: 'JudgeHome', component: () => import('../views/judge/JudgeHome.vue'), meta: { requiresAuth: true, roles: ['judge'] } },
  { path: '/judge/score/:id', name: 'JudgeScore', component: () => import('../views/judge/ScoreWork.vue'), meta: { requiresAuth: true, roles: ['judge'] } },
  { path: '/judge/records', name: 'JudgeRecords', component: () => import('../views/judge/ScoreRecords.vue'), meta: { requiresAuth: true, roles: ['judge'] } },
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  
  if (to.meta.requiresAuth) {
    if (!token) return next('/login');
    if (to.meta.roles && !to.meta.roles.includes(user?.role)) {
      return next('/');
    }
  }
  next();
});

export default router;
