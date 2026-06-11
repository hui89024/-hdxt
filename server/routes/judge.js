import { Router } from 'express';
import { query, run } from '../db.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { callOpenAiCompatibleApi, getAiConfig, isAiAllowedForStage, parseAiResult } from '../ai.js';

const router = Router();

router.use(authMiddleware);

function parseStages(input) {
  if (!input) return [];
  return String(input)
    .split(',')
    .map(v => parseInt(v.trim()))
    .filter(v => !Number.isNaN(v));
}

async function getCurrentJudgeStage(req) {
  const judgeId = req.user.id;
  const judgeInfo = await query('SELECT judge_type, ai_scoring_enabled, ai_scoring_stages FROM users WHERE id = $1', [judgeId]);
  const judge = judgeInfo[0] || {};

  const config = await query('SELECT current_stage FROM activity_config LIMIT 1');
  const currentStage = config[0]?.current_stage || 0;
  const stageMap = { 1: 1, 3: 2, 5: 3 };
  const stage = stageMap[currentStage] || 0;

  return { judge, currentStage, stage };
}

async function assertAiPermission(req) {
  const { judge, currentStage: cs, stage } = await getCurrentJudgeStage(req);

  if (cs !== 1 && cs !== 3 && cs !== 5 || !stage) {
    return { error: { code: 400, msg: '当前不在评分阶段' } };
  }

  if ((judge.judge_type || 0) !== stage) {
    return { error: { code: 403, msg: '您不是当前阶段的评委，无权使用AI辅助评分' } };
  }

  const userAiStages = parseStages(judge.ai_scoring_stages);
  if (!judge.ai_scoring_enabled || !userAiStages.includes(stage)) {
    return { error: { code: 403, msg: '您暂未开通当前阶段的AI辅助评分权限' } };
  }

  const aiConfig = await getAiConfig();
  if (!isAiAllowedForStage(aiConfig, stage)) {
    return { error: { code: 403, msg: '当前阶段未启用AI辅助评分' } };
  }

  return { judge, stage, aiConfig };
}

function targetStatusByStage(stage) {
  const map = { 1: 1, 2: 4, 3: 7 };
  return map[stage];
}

