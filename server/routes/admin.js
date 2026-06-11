import { Router } from 'express';
import { query, run, insert } from '../db.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { deleteFile, extractKey } from '../storage.js';
import bcrypt from 'bcryptjs';

const router = Router();

// All admin routes require authentication
router.use(authMiddleware);

/*
 * 作品状态定义 (status):
 * 0 = 已提交/待初评
 * 1 = 初评中
 * 2 = 初评晋级
 * 3 = 初评淘汰
 * 4 = 复评中
 * 5 = 复评晋级
 * 6 = 复评淘汰
 * 7 = 终评中
 * 8 = 获奖
 *
 * 活动阶段 (current_stage):
 * 0 = 未开始
 * 1 = 初评
 * 2 = 复评
 * 3 = 终评
 * 4 = 已结束
 */

const STATUS_MAP = {
  0: '待初评', 1: '初评中', 2: '初评晋级', 3: '初评淘汰',
  4: '复评中', 5: '复评晋级', 6: '复评淘汰',
  7: '终评中', 8: '获奖'
};

// ===== Activity Config =====
router.get('/config', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const config = await query('SELECT * FROM activity_config LIMIT 1');
    res.json({ code: 200, data: config[0] || {} });
  } catch (e) {
    res.json({ code: 500, msg: '获取配置失败' });
  }
});

router.post('/config', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const fields = [
      'activity_name', 'organizer', 'start_time', 'end_time', 'description',
      'preliminary_ratio', 'semifinal_ratio', 'semifinal_based_on_total',
      'first_prize', 'second_prize', 'third_prize', 'excellent_prize', 'excellent_auto',
      'max_submissions_per_user', 'max_image_size_mb', 'submission_enabled',
      'ai_scoring_enabled', 'ai_scoring_stages', 'ai_base_url', 'ai_api_key', 'ai_model', 'ai_prompt'
    ];

    const sets = [];
    const values = [];
    let idx = 1;
    fields.forEach(f => {
      if (req.body[f] !== undefined) {
        sets.push(`${f} = $${idx++}`);
        values.push(req.body[f]);
      }
    });

    if (sets.length === 0) return res.json({ code: 400, msg: '没有更新内容' });

    await run(`UPDATE activity_config SET ${sets.join(', ')} WHERE id = 1`, values);
    res.json({ code: 200, msg: '配置已更新' });
  } catch (e) {
    console.error('Config update error:', e);
    res.json({ code: 500, msg: '更新配置失败' });
  }
});

// ===== Scoring Dimensions =====
router.get('/dimensions', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const dims = await query('SELECT * FROM scoring_dimensions ORDER BY stage, sort_order');
    res.json({ code: 200, data: dims });
  } catch (e) {
    res.json({ code: 500, msg: '获取评分维度失败' });
  }
});

router.post('/dimensions', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { name, maxScore, sortOrder, stage } = req.body;
    if (!name || maxScore === undefined) return res.json({ code: 400, msg: '请填写维度名称和满分值' });
    const id = await insert(
      'INSERT INTO scoring_dimensions (name, max_score, sort_order, stage) VALUES ($1, $2, $3, $4)',
      [name, maxScore, sortOrder || 0, stage || 0]
    );
    res.json({ code: 200, msg: '维度已添加', data: { id } });
  } catch (e) {
    console.error('Add dimension error:', e);
    res.json({ code: 500, msg: '添加维度失败' });
  }
});

router.put('/dimensions/:id', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { name, maxScore, sortOrder, stage } = req.body;
    const sets = [];
    const values = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); values.push(name); }
    if (maxScore !== undefined) { sets.push(`max_score = $${idx++}`); values.push(maxScore); }
    if (sortOrder !== undefined) { sets.push(`sort_order = $${idx++}`); values.push(sortOrder); }
    if (stage !== undefined) { sets.push(`stage = $${idx++}`); values.push(stage); }
    if (sets.length === 0) return res.json({ code: 400, msg: '没有更新内容' });
    values.push(req.params.id);
    await run(`UPDATE scoring_dimensions SET ${sets.join(', ')} WHERE id = $${idx}`, values);
    res.json({ code: 200, msg: '维度已更新' });
  } catch (e) {
    res.json({ code: 500, msg: '更新维度失败' });
  }
});

