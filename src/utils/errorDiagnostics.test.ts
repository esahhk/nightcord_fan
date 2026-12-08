import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAdminCountError,
  analyzeAiError,
  createErrorDiagnosticReport,
  extractProviderHttpErrorDetail,
  formatDiagnosticReportText,
  maskSecretValue,
  sanitizeTextSecrets,
  sanitizeUrlForDiagnostics,
} from './errorDiagnostics';

describe('errorDiagnostics secret redaction', () => {
  it('masks API keys cleanly without exposing middle characters', () => {
    assert.equal(maskSecretValue(''), '');
    assert.equal(maskSecretValue('short'), '***');
    assert.equal(maskSecretValue('sk-proj-1234567890abcdef'), 'sk-p***cdef');
    assert.equal(maskSecretValue('AIzaSyD-exampleSecret9876'), 'AIza***9876');
  });

  it('sanitizes query parameters and credentials in URLs', () => {
    const cleaned = sanitizeUrlForDiagnostics(
      'https://user:pass@generativelanguage.googleapis.com/v1beta/models?key=AIzaSySecretToken12345&alt=sse'
    );
    assert.ok(!cleaned.includes('AIzaSySecretToken12345'));
    assert.ok(!cleaned.includes('user:pass'));
    assert.ok(cleaned.includes('key=***'));
    assert.ok(cleaned.includes('alt=sse'));
  });

  it('redacts Bearer tokens, sk-/AIza-/xai- keys, and query tokens inside raw logs', () => {
    const raw =
      'Authorization: Bearer my-super-secret-token-value | https://example.com/v1?key=plainQuerySecret | token AIzaSyAbCdEf1234567890 | err sk-testSecretKeyValue9999 | xai-1234567890abcdef';
    const safe = sanitizeTextSecrets(raw);
    assert.ok(!safe.includes('my-super-secret-token-value'));
    assert.ok(!safe.includes('plainQuerySecret'));
    assert.ok(!safe.includes('AIzaSyAbCdEf1234567890'));
    assert.ok(!safe.includes('sk-testSecretKeyValue9999'));
    assert.ok(!safe.includes('xai-1234567890abcdef'));
    assert.ok(safe.includes('Bearer ***'));
    assert.ok(safe.includes('?key=***'));
    assert.ok(safe.includes('AIza***7890'));
    assert.ok(safe.includes('sk-t***9999'));
    assert.ok(safe.includes('xai-***cdef'));
  });
});

describe('extractProviderHttpErrorDetail', () => {
  it('parses OpenAI/DeepSeek style JSON error bodies and masks leaked keys', () => {
    const body = JSON.stringify({
      error: {
        message: 'Incorrect API key provided: sk-1234567890abcdef.',
        type: 'invalid_request_error',
        code: 'invalid_api_key',
      },
    });
    const parsed = extractProviderHttpErrorDetail(body);
    assert.equal(parsed.providerType, 'invalid_request_error');
    assert.equal(parsed.providerCode, 'invalid_api_key');
    assert.ok(!parsed.message.includes('sk-1234567890abcdef'));
    assert.ok(parsed.message.includes('sk-1***cdef'));
  });

  it('parses Gemini array-wrapped error payload', () => {
    const body = JSON.stringify([
      {
        error: {
          code: 400,
          message: 'API key not valid. Please pass a valid API key.',
          status: 'INVALID_ARGUMENT',
        },
      },
    ]);
    const parsed = extractProviderHttpErrorDetail(body);
    assert.equal(parsed.providerCode, '400');
    assert.equal(parsed.providerType, 'INVALID_ARGUMENT');
    assert.ok(parsed.message.includes('API key not valid'));
  });

  it('extracts title from HTML error pages and truncates huge plain bodies', () => {
    const html = '<!doctype html><html><head><title>502 Bad Gateway</title></head><body>nginx</body></html>';
    const parsedHtml = extractProviderHttpErrorDetail(html);
    assert.equal(parsedHtml.message, '502 Bad Gateway');

    const longPlain = 'E'.repeat(900);
    const parsedLong = extractProviderHttpErrorDetail(longPlain);
    assert.equal(parsedLong.message.length, 260);
    assert.ok(parsedLong.rawSnippet.endsWith('...'));
    assert.equal(parsedLong.rawSnippet.length, 603);
  });
});

describe('analyzeAiError', () => {
  it('diagnoses missing API key, empty response, and CORS/network errors', () => {
    const noKey = analyzeAiError({ rawMessage: 'NO_API_KEY', lang: 'zh' });
    assert.equal(noKey.code, 'NO_API_KEY');
    assert.equal(noKey.category, 'config');
    assert.ok(noKey.suggestions.length >= 2);

    const empty = analyzeAiError({ rawMessage: 'EMPTY_RESPONSE', lang: 'ja' });
    assert.equal(empty.code, 'EMPTY_RESPONSE');
    assert.equal(empty.category, 'ai_api');
    assert.ok(empty.summary.includes('HTTP 200'));

    const cors = analyzeAiError({
      rawMessage: 'CORS / Network error: Failed to fetch',
      lang: 'en',
    });
    assert.equal(cors.code, 'CORS_OR_NETWORK');
    assert.equal(cors.category, 'network');
    assert.ok(cors.summary.toLowerCase().includes('cors'));
  });

  it('diagnoses HTTP 401, 402, 404, 429, 400, and 502 status codes', () => {
    assert.equal(analyzeAiError({ rawMessage: 'HTTP 401: Unauthorized', httpStatus: 401, lang: 'zh' }).code, 'HTTP_401');
    assert.equal(analyzeAiError({ rawMessage: 'HTTP 402: Insufficient Balance', httpStatus: 402, lang: 'zh' }).code, 'HTTP_402');
    assert.equal(analyzeAiError({ rawMessage: 'HTTP 404: Model not found', httpStatus: 404, lang: 'en' }).code, 'HTTP_404');
    assert.equal(analyzeAiError({ rawMessage: 'HTTP 429: Rate limit', httpStatus: 429, lang: 'ja' }).code, 'HTTP_429');
    assert.equal(analyzeAiError({ rawMessage: 'HTTP 400: Bad parameter', httpStatus: 400, lang: 'zh' }).code, 'HTTP_400');
    assert.equal(analyzeAiError({ rawMessage: 'HTTP 502: Bad Gateway', httpStatus: 502, lang: 'en' }).code, 'HTTP_502');
  });
});

