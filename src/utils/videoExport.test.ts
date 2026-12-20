import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChatMessage, MemberStatusEvent, PlaybackConfig } from '../types/nightcord';
import {
  EXPORT_INITIAL_HOLD_MS,
  EXPORT_OUTRO_HOLD_MS,
  VIDEO_EXPORT_RESOLUTIONS,
  computeExportDimensions,
  computeExportTimelinePlan,
  computeMsgEnterStyle,
  computeRecommendedVideoBitrate,
  computeSafeExportFilename,
  detectSupportedVideoFormats,
  estimateEtaSeconds,
  evaluateMediaQueryForViewport,
  extractMatchingFontFaceBlocks,
  filterCssForViewport,
  formatEtaDuration,
  getCursorAtTimeMs,
  parseUnicodeRanges,
  textMatchesUnicodeRanges,
} from './videoExport';

function makeMessage(id: string, minute: number): ChatMessage {
  return {
    id,
    memberId: 'k',
    username: 'K',
    avatar: 'k',
    text: `msg ${id}`,
    timestamp: `23:${String(minute).padStart(2, '0')}`,
    sentAt: { year: 2026, month: 5, day: 1, hour: 23, minute },
  };
}

test('computeExportDimensions returns exact 16:9 desktop and 9:16 mobile sizes for all resolutions', () => {
  for (const res of VIDEO_EXPORT_RESOLUTIONS) {
    const desktop = computeExportDimensions('desktop', res);
    const mobile = computeExportDimensions('mobile', res);

    assert.equal(desktop.viewportWidth, 1280);
    assert.equal(desktop.viewportHeight, 720);
    assert.equal(mobile.viewportWidth, 390);
    assert.equal(mobile.viewportHeight, 693);

    // 480p uses standard 854x480 / 480x854 rounding (approx 16:9 / 9:16 within 0.005)
    assert.ok(Math.abs(desktop.width / desktop.height - 16 / 9) < 0.005, `desktop ${res}`);
    assert.ok(Math.abs(mobile.width / mobile.height - 9 / 16) < 0.005, `mobile ${res}`);
    assert.equal(desktop.width, mobile.height);
    assert.equal(desktop.height, mobile.width);
  }

  assert.deepEqual(computeExportDimensions('desktop', '1080p'), {
    width: 1920,
    height: 1080,
    viewportWidth: 1280,
    viewportHeight: 720,
  });
  assert.deepEqual(computeExportDimensions('mobile', '2160p'), {
    width: 2160,
    height: 3840,
    viewportWidth: 390,
    viewportHeight: 693,
  });
});

test('computeRecommendedVideoBitrate scales with resolution and FPS within safe bounds', () => {
  const b360 = computeRecommendedVideoBitrate(640, 360, 30);
  const b1080 = computeRecommendedVideoBitrate(1920, 1080, 30);
  const b1080_60 = computeRecommendedVideoBitrate(1920, 1080, 60);
  const b4k = computeRecommendedVideoBitrate(3840, 2160, 60);

  assert.ok(b360 >= 1_500_000);
  assert.ok(b1080 > b360);
  assert.ok(b1080_60 > b1080);
  assert.ok(b4k <= 35_000_000);
});

test('detectSupportedVideoFormats omits unsupported formats and distinguishes container vs codec', () => {
  const supportedOnly = new Set([
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/x-matroska;codecs=vp9,opus',
  ]);
  const list = detectSupportedVideoFormats((mime) => supportedOnly.has(mime));

  assert.equal(list.length, 3);
  assert.deepEqual(
    list.map((f) => f.extension),
    ['mp4', 'webm', 'mkv']
  );
  assert.equal(list[0].container, 'MP4');
  assert.equal(list[0].codecLabel, 'H.264 + AAC');
  assert.equal(list[0].label, 'MP4 (H.264 + AAC)');
  assert.equal(list.some((f) => f.container === 'MOV'), false);

  // Returns empty array when nothing is supported (never fakes formats)
  assert.deepEqual(detectSupportedVideoFormats(() => false), []);

  // Deduplicates identical display labels (e.g. multiple H.264 MIME aliases)
  const dupList = detectSupportedVideoFormats(
    (mime) => mime === 'video/mp4;codecs=avc1.42E01E' || mime === 'video/mp4;codecs=avc1'
  );
  assert.equal(dupList.length, 1);
  assert.equal(dupList[0].id, 'mp4-avc1');
  assert.equal(dupList[0].label, 'MP4 (H.264)');
});

test('computeExportTimelinePlan and getCursorAtTimeMs drive deterministic playback timing', () => {
  const messages = [makeMessage('m1', 10), makeMessage('m2', 11), makeMessage('m3', 13)];
  const events: MemberStatusEvent[] = [];
  const config: PlaybackConfig = {
    pacingMode: 'even',
    timelineSubMode: 'proportional',
    timelineScale: 60,
    evenIntervalSec: 2,
    startIndex: 0,
    anchorToToday: true,
    includeStatusEvents: false,
  };

  const plan = computeExportTimelinePlan(messages, events, config, new Date('2026-05-01T23:30:00Z'));
  assert.equal(plan.steps.length, 3);
  assert.equal(plan.initialCursor, 0);
  assert.equal(plan.events[0].timeMs, EXPORT_INITIAL_HOLD_MS);
  assert.equal(plan.events[1].timeMs, EXPORT_INITIAL_HOLD_MS + 2000);
  assert.equal(plan.events[2].timeMs, EXPORT_INITIAL_HOLD_MS + 4000);
  assert.equal(plan.totalDurationMs, EXPORT_INITIAL_HOLD_MS + 4000 + EXPORT_OUTRO_HOLD_MS);

  assert.equal(getCursorAtTimeMs(plan, 0), 0);
  assert.equal(getCursorAtTimeMs(plan, EXPORT_INITIAL_HOLD_MS), 1);
  assert.equal(getCursorAtTimeMs(plan, EXPORT_INITIAL_HOLD_MS + 1999), 1);
  assert.equal(getCursorAtTimeMs(plan, EXPORT_INITIAL_HOLD_MS + 2000), 2);
  assert.equal(getCursorAtTimeMs(plan, plan.totalDurationMs), 3);
});