router.delete('/dimensions/:id', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    await run('DELETE FROM scoring_dimensions WHERE id = $1', [req.params.id]);
    res.json({ code: 200, msg: '维度已删除' });
  } catch (e) {
    res.json({ code: 500, msg: '删除维度失败' });
  }
});

router.post('/dimensions/sort', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) return res.json({ code: 400, msg: '参数错误' });
    for (const item of items) {
      await run('UPDATE scoring_dimensions SET sort_order = $1 WHERE id = $2', [item.sortOrder, item.id]);
    }
    res.json({ code: 200, msg: '排序已更新' });
  } catch (e) {
    res.json({ code: 500, msg: '排序失败' });
  }
});

// ===== User Management =====
router.get('/users', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { role } = req.query;
    let sql = 'SELECT id, username, name, role, judge_type, ai_scoring_enabled, ai_scoring_stages, created_at FROM users';
    const params = [];
    if (role) {
      sql += ' WHERE role = $1';
      params.push(role);
    }
    sql += ' ORDER BY id';
    const data = await query(sql, params);
    res.json({ code: 200, data });
  } catch (e) {
    res.json({ code: 500, msg: '获取用户列表失败' });
  }
});

router.post('/users', roleMiddleware('superadmin'), async (req, res) => {
  try {
    const { username, name, role, password, judgeType, aiScoringEnabled, aiScoringStages } = req.body;
    if (!username || !name || !role) return res.json({ code: 400, msg: '请填写完整信息' });

    const existing = await query('SELECT id FROM users WHERE username = $1', [username]);
    if (existing.length > 0) return res.json({ code: 400, msg: '用户名已存在' });

    const pwd = password || '123456';
    const hash = bcrypt.hashSync(pwd, 10);
    await run(
      'INSERT INTO users (username, password, name, role, judge_type, ai_scoring_enabled, ai_scoring_stages) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [username, hash, name, role, judgeType || 0, aiScoringEnabled || 0, aiScoringStages || '']
    );
    res.json({ code: 200, msg: '用户创建成功', data: { username, password: pwd } });
  } catch (e) {
    res.json({ code: 500, msg: '创建用户失败' });
  }
});

