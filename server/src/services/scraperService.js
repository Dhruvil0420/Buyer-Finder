import dns from 'node:dns/promises';
import net from 'node:net';

function getUserAgent() {
  return process.env.DISCOVERY_USER_AGENT || 'BuyerFinderBot/1.0 (+public-contact-discovery)';
}

function getDefaultTimeoutMs() {
  return Number.parseInt(process.env.SCRAPE_TIMEOUT_MS, 10) || 7000;
}

const ROBOTS_TIMEOUT_MS = 4500;
const MAX_BODY_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}/g;
const MAILTO_REGEX = /mailto:([^"'?\s<>]+)/gi;
const HREF_REGEX = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))[^>]*>([\s\S]*?)<\/a>/gi;

const IGNORED_EMAIL_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.css', '.js', '.ico', '.woff', '.woff2'];
const IGNORED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'domain.com',
  'email.com',
  'sentry.io',
  'sentry-next.wixpress.com',
  'wixpress.com',
  'schema.org',
  'w3.org',
  'googleapis.com',
  'gstatic.com',
  'cloudflare.com',
]);

const PREFERRED_LOCAL_PARTS = ['wholesale', 'buyers', 'sales', 'info', 'hello', 'contact', 'support', 'orders'];

function isPrivateIp(address) {
  const ipVersion = net.isIP(address);
  if (ipVersion === 4) {
    const parts = address.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (ipVersion === 6) {
    const lower = address.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

export function normalizeWebsiteUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

async function assertPublicHost(url) {
  const hostname = url.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local')) {
    throw new Error('Blocked non-public host');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('Blocked private IP address');
    return;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Blocked private or unresolved host');
  }
}

async function fetchTextWithTimeout(urlString, { timeoutMs, accept = 'text/html,text/plain;q=0.8' }) {
  let currentUrl = normalizeWebsiteUrl(urlString);
  if (!currentUrl) {
    throw new Error('Invalid URL');
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicHost(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;

    try {
      response = await fetch(currentUrl.href, {
        method: 'GET',
        headers: {
          'User-Agent': getUserAgent(),
          Accept: accept,
        },
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { ok: false, status: response.status, url: currentUrl.href, text: '' };
      }
      currentUrl = new URL(location, currentUrl.href);
      if (currentUrl.protocol !== 'http:' && currentUrl.protocol !== 'https:') {
        throw new Error('Blocked redirect protocol');
      }
      continue;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const text = await readLimitedText(response, MAX_BODY_BYTES);
    return { ok: response.ok, status: response.status, url: currentUrl.href, contentType, text };
  }

  throw new Error('Too many redirects');
}

async function readLimitedText(response, maxBytes) {
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.cancel().catch(() => {});
  }

  const combined = new Uint8Array(Math.min(totalBytes, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const sliceLen = Math.min(chunk.byteLength, combined.byteLength - offset);
    combined.set(chunk.subarray(0, sliceLen), offset);
    offset += sliceLen;
    if (offset >= combined.byteLength) break;
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

// Parse robots.txt into Allow / Disallow rules for the most specific matching user-agent group
export function parseRobotsTxt(robotsText, agentToken = 'buyerfinderbot') {
  const groups = [];
  let current = null;

  for (const rawLine of robotsText.split(/\r?\n/)) {
    const commentIndex = rawLine.indexOf('#');
    const line = (commentIndex >= 0 ? rawLine.slice(0, commentIndex) : rawLine).trim();
    if (!line) continue;

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;

    const field = line.slice(0, colonIndex).trim().toLowerCase();
    const value = line.slice(colonIndex + 1).trim();

    if (field === 'user-agent') {
      if (!current || current.hasRules) {
        current = { agents: [], rules: [], hasRules: false };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((field === 'disallow' || field === 'allow') && current) {
      current.hasRules = true;
      if (value) {
        current.rules.push({ type: field, pattern: value });
      }
    }
  }

  const token = agentToken.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a === token || (a !== '*' && token.includes(a))));
  const selected = specific.length > 0 ? specific : groups.filter((g) => g.agents.includes('*'));

  return selected.flatMap((g) => g.rules);
}

function matchesRobotsPattern(pathAndQuery, pattern) {
  let regexStr = '^';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '*') {
      regexStr += '.*';
    } else if (ch === '$' && i === pattern.length - 1) {
      regexStr += '$';
    } else {
      regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(regexStr).test(pathAndQuery);
}

export function isPathAllowedByRules(pathAndQuery, rules) {
  if (!rules || rules.length === 0) return true;

  let bestRule = null;
  for (const rule of rules) {
    if (matchesRobotsPattern(pathAndQuery, rule.pattern)) {
      if (
        !bestRule ||
        rule.pattern.length > bestRule.pattern.length ||
        (rule.pattern.length === bestRule.pattern.length && rule.type === 'allow')
      ) {
        bestRule = rule;
      }
    }
  }

  return bestRule ? bestRule.type === 'allow' : true;
}

async function getRobotsRules(origin, cache) {
  if (cache.has(origin)) return cache.get(origin);

  let result;
  try {
    const res = await fetchTextWithTimeout(`${origin}/robots.txt`, {
      timeoutMs: ROBOTS_TIMEOUT_MS,
      accept: 'text/plain,*/*;q=0.5',
    });

    if (res.status === 404 || res.status === 410) {
      result = { accessible: true, rules: [] };
    } else if (res.ok) {
      result = { accessible: true, rules: parseRobotsTxt(res.text) };
    } else {
      // Conservative policy for 401/403/5xx robots.txt responses
      result = { accessible: false, rules: [{ type: 'disallow', pattern: '/' }] };
    }
  } catch {
    result = { accessible: false, rules: [{ type: 'disallow', pattern: '/' }] };
  }

  cache.set(origin, result);
  return result;
}

function cleanEmail(raw) {
  if (!raw) return null;
  let value = raw;
  try {
    value = decodeURIComponent(value);
  } catch {
    // leave raw if malformed percent encoding
  }
  const email = value.trim().replace(/^[,;:.("']+|[.,;:)"'>]+$/g, '').toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/.test(email)) return null;
  if (email.length > 160) return null;
  if (IGNORED_EMAIL_EXTENSIONS.some((ext) => email.endsWith(ext))) return null;

  const domain = email.split('@')[1];
  if (!domain || IGNORED_EMAIL_DOMAINS.has(domain)) return null;
  if (domain.includes('..')) return null;

  return email;
}

export function extractEmailsFromHtml(html) {
  if (!html || typeof html !== 'string') return [];
  const found = new Set();

  let match;
  MAILTO_REGEX.lastIndex = 0;
  while ((match = MAILTO_REGEX.exec(html)) !== null) {
    const cleaned = cleanEmail(match[1]);
    if (cleaned) found.add(cleaned);
  }

  const strippedText = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  EMAIL_REGEX.lastIndex = 0;
  while ((match = EMAIL_REGEX.exec(strippedText)) !== null) {
    const cleaned = cleanEmail(match[0]);
    if (cleaned) found.add(cleaned);
  }

  return Array.from(found);
}

function findContactPageUrls(html, baseUrl) {
  const origin = new URL(baseUrl).origin;
  const contactMatches = new Set();
  const secondaryMatches = new Set();

  let match;
  HREF_REGEX.lastIndex = 0;
  while ((match = HREF_REGEX.exec(html)) !== null) {
    const rawHref = (match[1] || match[2] || match[3] || '').trim();
    const label = (match[4] || '').replace(/<[^>]+>/g, ' ').trim();
    if (!rawHref || rawHref.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(rawHref)) {
      continue;
    }

    let resolved;
    try {
      resolved = new URL(rawHref, baseUrl);
    } catch {
      continue;
    }

    if (resolved.origin !== origin) continue;
    resolved.hash = '';

    const combined = `${resolved.pathname} ${label}`.toLowerCase();
    if (/\bcontact\b|get-in-touch|reach-us/.test(combined)) {
      contactMatches.add(resolved.href);
    } else if (/\babout\b|wholesale|inquiry/.test(combined)) {
      secondaryMatches.add(resolved.href);
    }
  }

  const ordered = [...contactMatches, ...secondaryMatches];
  if (ordered.length === 0) {
    ordered.push(`${origin}/contact`, `${origin}/contact-us`);
  }

  return ordered.filter((u) => u !== baseUrl).slice(0, 2);
}

function rankEmails(emails, siteHostname) {
  const cleanHost = siteHostname.replace(/^www\./i, '').toLowerCase();

  return [...emails].sort((a, b) => {
    const [localA, domainA] = a.split('@');
    const [localB, domainB] = b.split('@');

    const sameDomainA = domainA === cleanHost || domainA.endsWith(`.${cleanHost}`) ? 1 : 0;
    const sameDomainB = domainB === cleanHost || domainB.endsWith(`.${cleanHost}`) ? 1 : 0;
    if (sameDomainA !== sameDomainB) return sameDomainB - sameDomainA;

    const prefA = PREFERRED_LOCAL_PARTS.indexOf(localA);
    const prefB = PREFERRED_LOCAL_PARTS.indexOf(localB);
    const scoreA = prefA === -1 ? 99 : prefA;
    const scoreB = prefB === -1 ? 99 : prefB;
    return scoreA - scoreB;
  });
}

export async function scrapePublicEmails(
  websiteUrl,
  { timeoutMs = getDefaultTimeoutMs(), robotsCache = new Map() } = {}
) {
  const parsed = normalizeWebsiteUrl(websiteUrl);
  if (!parsed) {
    return {
      email: '',
      emails: [],
      emailStatus: 'missing',
      scrapeStatus: 'no_website',
      checkedUrls: [],
    };
  }

  const checkedUrls = [];
  const emailSet = new Set();
  const robots = await getRobotsRules(parsed.origin, robotsCache);
  const homePath = `${parsed.pathname || '/'}${parsed.search || ''}`;

  if (!isPathAllowedByRules(homePath, robots.rules)) {
    return {
      email: '',
      emails: [],
      emailStatus: 'missing',
      scrapeStatus: robots.accessible ? 'robots_disallowed' : 'robots_unreachable',
      checkedUrls,
    };
  }

  let homeHtml = '';
  try {
    const homeRes = await fetchTextWithTimeout(parsed.href, { timeoutMs });
    checkedUrls.push(homeRes.url);
    if (homeRes.ok && (!homeRes.contentType || homeRes.contentType.includes('html'))) {
      homeHtml = homeRes.text;
      extractEmailsFromHtml(homeHtml).forEach((e) => emailSet.add(e));
    }
  } catch (error) {
    return {
      email: '',
      emails: [],
      emailStatus: 'missing',
      scrapeStatus: error.name === 'AbortError' ? 'timeout' : 'error',
      checkedUrls,
    };
  }

  // Check contact page(s) discovered from home page (or fallback /contact paths)
  const contactUrls = findContactPageUrls(homeHtml, parsed.href);
  for (const contactUrl of contactUrls) {
    const contactParsed = new URL(contactUrl);
    const contactPath = `${contactParsed.pathname || '/'}${contactParsed.search || ''}`;

    if (!isPathAllowedByRules(contactPath, robots.rules)) {
      continue;
    }

    try {
      const contactRes = await fetchTextWithTimeout(contactUrl, { timeoutMs });
      checkedUrls.push(contactRes.url);
      if (contactRes.ok && (!contactRes.contentType || contactRes.contentType.includes('html'))) {
        extractEmailsFromHtml(contactRes.text).forEach((e) => emailSet.add(e));
      }
      if (emailSet.size > 0 && /contact/i.test(contactPath)) {
        break;
      }
    } catch {
      // Ignore individual contact page failure and keep any emails already found
    }
  }

  const ranked = rankEmails(Array.from(emailSet), parsed.hostname);
  return {
    email: ranked[0] || '',
    emails: ranked,
    emailStatus: ranked.length > 0 ? 'unknown' : 'missing',
    scrapeStatus: ranked.length > 0 ? 'email_found' : 'no_email_found',
    checkedUrls,
  };
}

export async function enrichPlacesWithEmails(places, { concurrency = 4, timeoutMs = getDefaultTimeoutMs() } = {}) {
  const robotsCache = new Map();
  const results = new Array(places.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < places.length) {
      const current = nextIndex;
      nextIndex += 1;
      const place = places[current];
      const scrape = await scrapePublicEmails(place.website, { timeoutMs, robotsCache });
      results[current] = { ...place, ...scrape };
    }
  }

  const workerCount = Math.min(concurrency, Math.max(1, places.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
