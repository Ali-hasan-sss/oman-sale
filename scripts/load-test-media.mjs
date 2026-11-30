#!/usr/bin/env node
/**
 * Load-test Oman Sale listings + media proxy to reproduce image display stalls.
 *
 * Usage:
 *   node scripts/load-test-media.mjs
 *   node scripts/load-test-media.mjs --concurrency 60 --duration 90
 */

const BASE = process.env.LOAD_TEST_BASE || 'https://omansale.om';
const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return args[index + 1] ?? fallback;
};

const concurrency = Number(getArg('concurrency', '48'));
const durationSec = Number(getArg('duration', '75'));
const timeoutMs = Number(getArg('timeout', '20000'));
const pageLimit = Number(getArg('limit', '24'));

const stats = {
  pageOk: 0,
  pageFail: 0,
  adsOk: 0,
  adsFail: 0,
  mediaOk: 0,
  mediaFail: 0,
  mediaTimeout: 0,
  mediaSlow: 0,
  mediaBytes: 0,
  latencies: []
};

function now() {
  return Date.now();
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = now();
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'OmanSaleLoadTest/1.0',
        Accept: '*/*',
        ...(options.headers || {})
      }
    });
    const buffer = Buffer.from(await response.arrayBuffer());
    const ms = now() - started;
    return { ok: response.ok, status: response.status, ms, bytes: buffer.byteLength, error: null };
  } catch (error) {
    const ms = now() - started;
    const aborted = error?.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      ms,
      bytes: 0,
      error: aborted ? 'timeout' : String(error?.message || error)
    };
  } finally {
    clearTimeout(timer);
  }
}

function recordMedia(result) {
  stats.latencies.push(result.ms);
  if (result.error === 'timeout') {
    stats.mediaTimeout += 1;
    stats.mediaFail += 1;
    return;
  }
  if (!result.ok) {
    stats.mediaFail += 1;
    return;
  }
  stats.mediaOk += 1;
  stats.mediaBytes += result.bytes;
  if (result.ms >= 5000) stats.mediaSlow += 1;
}

async function collectMediaUrls() {
  const urls = new Set();
  for (const page of [1, 2, 3]) {
    const apiUrl = `${BASE}/api/v1/ads/all?page=${page}&limit=${pageLimit}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(apiUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'OmanSaleLoadTest/1.0' }
      });
      if (!response.ok) {
        stats.adsFail += 1;
        continue;
      }
      stats.adsOk += 1;
      const text = await response.text();
      const matches = text.match(/https:\/\/omansale\.om\/api\/v1\/media\/files\/[^"\\]+/g) || [];
      for (const match of matches) {
        const clean = match.split('\\u0026')[0].replace(/\\+$/, '');
        // Prefer images for sustained proxy pressure; keep a few videos.
        if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(clean) || urls.size < 8) {
          urls.add(clean);
        }
      }
    } catch {
      stats.adsFail += 1;
    } finally {
      clearTimeout(timer);
    }
  }
  return [...urls];
}

async function worker(name, mediaUrls, stopAt) {
  let i = 0;
  while (Date.now() < stopAt) {
    const roll = i % 10;
    i += 1;

    if (roll === 0) {
      const page = await fetchWithTimeout(`${BASE}/ar/all-listings`, {
        headers: { Accept: 'text/html' }
      });
      if (page.ok) stats.pageOk += 1;
      else stats.pageFail += 1;
      continue;
    }

    if (roll === 1) {
      const ads = await fetchWithTimeout(`${BASE}/api/v1/ads/all?page=1&limit=${pageLimit}`, {
        headers: { Accept: 'application/json' }
      });
      if (ads.ok) stats.adsOk += 1;
      else stats.adsFail += 1;
      continue;
    }

    const url = mediaUrls[i % mediaUrls.length];
    const result = await fetchWithTimeout(url);
    recordMedia(result);
  }
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[index];
}

async function main() {
  console.log(`Target: ${BASE}`);
  console.log(`Concurrency: ${concurrency} | Duration: ${durationSec}s | Timeout: ${timeoutMs}ms`);
  console.log('Collecting media URLs from /api/v1/ads/all ...');

  const mediaUrls = await collectMediaUrls();
  if (mediaUrls.length === 0) {
    console.error('No media URLs found — aborting.');
    process.exit(1);
  }

  console.log(`Collected ${mediaUrls.length} media URLs. Starting load...`);
  const stopAt = Date.now() + durationSec * 1000;
  const workers = Array.from({ length: concurrency }, (_, index) => worker(`w${index}`, mediaUrls, stopAt));
  await Promise.all(workers);

  const totalMedia = stats.mediaOk + stats.mediaFail;
  const failRate = totalMedia ? (stats.mediaFail / totalMedia) * 100 : 0;

  console.log('\n=== Results ===');
  console.log(`Page HTML     ok=${stats.pageOk} fail=${stats.pageFail}`);
  console.log(`Ads API       ok=${stats.adsOk} fail=${stats.adsFail}`);
  console.log(
    `Media GET     ok=${stats.mediaOk} fail=${stats.mediaFail} timeout=${stats.mediaTimeout} slow(>=5s)=${stats.mediaSlow}`
  );
  console.log(`Media bytes   ${(stats.mediaBytes / (1024 * 1024)).toFixed(1)} MB`);
  console.log(
    `Latency ms    p50=${percentile(stats.latencies, 50)} p95=${percentile(stats.latencies, 95)} p99=${percentile(stats.latencies, 99)} max=${percentile(stats.latencies, 100)}`
  );
  console.log(`Media fail %  ${failRate.toFixed(1)}%`);

  if (stats.mediaTimeout > 0 || failRate >= 5 || stats.mediaSlow > Math.max(3, totalMedia * 0.1)) {
    console.log('\nVERDICT: problem likely reproduced (timeouts/slowness under load).');
    process.exit(2);
  }

  console.log('\nVERDICT: media held up under this load profile.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