router.post('/users/batch', roleMiddleware('superadmin'), async (req, res) => {
  try {
    const { judges } = req.body;
    if (!Array.isArray(judges)) return res.json({ code: 400, msg: '参数格式错误' });

    const results = [];
    for (const j of judges) {
      const username = j.username || `judge_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
      const existing = await query('SELECT id FROM users WHERE username = $1', [username]);
      if (existing.length > 0) continue;

      const pwd = j.password || Math.random().toString(36).substr(2, 8);
      const hash = bcrypt.hashSync(pwd, 10);
      const judgeType = j.judgeType || 0;
      const aiScoringEnabled = j.aiScoringEnabled || 0;
      const aiScoringStages = j.aiScoringStages || '';
      await run(
        'INSERT INTO users (username, password, name, role, judge_type, ai_scoring_enabled, ai_scoring_stages) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [username, hash, j.name, 'judge', judgeType, aiScoringEnabled, aiScoringStages]
      );
      results.push({ name: j.name, username, password: pwd, judgeType, aiScoringEnabled, aiScoringStages });
    }
    res.json({ code: 200, msg: `成功创建 ${results.length} 个评委账号`, data: results });
  } catch (e) {
    res.json({ code: 500, msg: '批量创建失败' });
  }
});

router.delete('/users/:id', roleMiddleware('superadmin'), async (req, res) => {
  try {
    await run('DELETE FROM users WHERE id = $1 AND role != $2', [req.params.id, 'superadmin']);
    res.json({ code: 200, msg: '用户已删除' });
  } catch (e) {
    res.json({ code: 500, msg: '删除失败' });
  }
});

router.put('/users/:id', roleMiddleware('superadmin'), async (req, res) => {
  try {
    const { name, judgeType, password, aiScoringEnabled, aiScoringStages } = req.body;
    const sets = [];
    const values = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); values.push(name); }
    if (judgeType !== undefined) { sets.push(`judge_type = $${idx++}`); values.push(judgeType); }
    if (aiScoringEnabled !== undefined) { sets.push(`ai_scoring_enabled = $${idx++}`); values.push(aiScoringEnabled); }
    if (aiScoringStages !== undefined) { sets.push(`ai_scoring_stages = $${idx++}`); values.push(aiScoringStages); }
    if (password) {
      const hash = bcrypt.hashSync(password, 10);
      sets.push(`password = $${idx++}`);
      values.push(hash);
    }
    if (sets.length === 0) return res.json({ code: 400, msg: '没有更新内容' });
    values.push(req.params.id);
    await run(`UPDATE users SET ${sets.join(', ')} WHERE id = $${idx}`, values);
    res.json({ code: 200, msg: '用户信息已更新' });
  } catch (e) {
    res.json({ code: 500, msg: '更新失败' });
  }
});

// ===== Works Management =====
router.get('/works', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { status, workType, keyword, page = 1, pageSize = 20 } = req.query;
    let conditions = [];
    let params = [];
    let idx = 1;

    if (status !== undefined && status !== '') {
      conditions.push(`status = $${idx++}`);
      params.push(parseInt(status));
    }
    if (workType) {
      conditions.push(`work_type = $${idx++}`);
      params.push(parseInt(workType));
    }
    if (keyword) {
      conditions.push(`(work_name LIKE $${idx} OR authors LIKE $${idx} OR class_name LIKE $${idx} OR work_code LIKE $${idx})`);
      params.push(`%${keyword}%`);
      idx++;
    }

    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const totalResult = await query(`SELECT COUNT(*) as cnt FROM works ${where}`, params);
    const total = parseInt(totalResult[0].cnt);

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const works = await query(
      `SELECT * FROM works ${where} ORDER BY submit_time DESC LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, parseInt(pageSize), offset]
    );

    res.json({ code: 200, data: { list: works, total, page: parseInt(page), pageSize: parseInt(pageSize) } });
  } catch (e) {
    console.error('Works list error:', e);
    res.json({ code: 500, msg: '获取作品列表失败' });
  }
});

router.get('/works/:id', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const works = await query('SELECT * FROM works WHERE id = $1', [req.params.id]);
    if (works.length === 0) return res.json({ code: 404, msg: '作品不存在' });

    const work = works[0];
    const scores = await query(
      `SELECT s.*, u.name as judge_name FROM scores s JOIN users u ON s.judge_id = u.id WHERE s.work_id = $1 ORDER BY s.stage, s.create_time`,
      [work.id]
    );
    work.scores = scores;
    res.json({ code: 200, data: work });
  } catch (e) {
    res.json({ code: 500, msg: '获取作品详情失败' });
  }
});

router.put('/works/:id', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { authors, className, introduction } = req.body;
    const sets = [];
    const values = [];
    let idx = 1;
    if (authors !== undefined) { sets.push(`authors = $${idx++}`); values.push(authors); }
    if (className !== undefined) { sets.push(`class_name = $${idx++}`); values.push(className); }
    if (introduction !== undefined) { sets.push(`introduction = $${idx++}`); values.push(introduction); }

    if (sets.length === 0) return res.json({ code: 400, msg: '没有更新内容' });
    values.push(req.params.id);
    await run(`UPDATE works SET ${sets.join(', ')} WHERE id = $${idx}`, values);
    res.json({ code: 200, msg: '作品信息已更新' });
  } catch (e) {
    res.json({ code: 500, msg: '更新失败' });
  }
});