describe('analyzeAdminCountError', () => {
  it('diagnoses NON_JSON, MISSING_DB_BINDING, SITE_STATS_NOT_FOUND, D1_QUERY_FAILED, and HTTP_404 clearly', () => {
    const nonJson = analyzeAdminCountError({
      code: 'NON_JSON',
      httpStatus: 200,
      contentType: 'text/html; charset=utf-8',
      rawMessage: 'NON_JSON',
      lang: 'zh',
    });
    assert.equal(nonJson.code, 'NON_JSON');
    assert.ok(nonJson.summary.includes('/api/count'));

    const missingBinding = analyzeAdminCountError({
      code: 'MISSING_DB_BINDING',
      httpStatus: 500,
      rawMessage: 'MISSING_DB_BINDING',
      lang: 'en',
    });
    assert.equal(missingBinding.code, 'MISSING_DB_BINDING');
    assert.equal(missingBinding.category, 'config');
    assert.ok(missingBinding.summary.includes('DB'));

    const notInitialized = analyzeAdminCountError({
      code: 'SITE_STATS_NOT_FOUND',
      httpStatus: 500,
      rawMessage: 'SITE_STATS_NOT_FOUND',
      lang: 'zh',
    });
    assert.equal(notInitialized.code, 'SITE_STATS_NOT_FOUND');
    assert.equal(notInitialized.category, 'config');
    assert.ok(notInitialized.summary.includes('site_stats'));

    const queryFailed = analyzeAdminCountError({
      code: 'D1_QUERY_FAILED',
      httpStatus: 500,
      apiDetail: 'no such table: site_stats',
      rawMessage: 'D1_QUERY_FAILED',
      lang: 'zh',
    });
    assert.equal(queryFailed.code, 'D1_QUERY_FAILED');
    assert.ok(queryFailed.summary.includes('no such table: site_stats'));

    const notFound = analyzeAdminCountError({
      code: 'HTTP_404',
      httpStatus: 404,
      rawMessage: 'HTTP_404',
      lang: 'ja',
    });
    assert.equal(notFound.code, 'HTTP_404');
  });
});

describe('createErrorDiagnosticReport & formatDiagnosticReportText', () => {
  it('caps recent actions at 12, preserves groups, redacts secrets, and formats full telemetry', () => {
    const report = createErrorDiagnosticReport({
      category: 'ai_api',
      title: '测试连接',
      summary: '身份验证失败',
      detail: 'API Key sk-1234567890abcdef 无效',
      technicalMessage: 'HTTP 401 with Bearer secret-token-99999999',
      whatHappened: 'Testing connection to https://example.com?key=AIzaSySecret123456',
      uiLanguage: 'zh',
      code: 'HTTP_401',
      httpStatus: 401,
      contextItems: [
        { group: 'request', label: 'Endpoint', value: 'https://example.com/v1?api_key=mySecretToken123' },
        { group: 'state', label: 'View / Mode', value: 'chat · studio' },
        { label: 'EmptyIgnored', value: '' },
      ],
      recentActions: [
        'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7',
        'A8', 'A9', 'A10', 'A11', 'A12', 'A13', 'A14',
      ],
      suggestions: ['Check key'],
      now: new Date('2026-12-06T12:00:00Z'),
    });

    assert.equal(report.recentActions.length, 12);
    assert.deepEqual(report.recentActions, [
      'A3', 'A4', 'A5', 'A6', 'A7', 'A8',
      'A9', 'A10', 'A11', 'A12', 'A13', 'A14',
    ]);
    assert.equal(report.contextItems.length, 2);
    assert.equal(report.contextItems[0].group, 'request');
    assert.equal(report.contextItems[1].group, 'state');
    assert.ok(!report.detail.includes('sk-1234567890abcdef'));
    assert.ok(!report.technicalMessage.includes('secret-token-99999999'));
    assert.ok(!report.whatHappened.includes('AIzaSySecret123456'));
    assert.ok(!report.contextItems[0].value.includes('mySecretToken123'));
    assert.ok(report.deviceInfo.visualViewport.length > 0);
    assert.ok(report.deviceInfo.outerViewport.length > 0);
    assert.ok(report.deviceInfo.hardware.length > 0);
    assert.ok(report.deviceInfo.uptime.length > 0);
    assert.ok(report.deviceInfo.storageSync.length > 0);

    const text = formatDiagnosticReportText(report, 'zh', {
      quotaSummary: '1.20 MB / 1024 MB',
      indexedDbSummary: 'nightcord_media@v1',
      nightcordBreakdown: 'conversations_v1:12.0KB',
    });
    assert.ok(text.includes('=== Nightcord 报错诊断报告 ==='));
    assert.ok(text.includes('HTTP_401 (HTTP 401)'));
    assert.ok(text.includes('Page Uptime:'));
    assert.ok(text.includes('- [request] Endpoint:'));
    assert.ok(text.includes('- Storage Quota: 1.20 MB / 1024 MB'));
    assert.ok(text.includes('- IndexedDB: nightcord_media@v1'));
    assert.ok(text.includes('[Device & Environment]'));
  });
});