test('computeMsgEnterStyle interpolates smoothly across 320ms entrance curve', () => {
  const start = computeMsgEnterStyle(0);
  const mid = computeMsgEnterStyle(160);
  const end = computeMsgEnterStyle(320);

  assert.equal(start.opacity, 0);
  assert.equal(start.translateY, 10);
  assert.ok(mid.opacity > 0.5 && mid.opacity < 1);
  assert.ok(mid.translateY > 0 && mid.translateY < 10);
  assert.deepEqual(end, { opacity: 1, translateY: 0, scale: 1 });
});

test('evaluateMediaQueryForViewport and filterCssForViewport enforce simulated device breakpoints', () => {
  assert.equal(evaluateMediaQueryForViewport('(width >= 48rem)', 1280, 720), true);
  assert.equal(evaluateMediaQueryForViewport('(width >= 48rem)', 390, 693), false);
  assert.equal(evaluateMediaQueryForViewport('(max-width: 767px)', 390, 693), true);
  assert.equal(evaluateMediaQueryForViewport('(max-width: 767px)', 1280, 720), false);
  assert.equal(evaluateMediaQueryForViewport('(orientation: portrait)', 390, 693), true);
  assert.equal(evaluateMediaQueryForViewport('(orientation: landscape)', 1280, 720), true);

  const sampleCss = `
    .base { color: white; }
    @media (width >= 48rem) { .md\\:hidden { display: none; } }
    @media (max-width: 767px) { .mobile-only { display: flex; } }
  `;
  const desktopCss = filterCssForViewport(sampleCss, 1280, 720);
  const mobileCss = filterCssForViewport(sampleCss, 390, 693);

  assert.ok(desktopCss.includes('.md\\:hidden'));
  assert.equal(desktopCss.includes('.mobile-only'), false);
  assert.equal(mobileCss.includes('.md\\:hidden'), false);
  assert.ok(mobileCss.includes('.mobile-only'));
});

test('ETA helpers and filename sanitizer handle edge cases cleanly', () => {
  assert.equal(estimateEtaSeconds(100, 0.01), null);
  assert.equal(estimateEtaSeconds(5000, 0.5), 5);
  assert.equal(estimateEtaSeconds(5000, 1), 0);

  assert.equal(formatEtaDuration(null), '--:--');
  assert.equal(formatEtaDuration(65), '1:05');
  assert.equal(formatEtaDuration(3661), '1:01:01');

  assert.equal(
    computeSafeExportFilename('作業 / 夜:25時', 'desktop', '1080p', '.mp4'),
    '作業_夜_25時_desktop_1080p.mp4'
  );
  assert.equal(
    computeSafeExportFilename('...', 'mobile', '720p', 'webm'),
    'nightcord_mobile_720p.webm'
  );
});

test('filterCssForViewport ignores @media and braces inside comments and quoted strings', () => {
  const tricky = `
    /* @media (width >= 9999px) { .fake { display: block; } } */
    .label::after { content: "} @media (max-width: 10px) {"; color: #fff; }
    @media (width >= 48rem) { .desktop-only { display: flex; } }
    @media (max-width: 767px) { .mobile-only { display: block; } }
  `;
  const desktop = filterCssForViewport(tricky, 1280, 720);
  const mobile = filterCssForViewport(tricky, 390, 693);

  assert.ok(desktop.includes('.desktop-only'));
  assert.equal(desktop.includes('.mobile-only'), false);
  assert.ok(desktop.includes('.label::after'));
  assert.equal(mobile.includes('.desktop-only'), false);
  assert.ok(mobile.includes('.mobile-only'));
});

test('unicode-range parser and font-face filter keep only subsets used in text', () => {
  const ranges = parseUnicodeRanges('U+0000-00FF, U+3040-309F, U+4E??');
  assert.equal(ranges.length, 3);
  assert.equal(textMatchesUnicodeRanges('abc', ranges), true);
  assert.equal(textMatchesUnicodeRanges('あいう', ranges), true);
  assert.equal(textMatchesUnicodeRanges('한글', ranges), false);

  const sampleFonts = `
    @font-face {
      font-family: 'Inter';
      src: url(https://fonts.gstatic.com/latin.woff2) format('woff2');
      unicode-range: U+0000-00FF;
    }
    @font-face {
      font-family: 'Noto Sans JP';
      src: url(https://fonts.gstatic.com/jp-hiragana.woff2) format('woff2');
      unicode-range: U+3040-309F;
    }
    @font-face {
      font-family: 'Noto Sans JP';
      src: url(https://fonts.gstatic.com/cyrillic.woff2) format('woff2');
      unicode-range: U+0400-04FF;
    }
  `;
  const matched = extractMatchingFontFaceBlocks(sampleFonts, 'Hello ありがと');
  assert.equal(matched.length, 2);
  assert.ok(matched[0].includes('latin.woff2'));
  assert.ok(matched[1].includes('jp-hiragana.woff2'));
});