router.delete('/works/:id', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const works = await query('SELECT image_url FROM works WHERE id = $1', [req.params.id]);
    if (works.length > 0) {
      const key = extractKey(works[0].image_url);
      if (key) {
        try { await deleteFile(key); } catch (e) { console.warn('Failed to delete file from storage:', e.message); }
      }
    }
    await run('DELETE FROM works WHERE id = $1', [req.params.id]);
    res.json({ code: 200, msg: '作品已删除' });
  } catch (e) {
    res.json({ code: 500, msg: '删除失败' });
  }
});

// ===== Evaluation Stage Control =====
/*
 * current_stage 值定义:
 * 0 = 未开始
 * 1 = 初评进行中
 * 2 = 复评待开启
 * 3 = 复评进行中
 * 4 = 终评待开启
 * 5 = 终评进行中
 * 6 = 已结束
 */
router.post('/stage/start', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { stage } = req.body;
    const config = (await query('SELECT * FROM activity_config LIMIT 1'))[0];

    if (stage === 1) {
      if (config.current_stage !== 0) {
        return res.json({ code: 400, msg: '只有未开始状态才能开启初评' });
      }
      await run('UPDATE activity_config SET current_stage = 1 WHERE id = 1');
      await run("UPDATE works SET status = 1 WHERE status = 0");
      res.json({ code: 200, msg: '初评阶段已开启' });
    } else if (stage === 2) {
      if (config.current_stage !== 2) {
        return res.json({ code: 400, msg: '请先生成初评晋级名单' });
      }
      const prelimWorks = await query("SELECT COUNT(*) as cnt FROM works WHERE status = 2");
      if (parseInt(prelimWorks[0].cnt) === 0) {
        return res.json({ code: 400, msg: '没有初评晋级作品' });
      }
      await run('UPDATE activity_config SET current_stage = 3 WHERE id = 1');
      await run("UPDATE works SET status = 4 WHERE status = 2");
      res.json({ code: 200, msg: '复评阶段已开启' });
    } else if (stage === 3) {
      if (config.current_stage !== 4) {
        return res.json({ code: 400, msg: '请先生成复评晋级名单' });
      }
      const semiWorks = await query("SELECT COUNT(*) as cnt FROM works WHERE status = 5");
      if (parseInt(semiWorks[0].cnt) === 0) {
        return res.json({ code: 400, msg: '没有复评晋级作品' });
      }
      await run('UPDATE activity_config SET current_stage = 5 WHERE id = 1');
      await run("UPDATE works SET status = 7 WHERE status = 5");
      res.json({ code: 200, msg: '终评阶段已开启' });
    } else {
      res.json({ code: 400, msg: '无效的阶段' });
    }
  } catch (e) {
    console.error('Start stage error:', e);
    res.json({ code: 500, msg: '操作失败' });
  }
});

router.post('/stage/close', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { stage } = req.body;
    const config = (await query('SELECT * FROM activity_config LIMIT 1'))[0];

    if (stage !== config.current_stage) {
      return res.json({ code: 400, msg: '只能关闭当前阶段' });
    }

    res.json({ code: 200, msg: `${['', '初评', '复评', '终评'][stage]}阶段评分已截止` });
  } catch (e) {
    res.json({ code: 500, msg: '操作失败' });
  }
});