async function mapWithConcurrency(items, limit, handler) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      results[currentIndex] = await handler(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

async function loadStageDimensions(stage) {
  return query(
    'SELECT id, name, max_score FROM scoring_dimensions WHERE stage = $1 OR stage = 0 ORDER BY sort_order',
    [stage]
  );
}

async function buildAiSuggestion({ work, stage, aiConfig, dimensions }) {
  const aiResponse = await callOpenAiCompatibleApi({
    baseUrl: aiConfig.baseUrl,
    apiKey: aiConfig.apiKey,
    model: aiConfig.model,
    prompt: aiConfig.prompt,
    work,
    dimensions,
    stage,
    imageUrl: work.image_url
  });

  return parseAiResult(aiResponse.content);
}

async function saveDraft({ workId, judgeId, stage, suggestion }) {
  const existing = await query(
    'SELECT id FROM ai_score_drafts WHERE work_id = $1 AND judge_id = $2 AND stage = $3',
    [workId, judgeId, stage]
  );

  if (existing.length > 0) {
    await run(
      'UPDATE ai_score_drafts SET score = $1, dimension_scores = $2, comment = $3, update_time = CURRENT_TIMESTAMP WHERE id = $4',
      [suggestion.total, JSON.stringify(suggestion.dimensions || {}), suggestion.comment || '', existing[0].id]
    );
  } else {
    await run(
      'INSERT INTO ai_score_drafts (work_id, judge_id, stage, score, dimension_scores, comment) VALUES ($1, $2, $3, $4, $5, $6)',
      [workId, judgeId, stage, suggestion.total, JSON.stringify(suggestion.dimensions || {}), suggestion.comment || '']
    );
  }
}

async function saveOfficialScore({ workId, judgeId, stage, score, dimensionScores, comment }) {
  const existing = await query(
    'SELECT id FROM scores WHERE work_id = $1 AND judge_id = $2 AND stage = $3',
    [workId, judgeId, stage]
  );

  if (existing.length > 0) {
    await run(
      'UPDATE scores SET score = $1, dimension_scores = $2, comment = $3, create_time = CURRENT_TIMESTAMP WHERE id = $4',
      [score, JSON.stringify(dimensionScores || {}), comment || '', existing[0].id]
    );
  } else {
    await run(
      'INSERT INTO scores (work_id, judge_id, stage, score, dimension_scores, comment) VALUES ($1, $2, $3, $4, $5, $6)',
      [workId, judgeId, stage, score, JSON.stringify(dimensionScores || {}), comment || '']
    );
  }

  const avgResult = await query(
    'SELECT AVG(score) as avg_score FROM scores WHERE work_id = $1 AND stage = $2',
    [workId, stage]
  );
  const avgScore = Math.round((parseFloat(avgResult[0]?.avg_score) || 0) * 10) / 10;

  if (stage === 1) await run('UPDATE works SET preliminary_score = $1 WHERE id = $2', [avgScore, workId]);
  else if (stage === 2) await run('UPDATE works SET semifinal_score = $1 WHERE id = $2', [avgScore, workId]);
  else if (stage === 3) await run('UPDATE works SET final_score = $1 WHERE id = $2', [avgScore, workId]);
}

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
 * 评委类型 (judge_type):
 * 0 = 未分配
 * 1 = 初评评委
 * 2 = 复评评委
 * 3 = 终评评委
 */

// Get scoring dimensions for current stage
router.get('/scoring-config', roleMiddleware('judge'), async (req, res) => {
  try {
    const config = await query('SELECT current_stage FROM activity_config LIMIT 1');
    const cs = config[0]?.current_stage || 0;

    // 映射 currentStage 到评选阶段号
    const stageMap = { 1: 1, 3: 2, 5: 3 };
    const stage = stageMap[cs] || 0;

    // 获取该阶段或通用(stage=0)的评分维度
    let dimensions = [];
    if (stage > 0) {
      dimensions = await query('SELECT * FROM scoring_dimensions WHERE stage = $1 OR stage = 0 ORDER BY sort_order', [stage]);
    } else {
      dimensions = await query('SELECT * FROM scoring_dimensions ORDER BY sort_order');
    }

    res.json({ code: 200, data: { currentStage: cs, stage, dimensions } });
  } catch (e) {
    console.error('Scoring config error:', e);
    res.json({ code: 500, msg: '获取配置失败' });
  }
});

// Get works assigned to this judge for current stage
router.get('/works', roleMiddleware('judge'), async (req, res) => {
  try {
    const judgeId = req.user.id;
    const { judge, currentStage: cs, stage } = await getCurrentJudgeStage(req);
    const judgeType = judge.judge_type || 0;

    // 只在评分阶段显示: 1=初评, 3=复评, 5=终评
    if (cs !== 1 && cs !== 3 && cs !== 5) {
      return res.json({ code: 200, data: { works: [], stage: 0 } });
    }

    // 验证评委是否有权限评当前阶段
    const judgeTypeMap = { 1: 1, 2: 2, 3: 3 };
    const requiredType = judgeTypeMap[stage];
    if (judgeType !== requiredType) {
      return res.json({ code: 200, data: { works: [], stage: 0, noPermission: true, message: '您不是当前阶段的评委' } });
    }

    // Determine which status to query based on current stage
    let targetStatus;
    if (stage === 1) targetStatus = 1;       // 初评中
    else if (stage === 2) targetStatus = 4;   // 复评中
    else if (stage === 3) targetStatus = 7;   // 终评中

    // Get all works in the current stage (blind review - only show image)
    const works = await query(
      `SELECT id, image_url FROM works WHERE status = $1 ORDER BY work_code`,
      [targetStatus]
    );

    // Get this judge's scores for these works at current stage
    const myScores = await query(
      'SELECT work_id, score, dimension_scores, comment FROM scores WHERE judge_id = $1 AND stage = $2',
      [judgeId, stage]
    );
    const scoreMap = {};
    myScores.forEach(s => { scoreMap[s.work_id] = s; });

    const myDrafts = await query(
      'SELECT work_id, score, dimension_scores, comment FROM ai_score_drafts WHERE judge_id = $1 AND stage = $2',
      [judgeId, stage]
    );
    const draftMap = {};
    myDrafts.forEach(s => { draftMap[s.work_id] = s; });

    // Attach score info to each work, map image_url → imageUrl
    const workList = works.map(w => ({
      id: w.id,
      imageUrl: w.image_url,
      scored: !!scoreMap[w.id],
      myScore: scoreMap[w.id]?.score || 0,
      myDimensionScores: scoreMap[w.id]?.dimension_scores || {},
      myComment: scoreMap[w.id]?.comment || '',
      aiDrafted: !!draftMap[w.id],
      aiDraftScore: draftMap[w.id]?.score || 0,
      aiDraftDimensionScores: draftMap[w.id]?.dimension_scores || {},
      aiDraftComment: draftMap[w.id]?.comment || ''
    }));

    const aiConfig = await getAiConfig();
    const userAiStages = parseStages(judge.ai_scoring_stages);
    const aiAvailable = !!judge.ai_scoring_enabled
      && userAiStages.includes(stage)
      && isAiAllowedForStage(aiConfig, stage);

    res.json({ code: 200, data: { works: workList, stage, aiAvailable } });
  } catch (e) {
    console.error('Judge works error:', e);
    res.json({ code: 500, msg: '获取作品列表失败' });
  }
});

router.post('/ai-score', roleMiddleware('judge'), async (req, res) => {
  try {
    const { workId } = req.body;
    const permission = await assertAiPermission(req);
    if (permission.error) return res.json(permission.error);
    const { stage, aiConfig } = permission;

    const works = await query('SELECT * FROM works WHERE id = $1 AND status = $2', [workId, targetStatusByStage(stage)]);
    if (works.length === 0) return res.json({ code: 404, msg: '作品不存在或不在当前评分范围内' });

    const dimensions = await loadStageDimensions(stage);
    const parsed = await buildAiSuggestion({ work: works[0], stage, aiConfig, dimensions });
    res.json({ code: 200, data: parsed });
  } catch (e) {
    console.error('AI score error:', e);
    res.json({ code: 500, msg: e.message || 'AI辅助评分失败' });
  }
});

router.post('/ai-score/batch', roleMiddleware('judge'), async (req, res) => {
  try {
    const { mode = 'draft', workIds = [] } = req.body;
    if (!['draft', 'submit'].includes(mode)) {
      return res.json({ code: 400, msg: '批量模式无效' });
    }
    if (!Array.isArray(workIds) || workIds.length === 0) {
      return res.json({ code: 400, msg: '请选择作品' });
    }

    const permission = await assertAiPermission(req);
    if (permission.error) return res.json(permission.error);
    const { stage, aiConfig } = permission;
    const judgeId = req.user.id;

    const uniqueWorkIds = [...new Set(workIds.map(id => parseInt(id)).filter(id => !Number.isNaN(id)))];
    const targetStatus = targetStatusByStage(stage);
    const dimensions = await loadStageDimensions(stage);

    const results = await mapWithConcurrency(uniqueWorkIds, 5, async (workId) => {
      try {
        const works = await query('SELECT * FROM works WHERE id = $1 AND status = $2', [workId, targetStatus]);
        if (works.length === 0) {
          return { workId, success: false, msg: '作品不存在或不在当前评分范围内' };
        }

        if (mode === 'submit') {
          const scored = await query(
            'SELECT id FROM scores WHERE work_id = $1 AND judge_id = $2 AND stage = $3',
            [workId, judgeId, stage]
          );
          if (scored.length > 0) {
            return { workId, success: false, msg: '已正式评分，跳过' };
          }
        }

        const suggestion = await buildAiSuggestion({ work: works[0], stage, aiConfig, dimensions });
        if (mode === 'draft') {
          await saveDraft({ workId, judgeId, stage, suggestion });
        } else {
          await saveOfficialScore({
            workId,
            judgeId,
            stage,
            score: suggestion.total,
            dimensionScores: suggestion.dimensions || {},
            comment: suggestion.comment || ''
          });
        }
        return { workId, success: true, score: suggestion.total };
      } catch (e) {
        console.error('Batch AI score item error:', e);
        return { workId, success: false, msg: e.message || '处理失败' };
      }
    });

    const successCount = results.filter(item => item.success).length;
    res.json({
      code: 200,
      msg: mode === 'draft'
        ? `已暂存 ${successCount} 件作品的AI建议`
        : `已提交 ${successCount} 件作品的AI评分`,
      data: { results, successCount, total: results.length }
    });
  } catch (e) {
    console.error('Batch AI score error:', e);
    res.json({ code: 500, msg: e.message || '批量AI评分失败' });
  }
});

// Submit score
router.post('/score', roleMiddleware('judge'), async (req, res) => {
  try {
    const { workId, score, dimensionScores, comment } = req.body;
    const judgeId = req.user.id;

    // 获取评委信息
    const judgeInfo = await query('SELECT judge_type FROM users WHERE id = $1', [judgeId]);
    const judgeType = judgeInfo[0]?.judge_type || 0;

    const config = await query('SELECT current_stage FROM activity_config LIMIT 1');
    const cs = config[0]?.current_stage || 0;

    // 只在评分阶段允许打分: 1=初评, 3=复评, 5=终评
    if (cs !== 1 && cs !== 3 && cs !== 5) {
      return res.json({ code: 400, msg: '当前不在评分阶段' });
    }

    const stageMap = { 1: 1, 3: 2, 5: 3 };
    const stage = stageMap[cs];

    // 验证评委是否有权限评当前阶段
    const judgeTypeMap = { 1: 1, 2: 2, 3: 3 };
    const requiredType = judgeTypeMap[stage];
    if (judgeType !== requiredType) {
      return res.json({ code: 403, msg: '您不是当前阶段的评委，无权评分' });
    }

    // Verify work is in the correct status for current stage
    const works = await query('SELECT status FROM works WHERE id = $1', [workId]);
    if (works.length === 0) return res.json({ code: 404, msg: '作品不存在' });

    const expectedStatusMap = { 1: 1, 2: 4, 3: 7 };
    const expectedStatus = expectedStatusMap[stage];
    if (works[0].status !== expectedStatus) {
      return res.json({ code: 400, msg: '该作品不在当前评分范围内' });
    }

    await saveOfficialScore({
      workId,
      judgeId,
      stage,
      score,
      dimensionScores: dimensionScores || {},
      comment: comment || ''
    });

    res.json({ code: 200, msg: '评分已提交' });
  } catch (e) {
    console.error('Score error:', e);
    res.json({ code: 500, msg: '评分失败' });
  }
});

// Get my score records
router.get('/my-scores', roleMiddleware('judge'), async (req, res) => {
  try {
    const { stage } = req.query;
    const judgeId = req.user.id;

    let sql = `SELECT s.*, w.image_url 
               FROM scores s JOIN works w ON s.work_id = w.id WHERE s.judge_id = $1`;
    const params = [judgeId];
    let idx = 2;

    if (stage) {
      sql += ` AND s.stage = $${idx++}`;
      params.push(parseInt(stage));
    }

    sql += ' ORDER BY s.stage, s.create_time DESC';

    const scores = await query(sql, params);
    // Map image_url → imageUrl for frontend
    const data = scores.map(s => ({ ...s, imageUrl: s.image_url }));
    res.json({ code: 200, data });
  } catch (e) {
    res.json({ code: 500, msg: '获取记录失败' });
  }
});

export default router;
