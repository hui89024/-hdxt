import { Router } from 'express';
import { query, run, insert } from '../db.js';
import multer from 'multer';
import { uploadFile, deleteFile, extractKey } from '../storage.js';

const router = Router();

// Get submission status (public)
router.get('/submit-status', async (req, res) => {
  try {
    const config = await query('SELECT submission_enabled, max_image_size_mb FROM activity_config LIMIT 1');
    res.json({ code: 200, data: {
      enabled: config.length > 0 ? !!config[0].submission_enabled : true,
      maxImageSizeMb: config.length > 0 ? (config[0].max_image_size_mb || 5) : 5
    } });
  } catch (e) {
    res.json({ code: 200, data: { enabled: true, maxImageSizeMb: 5 } });
  }
});

// Multer config - store in memory for S3 upload
// Use a large default limit; actual size check happens in the route handler using DB config
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png'];
    const ext = '.' + file.originalname.split('.').pop().toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('仅支持 JPG/PNG 格式图片'));
  }
});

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
 */

// Generate work code
async function generateWorkCode(workType) {
  const year = new Date().getFullYear();
  const prefix = workType === 1 ? 'JS' : 'WG';
  const existing = await query(
    "SELECT work_code FROM works WHERE work_code LIKE $1 ORDER BY work_code DESC LIMIT 1",
    [`${prefix}-${year}-%`]
  );
  let nextNum = 1;
  if (existing.length > 0) {
    const lastCode = existing[0].work_code;
    const lastNum = parseInt(lastCode.split('-')[2]);
    nextNum = lastNum + 1;
  }
  return `${prefix}-${year}-${String(nextNum).padStart(4, '0')}`;
}

// Submit work
router.post('/submit', upload.single('image'), async (req, res) => {
  try {
    // Check if submission is enabled and get current stage
    const appConfig = await query('SELECT submission_enabled, current_stage, max_image_size_mb FROM activity_config LIMIT 1');
    if (appConfig.length > 0 && !appConfig[0].submission_enabled) {
      return res.json({ code: 400, msg: '作品提交暂未开放，请联系管理员' });
    }

    const { workName, workType, authors, className, introduction } = req.body;

    if (!workType || !authors || !className) {
      return res.json({ code: 400, msg: '请填写所有必填项' });
    }
    if (!req.file) {
      return res.json({ code: 400, msg: '请上传作品图片' });
    }

    // Dynamic image size check from config
    const maxImageSizeMb = appConfig.length > 0 ? (appConfig[0].max_image_size_mb || 5) : 5;
    if (req.file.size > maxImageSizeMb * 1024 * 1024) {
      return res.json({ code: 400, msg: `图片大小不能超过${maxImageSizeMb}MB` });
    }

    const typeVal = parseInt(workType);
    if (![1, 2].includes(typeVal)) {
      return res.json({ code: 400, msg: '作品类型无效' });
    }

    // Upload image to object storage
    const ext = req.file.originalname.split('.').pop().toLowerCase();
    const storageKey = `works/${Date.now()}-${Math.random().toString(36).substr(2, 9)}.${ext}`;
    const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';
    const imageUrl = await uploadFile(storageKey, req.file.buffer, contentType);

    const workCode = await generateWorkCode(typeVal);

    // 获取当前阶段，决定作品初始状态
    const cs = appConfig[0]?.current_stage || 0;
    let initialStatus = 0; // 默认待初评
    if (cs === 1) {
      initialStatus = 1; // 初评已开始，直接进入初评中
    }

    await run(
      `INSERT INTO works (work_code, work_name, work_type, authors, class_name, introduction, image_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [workCode, workName || '', typeVal, authors, className, introduction || '', imageUrl, initialStatus]
    );

    res.json({
      code: 200,
      msg: '作品提交成功',
      data: { workCode }
    });
  } catch (e) {
    console.error('Submit error:', e);
    res.json({ code: 500, msg: '提交失败：' + e.message });
  }
});

// Query work by code
router.get('/query', async (req, res) => {
  try {
    const { workCode, authorName, className } = req.query;

    let conditions = [];
    let params = [];
    let idx = 1;

    if (workCode) {
      conditions.push(`work_code = $${idx++}`);
      params.push(workCode);
    }
    if (authorName) {
      conditions.push(`authors LIKE $${idx++}`);
      params.push(`%${authorName}%`);
    }
    if (className) {
      conditions.push(`class_name LIKE $${idx++}`);
      params.push(`%${className}%`);
    }

    if (conditions.length === 0) {
      return res.json({ code: 400, msg: '请至少提供一个查询条件' });
    }

    const sql = `SELECT * FROM works WHERE ${conditions.join(' AND ')} ORDER BY submit_time DESC`;
    const results = await query(sql, params);

    res.json({ code: 200, data: results });
  } catch (e) {
    console.error('Query error:', e);
    res.json({ code: 500, msg: '查询失败' });
  }
});

// Get public results
router.get('/public-results', async (req, res) => {
  try {
    const config = await query('SELECT * FROM activity_config LIMIT 1');
    const cs = config[0]?.current_stage || 0;

    let data = { currentStage: cs, preliminary: [], semifinal: [], final: [] };

    /*
     * currentStage 值:
     * 0 = 未开始
     * 1 = 初评进行中
     * 2 = 复评待开启 (初评晋级名单已出)
     * 3 = 复评进行中
     * 4 = 终评待开启 (复评晋级名单已出)
     * 5 = 终评进行中
     * 6 = 已结束
     */

    // 初评晋级名单：currentStage >= 2 时显示
    if (cs >= 2) {
      data.preliminary = await query(
        "SELECT work_code, work_name, work_type, authors, class_name, image_url, preliminary_score FROM works WHERE status IN (2, 4, 5, 7, 8) ORDER BY preliminary_score DESC NULLS LAST"
      );
    }

    // 复评晋级名单：currentStage >= 4 时显示
    if (cs >= 4) {
      data.semifinal = await query(
        "SELECT work_code, work_name, work_type, authors, class_name, image_url, preliminary_score, semifinal_score FROM works WHERE status IN (5, 7, 8) ORDER BY semifinal_score DESC NULLS LAST"
      );
    }

    // 获奖名单：currentStage >= 6 时显示
    if (cs >= 6) {
      data.final = await query(
        "SELECT work_code, work_name, work_type, authors, class_name, image_url, award, final_score FROM works WHERE status = 8 ORDER BY final_score DESC NULLS LAST"
      );
    }

    res.json({ code: 200, data });
  } catch (e) {
    console.error('Public results error:', e);
    res.json({ code: 500, msg: '获取结果失败' });
  }
});

export default router;