// Generate promotion list
router.post('/stage/promote', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { stage } = req.body;
    const config = (await query('SELECT * FROM activity_config LIMIT 1'))[0];

    if (stage === 1) {
      // 初评晋级：只能在初评进行中(currentStage=1)时生成
      if (config.current_stage !== 1) {
        return res.json({ code: 400, msg: '只能在初评进行中时生成初评晋级名单' });
      }
      const allWorks = await query("SELECT id, preliminary_score FROM works WHERE status = 1");
      if (allWorks.length === 0) {
        return res.json({ code: 400, msg: '当前没有处于初评中的作品' });
      }
      const promoteCount = Math.ceil(allWorks.length * config.preliminary_ratio);

      await run("UPDATE works SET status = 3 WHERE status = 1");
      const topWorks = await query(
        "SELECT id FROM works WHERE status = 3 ORDER BY preliminary_score DESC NULLS LAST, submit_time ASC LIMIT $1",
        [promoteCount]
      );
      if (topWorks.length > 0) {
        for (const w of topWorks) {
          await run("UPDATE works SET status = 2 WHERE id = $1", [w.id]);
        }
      }

      await run('UPDATE activity_config SET current_stage = 2 WHERE id = 1');
      res.json({ code: 200, msg: `初评晋级名单已生成，共 ${topWorks.length} 件作品晋级。请点击"开启复评"进入下一阶段。`, data: { promoteCount: topWorks.length } });

    } else if (stage === 2) {
      // 复评晋级：只能在复评进行中(currentStage=3)时生成
      if (config.current_stage !== 3) {
        return res.json({ code: 400, msg: '只能在复评进行中时生成复评晋级名单' });
      }
      const allWorks = await query("SELECT id FROM works WHERE status = 4");
      if (allWorks.length === 0) {
        return res.json({ code: 400, msg: '当前没有处于复评中的作品' });
      }
      const totalResult = await query("SELECT COUNT(*) as cnt FROM works");
      const totalWorks = parseInt(totalResult[0].cnt);
      const prelimResult = await query("SELECT COUNT(*) as cnt FROM works WHERE status = 2");
      const prelimCount = parseInt(prelimResult[0].cnt);
      const baseCount = config.semifinal_based_on_total ? totalWorks : prelimCount;
      const promoteCount = Math.ceil(baseCount * config.semifinal_ratio);

      await run("UPDATE works SET status = 6 WHERE status = 4");
      const topWorks = await query(
        "SELECT id FROM works WHERE status = 6 ORDER BY preliminary_score DESC NULLS LAST, semifinal_score DESC NULLS LAST, submit_time ASC LIMIT $1",
        [promoteCount]
      );
      if (topWorks.length > 0) {
        for (const w of topWorks) {
          await run("UPDATE works SET status = 5 WHERE id = $1", [w.id]);
        }
      }

      await run('UPDATE activity_config SET current_stage = 4 WHERE id = 1');
      res.json({ code: 200, msg: `复评晋级名单已生成，共 ${topWorks.length} 件作品晋级。请点击"开启终评"进入下一阶段。`, data: { promoteCount: topWorks.length } });

    } else if (stage === 3) {
      // 终评获奖：只能在终评进行中(currentStage=5)时生成
      if (config.current_stage !== 5) {
        return res.json({ code: 400, msg: '只能在终评进行中时生成获奖名单' });
      }
      // 按作品类型(剪纸/五谷)分别评选，每类获奖数量相同
      const finalists = await query("SELECT id, work_type FROM works WHERE status = 7 ORDER BY semifinal_score DESC NULLS LAST, final_score DESC NULLS LAST, submit_time ASC");
      if (finalists.length === 0) {
        return res.json({ code: 400, msg: '当前没有处于终评中的作品' });
      }

      // 按类型分组
      const byType = {};
      for (const f of finalists) {
        const t = f.work_type;
        if (!byType[t]) byType[t] = [];
        byType[t].push(f);
      }

      // 对每种类型分别分配奖项
      for (const type of Object.keys(byType)) {
        const list = byType[type];
        let idx = 0;

        for (let i = 0; i < Math.min(config.first_prize, list.length - idx); i++) {
          await run("UPDATE works SET status = 8, award = '一等奖' WHERE id = $1", [list[idx].id]);
          idx++;
        }
        for (let i = 0; i < Math.min(config.second_prize, list.length - idx); i++) {
          await run("UPDATE works SET status = 8, award = '二等奖' WHERE id = $1", [list[idx].id]);
          idx++;
        }
        for (let i = 0; i < Math.min(config.third_prize, list.length - idx); i++) {
          await run("UPDATE works SET status = 8, award = '三等奖' WHERE id = $1", [list[idx].id]);
          idx++;
        }
        if (config.excellent_auto) {
          for (let i = idx; i < list.length; i++) {
            await run("UPDATE works SET status = 8, award = '优秀奖' WHERE id = $1", [list[i].id]);
          }
        } else {
          for (let i = 0; i < Math.min(config.excellent_prize, list.length - idx); i++) {
            await run("UPDATE works SET status = 8, award = '优秀奖' WHERE id = $1", [list[idx].id]);
            idx++;
          }
          // 未获奖的终评作品标记为淘汰
          for (let i = idx; i < list.length; i++) {
            await run("UPDATE works SET status = 6 WHERE id = $1", [list[i].id]);
          }
        }
      }

      await run('UPDATE activity_config SET current_stage = 6 WHERE id = 1');
      res.json({ code: 200, msg: '获奖名单已生成，评选已结束！' });
    }
  } catch (e) {
    console.error('Promote error:', e);
    res.json({ code: 500, msg: '生成名单失败' });
  }
});

