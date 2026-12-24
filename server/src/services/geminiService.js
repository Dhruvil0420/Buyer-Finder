import ApiError from '../utils/ApiError.js';

const ALLOWED_TYPES = new Set(['business', 'individual', 'unknown']);
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_TIMEOUT_MS = 30000;
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export { ALLOWED_TYPES };

function stripCodeFences(text) {
  const trimmed = String(text || '').trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function buildClassificationPrompt(leads) {
  const items = leads.map((lead) => ({
    id: String(lead._id),
    name: lead.name || '',
    company: lead.company || '',
    email: lead.email || '',
    website: lead.website || '',
    city: lead.city || '',
    state: lead.state || '',
    country: lead.country || '',
    source: lead.source || '',
  }));

  return [
    'Classify each lead below as strictly one of: "business", "individual", or "unknown".',
    '- "business": represents a company, store, studio, wholesaler, distributor, retailer, clinic, or organization.',
    '- "individual": represents a solo person/practitioner with no clear business entity.',
    '- "unknown": insufficient information to determine.',
    'Return ONLY valid JSON matching this exact schema:',
    '{"classifications":[{"id":"<exact input id>","type":"business"}]}',
    '',
    'Leads:',
    JSON.stringify(items),
  ].join('\n');
}

export function parseAndValidateClassificationResponse(rawText, expectedIds) {
  if (!rawText || typeof rawText !== 'string') {
    throw new ApiError(502, 'Gemini returned an empty classification response');
  }

  let parsed;
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    throw new ApiError(502, 'Gemini returned invalid JSON for lead classification');
  }

  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.classifications)
      ? parsed.classifications
      : null;

  if (!list) {
    throw new ApiError(
      502,
      'Gemini JSON response must contain a "classifications" array'
    );
  }

  const expectedSet = new Set(expectedIds.map(String));
  const resultMap = new Map();

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const id = item.id != null ? String(item.id).trim() : '';
    if (!id || !expectedSet.has(id) || resultMap.has(id)) continue;

    const normalizedType =
      typeof item.type === 'string' ? item.type.trim().toLowerCase() : '';
    const type = ALLOWED_TYPES.has(normalizedType) ? normalizedType : 'unknown';

    resultMap.set(id, { id, type });
  }

  // Ensure every lead in the batch receives a validated classification
  return expectedIds.map((id) => {
    const strId = String(id);
    return resultMap.get(strId) || { id: strId, type: 'unknown' };
  });
}

async function classifyBatch(
  batch,
  { apiKey, model, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch }
) {
  const cleanModel = String(model || '').trim().replace(/^models\//i, '');
  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(cleanModel)}:generateContent`;
  const prompt = buildClassificationPrompt(batch);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0,
        },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiError(504, 'Gemini classification request timed out');
    }
    throw new ApiError(502, `Failed to reach Gemini API: ${error.message}`);
  } finally {
    clearTimeout(timer);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Gemini API error (${response.status})`;
    throw new ApiError(response.status >= 500 ? 502 : response.status, message);
  }

  const candidateText = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part?.text || '')
    .join('')
    .trim();

  const expectedIds = batch.map((lead) => String(lead._id));
  return parseAndValidateClassificationResponse(candidateText, expectedIds);
}

export async function classifyLeadsWithGemini(
  leads,
  {
    apiKey = process.env.GEMINI_API_KEY,
    model = process.env.GEMINI_MODEL,
    batchSize = DEFAULT_BATCH_SIZE,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    fetchImpl = fetch,
  } = {}
) {
  if (!apiKey) {
    throw new ApiError(
      500,
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY and GEMINI_MODEL to server/.env.'
    );
  }

  if (!model) {
    throw new ApiError(
      500,
      'GEMINI_MODEL is not configured. Add GEMINI_MODEL (e.g. gemini-3.5-flash-lite) to server/.env.'
    );
  }

  if (!Array.isArray(leads) || leads.length === 0) {
    return [];
  }

  const safeBatchSize = Math.max(1, Math.min(50, batchSize));
  const results = [];

  for (let i = 0; i < leads.length; i += safeBatchSize) {
    const batch = leads.slice(i, i + safeBatchSize);
    const classified = await classifyBatch(batch, {
      apiKey,
      model,
      timeoutMs,
      fetchImpl,
    });
    results.push(...classified);
  }

  return results;
}
