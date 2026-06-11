import { query } from './db.js';

function parseStages(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input.map(v => parseInt(v)).filter(v => !Number.isNaN(v));
  return String(input)
    .split(',')
    .map(v => parseInt(v.trim()))
    .filter(v => !Number.isNaN(v));
}

export async function getAiConfig() {
  const rows = await query('SELECT ai_scoring_enabled, ai_scoring_stages, ai_base_url, ai_api_key, ai_model, ai_prompt FROM activity_config LIMIT 1');
  const config = rows[0] || {};
  return {
    enabled: !!config.ai_scoring_enabled,
    stages: parseStages(config.ai_scoring_stages),
    baseUrl: config.ai_base_url || '',
    apiKey: config.ai_api_key || '',
    model: config.ai_model || '',
    prompt: config.ai_prompt || ''
  };
}

export function isAiAllowedForStage(config, stage) {
  return config.enabled && config.stages.includes(stage);
}

async function imageUrlToDataUrl(imageUrl) {
  if (!imageUrl) return '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(imageUrl, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`图片下载失败: ${response.status}`);
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const buffer = Buffer.from(await response.arrayBuffer());
    return `data:${contentType};base64,${buffer.toString('base64')}`;
  } finally {
    clearTimeout(timer);
  }
}

export async function callOpenAiCompatibleApi({ baseUrl, apiKey, model, prompt, work, dimensions, stage, imageUrl }) {
  if (!baseUrl || !apiKey || !model) {
    throw new Error('AI接口配置不完整');
  }

  const systemPrompt = prompt || '你是一个专业的评审助手，请根据作品图片、评分维度和阶段要求输出JSON格式建议分数。';
  const dimensionDesc = dimensions.map(dim => `${dim.id}:${dim.name}(满分${dim.max_score})`).join('；');
  const modelImageUrl = await imageUrlToDataUrl(imageUrl);

  const payload = {
    model,
    messages: [
      {
        role: 'system',
        content: systemPrompt
      },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `请对以下作品进行${stage}阶段评分辅助。作品信息：编号 ${work.work_code}，名称 ${work.work_name || ''}，类型 ${work.work_type === 1 ? '剪纸' : '五谷作画'}。评分维度：${dimensionDesc}。请只返回JSON，格式为 {"total": 总分, "dimensions": {"维度ID": 分数}, "comment": "简短评语"}。`
          },
          ...(modelImageUrl ? [{ type: 'image_url', image_url: { url: modelImageUrl } }] : [])
        ]
      }
    ],
    temperature: 1
  };

  const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (e) {
    if (e.name === 'AbortError') {
      throw new Error('AI接口调用超时，请稍后重试');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`AI接口调用失败: ${response.status} ${text}`);
  }

  const contentType = response.headers.get('content-type') || '';
  const responseText = await response.text();
  if (!contentType.includes('application/json')) {
    throw new Error(`AI接口未返回JSON，请检查接口地址是否为OpenAI兼容地址: ${endpoint}`);
  }

  const data = JSON.parse(responseText);
  const content = data?.choices?.[0]?.message?.content || '';
  return { raw: data, content };
}

export function parseAiResult(content) {
  const jsonText = String(content).trim();
  const start = jsonText.indexOf('{');
  const end = jsonText.lastIndexOf('}');
  if (start < 0 || end < 0 || end <= start) {
    throw new Error('AI返回内容不是有效JSON');
  }
  const parsed = JSON.parse(jsonText.slice(start, end + 1));
  return {
    total: Number(parsed.total) || 0,
    dimensions: parsed.dimensions || {},
    comment: parsed.comment || ''
  };
}