// ===== Scoring Progress =====
router.get('/scoring-progress', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const config = (await query('SELECT * FROM activity_config LIMIT 1'))[0];
    const cs = config.current_stage;

    // 只在评分阶段显示进度: 1=初评, 3=复评, 5=终评
    if (cs !== 1 && cs !== 3 && cs !== 5) {
      return res.json({ code: 200, data: [] });
    }

    // 映射 currentStage 到评选阶段号
    const stageMap = { 1: 1, 3: 2, 5: 3 };
    const stage = stageMap[cs];

    // 只显示对应阶段的评委
    const judgeTypeMap = { 1: 1, 2: 2, 3: 3 };
    const requiredType = judgeTypeMap[stage];
    const judges = await query("SELECT id, name, judge_type FROM users WHERE role = 'judge' AND judge_type = $1", [requiredType]);

    let totalWorks = 0;
    if (stage === 1) {
      const r = await query("SELECT COUNT(*) as cnt FROM works WHERE status = 1");
      totalWorks = parseInt(r[0].cnt);
    } else if (stage === 2) {
      const r = await query("SELECT COUNT(*) as cnt FROM works WHERE status = 4");
      totalWorks = parseInt(r[0].cnt);
    } else if (stage === 3) {
      const r = await query("SELECT COUNT(*) as cnt FROM works WHERE status = 7");
      totalWorks = parseInt(r[0].cnt);
    }

    const progress = await Promise.all(judges.map(async (j) => {
      const scoredResult = await query(
        "SELECT COUNT(*) as cnt FROM scores WHERE judge_id = $1 AND stage = $2",
        [j.id, stage]
      );
      const scored = parseInt(scoredResult[0].cnt);
      return {
        judgeId: j.id,
        judgeName: j.name,
        judgeType: j.judge_type,
        total: totalWorks,
        scored,
        progress: totalWorks > 0 ? Math.round(scored / totalWorks * 100) : 0
      };
    }));

    res.json({ code: 200, data: progress });
  } catch (e) {
    res.json({ code: 500, msg: '获取进度失败' });
  }
});

// ===== Statistics =====
router.get('/stats', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const totalResult = await query("SELECT COUNT(*) as cnt FROM works");
    const total = parseInt(totalResult[0].cnt);
    const jsResult = await query("SELECT COUNT(*) as cnt FROM works WHERE work_type = 1");
    const jsCount = parseInt(jsResult[0].cnt);
    const wgResult = await query("SELECT COUNT(*) as cnt FROM works WHERE work_type = 2");
    const wgCount = parseInt(wgResult[0].cnt);
    const config = (await query("SELECT * FROM activity_config LIMIT 1"))[0];

    const statusCounts = {};
    const statuses = [
      { key: 'pending', val: 0 },       // 待初评
      { key: 'prelimScoring', val: 1 },  // 初评中
      { key: 'prelimPromoted', val: 2 }, // 初评晋级
      { key: 'prelimOut', val: 3 },      // 初评淘汰
      { key: 'semiScoring', val: 4 },    // 复评中
      { key: 'semiPromoted', val: 5 },   // 复评晋级
      { key: 'semiOut', val: 6 },        // 复评淘汰
      { key: 'finalScoring', val: 7 },   // 终评中
      { key: 'awarded', val: 8 }         // 获奖
    ];
    for (const s of statuses) {
      const r = await query("SELECT COUNT(*) as cnt FROM works WHERE status = $1", [s.val]);
      statusCounts[s.key] = parseInt(r[0].cnt);
    }

    res.json({ code: 200, data: { total, jsCount, wgCount, currentStage: config.current_stage, statusCounts } });
  } catch (e) {
    res.json({ code: 500, msg: '获取统计失败' });
  }
});

