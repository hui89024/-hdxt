import { Router } from 'express';
import { query, run } from '../db.js';
import { generateToken, authMiddleware } from '../middleware/auth.js';
import bcrypt from 'bcryptjs';

const router = Router();

// Login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.json({ code: 400, msg: '请输入用户名和密码' });
    }
    
    const users = await query('SELECT * FROM users WHERE username = $1', [username]);
    if (users.length === 0) {
      return res.json({ code: 400, msg: '用户名或密码错误' });
    }
    
    const user = users[0];
    let valid = false;
    if (user.password.startsWith('$2a$') || user.password.startsWith('$2b$')) {
      valid = bcrypt.compareSync(password, user.password);
    } else {
      valid = password === user.password;
    }
    
    if (!valid) {
      return res.json({ code: 400, msg: '用户名或密码错误' });
    }
    
    const token = generateToken(user);
    res.json({
      code: 200,
      msg: '登录成功',
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
          judge_type: user.judge_type || 0,
          ai_scoring_enabled: user.ai_scoring_enabled || 0,
          ai_scoring_stages: user.ai_scoring_stages || ''
        }
      }
    });
  } catch (e) {
    console.error('Login error:', e);
    res.json({ code: 500, msg: '登录失败' });
  }
});

// Get current user info
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const users = await query(
      'SELECT id, username, name, role, judge_type, ai_scoring_enabled, ai_scoring_stages FROM users WHERE id = $1',
      [req.user.id]
    );
    if (users.length === 0) {
      return res.json({ code: 404, msg: '用户不存在' });
    }
    res.json({ code: 200, data: users[0] });
  } catch (e) {
    res.json({ code: 500, msg: '获取用户信息失败' });
  }
});

// Change password
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const users = await query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (users.length === 0) return res.json({ code: 404, msg: '用户不存在' });
    
    const user = users[0];
    let valid = false;
    if (user.password.startsWith('$2a$') || user.password.startsWith('$2b$')) {
      valid = bcrypt.compareSync(oldPassword, user.password);
    } else {
      valid = oldPassword === user.password;
    }
    
    if (!valid) return res.json({ code: 400, msg: '原密码错误' });
    
    const hash = bcrypt.hashSync(newPassword, 10);
    await run('UPDATE users SET password = $1 WHERE id = $2', [hash, req.user.id]);
    res.json({ code: 200, msg: '密码修改成功' });
  } catch (e) {
    res.json({ code: 500, msg: '修改密码失败' });
  }
});

export default router;
