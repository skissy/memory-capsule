/**
 * LLM Service
 * Wraps SiliconFlow (OpenAI-compatible) chat completions to generate
 * a unique visual identity (gradient colors + theme word) for each capsule.
 *
 * Env (read via config): LLM_BASE_URL, LLM_API_KEY, LLM_MODEL_NAME
 */
const config = require('../config');

// Fallback palette used when the LLM is unavailable or returns garbage.
// These are pleasant, work well on the dark UI background.
const FALLBACK_VISUALS = [
  { theme: '星河晚风', color1: '#e8a87c', color2: '#c38d9e' },
  { theme: '初雪微光', color1: '#a8c0ff', color2: '#3f5efb' },
  { theme: '暖阳余晖', color1: '#ff9a9e', color2: '#fad0c4' },
  { theme: '深海呢喃', color1: '#43cea2', color2: '#185a9d' },
  { theme: '旧梦蔷薇', color1: '#ee9ca7', color2: '#ffdde1' }
];

function pickFallback() {
  return FALLBACK_VISUALS[Math.floor(Math.random() * FALLBACK_VISUALS.length)];
}

/**
 * Strip a DeepSeek-R1 reasoning trace and any prose, returning the first
 * balanced JSON object found in the raw text.
 */
function extractJSON(raw) {
  if (!raw) return null;
  let text = raw;

  // Remove <think>...</think> reasoning blocks (DeepSeek-R1 style)
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  // Try a direct parse first (ideal case: model returned pure JSON)
  try {
    return JSON.parse(text);
  } catch (_) {
    // fall through and hunt for an object
  }

  // Find the first {...} block and parse it
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    const candidate = text.slice(start, end + 1);
    try {
      return JSON.parse(candidate);
    } catch (_) {
      return null;
    }
  }
  return null;
}

function isValidHex(c) {
  return typeof c === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c.trim());
}

/**
 * Normalize the parsed object into { theme, color1, color2 }.
 * Falls back to defaults for any missing/invalid field.
 */
function normalize(obj) {
  if (!obj || typeof obj !== 'object') return pickFallback();

  let theme = (obj.theme || obj.title || '').toString().trim();
  if (theme.length > 10) theme = theme.slice(0, 10); // keep it short

  const c1 = isValidHex(obj.color1 || obj.color_1) ? (obj.color1 || obj.color_1).trim() : null;
  const c2 = isValidHex(obj.color2 || obj.color_2) ? (obj.color2 || obj.color_2).trim() : null;

  if (!c1 || !c2) return pickFallback();
  if (!theme) theme = '专属记忆';

  return { theme, color1: c1, color2: c2 };
}

/**
 * Generate a unique visual identity for a capsule based on its content.
 * @param {{title:string, content:string, emotion?:string}} input
 * @returns {Promise<{theme:string,color1:string,color2:string}>}
 */
async function generateVisual({ title, content, emotion }) {
  // If not configured, return a fallback immediately (feature degrades gracefully)
  if (!config.LLM_API_KEY) {
    return pickFallback();
  }

  // Keep the prompt compact to save tokens / latency
  const snippet = (content || '').slice(0, 300);

  const systemPrompt =
    '你是一位色彩与意象设计大师。根据用户封存的记忆内容，' +
    '提炼出最能代表这段回忆的「中文主题词（4字以内）」和「两段柔和的主色调」。\n' +
    '要求：颜色用 #rrggbb 格式，整体适合在深色背景上作为渐变使用，柔和、有情感张力、避免过曝。\n' +
    '只返回严格的 JSON，不要解释，不要多余文字。格式：' +
    '{"theme":"主题词","color1":"#rrggbb","color2":"#rrggbb"}';

  const userPrompt =
    `记忆标题：${(title || '').slice(0, 50)}\n` +
    `情感：${emotion || '未指定'}\n` +
    `记忆内容：${snippet || '（空）'}`;

  const body = {
    model: config.LLM_MODEL_NAME,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.8,
    max_tokens: 256
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${config.LLM_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.LLM_API_KEY}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[LLM] 请求失败:', res.status, errText.slice(0, 200));
      return pickFallback();
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || '';
    const parsed = extractJSON(raw);
    const result = normalize(parsed);

    if (!parsed) {
      console.warn('[LLM] 无法解析 JSON，使用兜底配色。原始返回:', raw.slice(0, 200));
    }

    return result;
  } catch (err) {
    if (err.name === 'AbortError') {
      console.error('[LLM] 请求超时');
    } else {
      console.error('[LLM] 调用异常:', err.message);
    }
    return pickFallback();
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { generateVisual, pickFallback };