// ===== Export =====
router.get('/export/works', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { status, workType, award } = req.query;
    let conditions = [];
    let params = [];
    let idx = 1;

    if (status !== undefined) { conditions.push(`status = $${idx++}`); params.push(parseInt(status)); }
    if (workType) { conditions.push(`work_type = $${idx++}`); params.push(parseInt(workType)); }
    if (award) { conditions.push(`award = $${idx++}`); params.push(award); }

    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const works = await query(`SELECT * FROM works ${where} ORDER BY final_score DESC, semifinal_score DESC, preliminary_score DESC`, params);

    const typeMap = { 1: '剪纸', 2: '五谷作画' };
    const statusMap = {
      0: '待初评', 1: '初评中', 2: '初评晋级', 3: '初评淘汰',
      4: '复评中', 5: '复评晋级', 6: '复评淘汰', 7: '终评中', 8: '获奖'
    };

    const exportData = works.map(w => ({
      作品编号: w.work_code,
      作品名称: w.work_name,
      作品类型: typeMap[w.work_type] || '未知',
      作者: w.authors,
      班级: w.class_name,
      作品简介: w.introduction,
      初评得分: w.preliminary_score || '-',
      复评得分: w.semifinal_score || '-',
      终评得分: w.final_score || '-',
      当前状态: statusMap[w.status] || '未知',
      奖项: w.award || '-',
      提交时间: w.submit_time
    }));

    res.json({ code: 200, data: exportData });
  } catch (e) {
    res.json({ code: 500, msg: '导出失败' });
  }
});

// Reset entire flow
router.post('/stage/reset', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const config = (await query('SELECT * FROM activity_config LIMIT 1'))[0];
    if (config.current_stage === 0) {
      return res.json({ code: 400, msg: '当前已是初始状态，无需重置' });
    }

    // Reset stage
    await run('UPDATE activity_config SET current_stage = 0 WHERE id = 1');
    // Reset all works to initial state
    await run("UPDATE works SET status = 0, award = NULL, preliminary_score = NULL, semifinal_score = NULL, final_score = NULL");
    // Clear all scores
    await run('DELETE FROM scores');
    // Clear stage judge assignments
    await run('DELETE FROM stage_judges');

    res.json({ code: 200, msg: '评选流程已重置，所有作品回到待初评状态，所有评分已清除' });
  } catch (e) {
    console.error('Reset stage error:', e);
    res.json({ code: 500, msg: '重置失败' });
  }
});

// Rollback to previous stage
router.post('/stage/rollback', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const config = (await query('SELECT * FROM activity_config LIMIT 1'))[0];
    const cs = config.current_stage;

    if (cs === 0) {
      return res.json({ code: 400, msg: '当前已是初始状态，无法回退' });
    }

    // Rollback logic based on current stage
    if (cs === 1) {
      // 初评进行中 → 回到未开始
      await run('UPDATE activity_config SET current_stage = 0 WHERE id = 1');
      await run("UPDATE works SET status = 0, preliminary_score = NULL WHERE status = 1");
      await run("DELETE FROM scores WHERE stage = 1");
      res.json({ code: 200, msg: '已回退到初始状态，初评阶段的评分已清除' });

    } else if (cs === 2) {
      // 初评结束(复评待开启) → 回到初评进行中（撤销晋级名单，保留评分）
      await run('UPDATE activity_config SET current_stage = 1 WHERE id = 1');
      await run("UPDATE works SET status = 1 WHERE status IN (2, 3)");
      res.json({ code: 200, msg: '已回退到初评阶段，初评晋级名单已撤销，评委可继续打分' });

    } else if (cs === 3) {
      // 复评进行中 → 回到初评结束(复评待开启)
      await run('UPDATE activity_config SET current_stage = 2 WHERE id = 1');
      await run("UPDATE works SET status = 2 WHERE status = 4");
      await run("UPDATE works SET semifinal_score = NULL");
      await run("DELETE FROM scores WHERE stage = 2");
      res.json({ code: 200, msg: '已回退到初评结束状态，复评阶段的评分已清除' });

    } else if (cs === 4) {
      // 复评结束(终评待开启) → 回到复评进行中（撤销晋级名单，保留评分）
      await run('UPDATE activity_config SET current_stage = 3 WHERE id = 1');
      await run("UPDATE works SET status = 4 WHERE status IN (5, 6)");
      res.json({ code: 200, msg: '已回退到复评阶段，复评晋级名单已撤销，评委可继续打分' });

    } else if (cs === 5) {
      // 终评进行中 → 回到复评结束(终评待开启)
      await run('UPDATE activity_config SET current_stage = 4 WHERE id = 1');
      await run("UPDATE works SET status = 5 WHERE status = 7");
      await run("UPDATE works SET final_score = NULL");
      await run("DELETE FROM scores WHERE stage = 3");
      res.json({ code: 200, msg: '已回退到复评结束状态，终评阶段的评分已清除' });

    } else if (cs === 6) {
      // 已结束 → 回到终评进行中（撤销获奖名单，保留评分）
      await run('UPDATE activity_config SET current_stage = 5 WHERE id = 1');
      await run("UPDATE works SET status = 7, award = NULL WHERE status = 8");
      // 未获奖的终评作品也回到终评中
      await run("UPDATE works SET status = 7 WHERE status = 6");
      res.json({ code: 200, msg: '已回退到终评阶段，获奖名单已撤销，评委可继续打分' });
    }

  } catch (e) {
    console.error('Rollback stage error:', e);
    res.json({ code: 500, msg: '回退失败' });
  }
});

// Batch promote/eliminate
router.post('/works/batch-status', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { ids, status } = req.body;
    if (!Array.isArray(ids) || status === undefined) {
      return res.json({ code: 400, msg: '参数错误' });
    }
    for (const id of ids) {
      await run('UPDATE works SET status = $1 WHERE id = $2', [status, id]);
    }
    res.json({ code: 200, msg: `已更新 ${ids.length} 件作品状态` });
  } catch (e) {
    res.json({ code: 500, msg: '操作失败' });
  }
});

// Recalculate scores
router.post('/recalculate-scores', roleMiddleware('superadmin', 'admin'), async (req, res) => {
  try {
    const { stage } = req.body;
    const works = await query('SELECT id FROM works');
    for (const w of works) {
      const scores = await query('SELECT AVG(score) as avg_score FROM scores WHERE work_id = $1 AND stage = $2', [w.id, stage]);
      const avgScore = parseFloat(scores[0]?.avg_score) || 0;
      const rounded = Math.round(avgScore * 10) / 10;

      if (stage === 1) await run('UPDATE works SET preliminary_score = $1 WHERE id = $2', [rounded, w.id]);
      else if (stage === 2) await run('UPDATE works SET semifinal_score = $1 WHERE id = $2', [rounded, w.id]);
      else if (stage === 3) await run('UPDATE works SET final_score = $1 WHERE id = $2', [rounded, w.id]);
    }
    res.json({ code: 200, msg: '分数已重新计算' });
  } catch (e) {
    res.json({ code: 500, msg: '计算失败' });
  }
});

export default router;
