import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type {
  CharacterProfile,
  ChatMessage,
  Conversation,
  MemberStatusEvent,
  PlaybackConfig,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import { getUiText } from '../utils/i18n';
import { loadLocalMediaBlob } from '../utils/localStorageStore';
import { computePlaybackStepState } from '../utils/nightcordState';
import { drawAvatarByType, drawWorkIcon } from '../utils/canvasArt';
import {
  EXPORT_MSG_ENTER_MS,
  EXPORT_SCROLL_SLIDE_MS,
  VIDEO_EXPORT_RESOLUTIONS,
  VIDEO_EXPORT_RESOLUTION_LABELS,
  buildCompactElementSvgDataUrl,
  buildScopedExportCss,
  buildSvgFrameDataUrl,
  collectAccessibleDocumentCss,
  collectEmbeddedFontCss,
  computeCoverCropRect,
  computeExportDimensions,
  computeExportTimelinePlan,
  computeMsgEnterStyle,
  computePrebakeBudgetBytes,
  computeRecommendedVideoBitrate,
  computeSafeExportFilename,
  computeScrollSlideOffset,
  estimateEtaSeconds,
  filterCssForViewport,
  formatEtaDuration,
  getCursorAtTimeMs,
  prepareRootMediaCache,
  probeVideoExportCapabilities,
  resolveWebCodecsVideoSpec,
  selectFormatForAudioPresence,
  shouldUseHighQualitySmoothing,
  shouldUseScrollSlide,
} from '../utils/videoExport';
import { Mp4Muxer } from '../utils/mp4Muxer';
import { WebmMuxer } from '../utils/webmMuxer';
import { patchWebmDurationBlob } from '../utils/webmDuration';
import type { AvatarType } from '../types/nightcord';
import type {
  SupportedVideoFormat,
  SvgForeignObjectScaleMode,
  VideoExportFps,
  VideoExportLayout,
  VideoExportResolution,
} from '../utils/videoExport';
import { WorkChannelIcon } from './NightcordArt';
import { VideoExportStage } from './VideoExportStage';

interface VideoExportModalProps {
  lang: UiLanguage;
  playbackConfig: PlaybackConfig | null;
  conversation: Conversation;
  messages: ChatMessage[];
  statusEvents: MemberStatusEvent[];
  members: VoiceMember[];
  characters: CharacterProfile[];
  activeCharacter: CharacterProfile;
  suggestedStatusTime: { year: number; month: number; day: number; time: string };
  initialVoiceExpanded?: boolean;
  initialOfflineExpanded?: boolean;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

type ExportPhase = 'idle' | 'preparing' | 'recording' | 'done' | 'error' | 'cancelled';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

async function waitForImagesInRoot(rootEl: HTMLElement, timeoutMs = 2000): Promise<void> {
  const imgs = Array.from(rootEl.querySelectorAll('img'));
  const pending = imgs.filter((img) => !img.complete);
  if (pending.length === 0) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    let remaining = pending.length;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve();
      }
    }, timeoutMs);
    const doneOne = () => {
      remaining -= 1;
      if (remaining <= 0 && !settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve();
      }
    };
    for (const img of pending) {
      img.addEventListener('load', doneOne, { once: true });
      img.addEventListener('error', doneOne, { once: true });
    }
  });
}

function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function drawImageToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  width: number,
  height: number,
  backgroundColor: string | null,
  alpha: boolean = true
): void {
  const cCtx = canvas.getContext('2d', alpha ? undefined : { alpha: false });
  if (!cCtx) {
    return;
  }
  cCtx.imageSmoothingEnabled = true;
  cCtx.imageSmoothingQuality = 'high';
  if (backgroundColor) {
    cCtx.fillStyle = backgroundColor;
    cCtx.fillRect(0, 0, width, height);
  } else {
    cCtx.clearRect(0, 0, width, height);
  }
  cCtx.drawImage(img, 0, 0, width, height);
}

function resolveOpaqueBackgroundColor(el: HTMLElement | null, fallback = '#51476A'): string {
  let cur: HTMLElement | null = el;
  while (cur) {
    const bg = window.getComputedStyle(cur).backgroundColor;
    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
      return bg;
    }
    cur = cur.parentElement;
  }
  return fallback;
}

const VALID_AVATAR_TYPES = new Set<string>(['k', 'k-pink', 'yuki', 'enanan', 'amia']);
const STATIC_AVATAR_IMG_SRCS: Partial<Record<AvatarType, string>> = {
  amia: '/assets/avatars/amia.png',
  enanan: '/assets/avatars/enanan.png',
};

function loadDecodedImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    let settled = false;
    const finish = (val: HTMLImageElement | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const timer = window.setTimeout(() => finish(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(img)).catch(() => finish(img));
      } else {
        finish(img);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    img.src = src;
  });
}

async function loadSvgImageElement(svgDataUrl: string): Promise<HTMLImageElement> {
  // Always use data:image/svg+xml URLs (never blob: URLs) because Chromium/WebKit taint
  // the destination <canvas> when drawing <foreignObject> SVGs loaded from blob: URLs.
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => resolve(img)).catch(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => reject(new Error('SVG_FRAME_DECODE_FAILED'));
    img.src = svgDataUrl;
  });
}

function releaseCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) {
    return;
  }
  canvas.width = 0;
  canvas.height = 0;
}

function paintNativeAvatarsOnCanvas(params: {
  targetCanvas: HTMLCanvasElement;
  elements: HTMLElement[];
  originLeftVp: number;
  originTopVp: number;
  scaleX: number;
  scaleY: number;
  avatarImages: Map<string, HTMLImageElement>;
  avatarSpriteCache: Map<string, HTMLCanvasElement>;
  clipScrollContainer?: boolean;
  alpha?: boolean;
}): void {
  const {
    targetCanvas,
    elements,
    originLeftVp,
    originTopVp,
    scaleX,
    scaleY,
    avatarImages,
    avatarSpriteCache,
    clipScrollContainer = true,
    alpha = true,
  } = params;
  const tCtx =
    targetCanvas.getContext('2d', alpha ? undefined : { alpha: false }) ??
    targetCanvas.getContext('2d');
  if (!tCtx) {
    return;
  }
  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';

  const getOrCreateSprite = (
    cacheKey: string,
    pixelSize: number,
    drawFn: (sCtx: CanvasRenderingContext2D, s: number) => void
  ): HTMLCanvasElement => {
    const existing = avatarSpriteCache.get(cacheKey);
    if (existing && existing.width === pixelSize && existing.height === pixelSize) {
      return existing;
    }
    const sc = createOffscreenCanvas(pixelSize, pixelSize);
    const sCtx = sc.getContext('2d');
    if (sCtx) {
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      drawFn(sCtx, pixelSize);
    }
    if (avatarSpriteCache.size > 96) {
      avatarSpriteCache.forEach((c) => releaseCanvas(c));
      avatarSpriteCache.clear();
    }
    avatarSpriteCache.set(cacheKey, sc);
    return sc;
  };

  const paintSlot = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    // Clip to nearest genuinely scrollable container so scrolled-out avatars never bleed over headers,
    // without sub-pixel clipping on non-scrolled sidebars.
    const scrollParent = clipScrollContainer ? (el.closest('.nc-scroll') as HTMLElement | null) : null;
    const isActuallyScrollable =
      scrollParent !== null && scrollParent.scrollHeight > scrollParent.clientHeight + 1;
    const spRect = isActuallyScrollable && scrollParent ? scrollParent.getBoundingClientRect() : null;
    if (spRect) {
      if (
        rect.bottom <= spRect.top ||
        rect.top >= spRect.bottom ||
        rect.right <= spRect.left ||
        rect.left >= spRect.right
      ) {
        return;
      }
    }

    const dx = (rect.left - originLeftVp) * scaleX;
    const dy = (rect.top - originTopVp) * scaleY;
    const dw = rect.width * scaleX;
    const dh = rect.height * scaleY;
    const pixelSize = Math.max(8, Math.round(Math.max(dw, dh)));

    // Resolve cumulative opacity (e.g. offline members may dim either the avatar or an ancestor row)
    let safeOpacity = 1;
    let curOpEl: HTMLElement | null = el;
    while (curOpEl) {
      const op = Number.parseFloat(window.getComputedStyle(curOpEl).opacity || '1');
      if (Number.isFinite(op)) {
        safeOpacity *= Math.max(0, Math.min(1, op));
      }
      if (curOpEl.hasAttribute('data-nc-export-root')) {
        break;
      }
      curOpEl = curOpEl.parentElement;
    }

    const testId = el.getAttribute('data-testid') || '';
    const customMediaId = el.getAttribute('data-avatar-media-id') || '';

    tCtx.save();
    if (spRect) {
      const cx = (spRect.left - originLeftVp) * scaleX;
      const cy = (spRect.top - originTopVp) * scaleY;
      const cw = spRect.width * scaleX;
      const ch = spRect.height * scaleY;
      tCtx.beginPath();
      tCtx.rect(cx, cy, cw, ch);
      tCtx.clip();
    }
    if (safeOpacity < 0.999) {
      tCtx.globalAlpha = safeOpacity;
    }

    if (testId === 'work-channel-icon') {
      const sprite = getOrCreateSprite(`work:${pixelSize}`, pixelSize, (sCtx, s) => {
        drawWorkIcon(sCtx, s);
      });
      tCtx.drawImage(sprite, dx, dy, dw, dh);
      tCtx.restore();
      return;
    }

    const avatarTypeRaw = testId.startsWith('avatar-') ? testId.slice('avatar-'.length) : '';
    let drawn = false;

    if (avatarTypeRaw === 'custom') {
      const imgEl =
        (customMediaId ? avatarImages.get(`custom:${customMediaId}`) : undefined) ||
        (() => {
          const domImg = el.querySelector('img');
          if (!domImg) return undefined;
          const src = domImg.currentSrc || domImg.getAttribute('src') || '';
          return src ? avatarImages.get(src) : undefined;
        })();
      if (imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
        const key = `custom:${customMediaId || imgEl.src}:${pixelSize}`;
        const sprite = getOrCreateSprite(key, pixelSize, (sCtx, s) => {
          const crop = computeCoverCropRect(imgEl.naturalWidth, imgEl.naturalHeight);
          sCtx.clearRect(0, 0, s, s);
          sCtx.save();
          sCtx.beginPath();
          sCtx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
          sCtx.clip();
          sCtx.drawImage(imgEl, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, s, s);
          sCtx.restore();
        });
        tCtx.drawImage(sprite, dx, dy, dw, dh);
        drawn = true;
      }
    } else if (VALID_AVATAR_TYPES.has(avatarTypeRaw)) {
      const avatarType = avatarTypeRaw as AvatarType;
      const staticSrc = STATIC_AVATAR_IMG_SRCS[avatarType];
      const imgEl = staticSrc ? avatarImages.get(staticSrc) : undefined;
      if (imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
        const sprite = getOrCreateSprite(`img:${avatarType}:${pixelSize}`, pixelSize, (sCtx, s) => {
          const crop = computeCoverCropRect(imgEl.naturalWidth, imgEl.naturalHeight);
          sCtx.clearRect(0, 0, s, s);
          sCtx.save();
          sCtx.beginPath();
          sCtx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
          sCtx.clip();
          sCtx.drawImage(imgEl, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, s, s);
          sCtx.restore();
        });
        tCtx.drawImage(sprite, dx, dy, dw, dh);
        drawn = true;
      } else {
        const sprite = getOrCreateSprite(`vec:${avatarType}:${pixelSize}`, pixelSize, (sCtx, s) => {
          drawAvatarByType(sCtx, avatarType, s);
        });
        tCtx.drawImage(sprite, dx, dy, dw, dh);
        drawn = true;
      }
    }

    // Draw online/offline indicator dot crisply on top of the circular avatar
    const dotEl = el.querySelector('[data-status]') as HTMLElement | null;
    if (dotEl && drawn) {
      const dRect = dotEl.getBoundingClientRect();
      if (dRect.width > 0 && dRect.height > 0) {
        const status = dotEl.getAttribute('data-status');
        const dotCx = (dRect.left + dRect.width / 2 - originLeftVp) * scaleX;
        const dotCy = (dRect.top + dRect.height / 2 - originTopVp) * scaleY;
        const outerR = ((dRect.width + dRect.height) / 4) * ((scaleX + scaleY) / 2);
        const borderPx = Math.max(1.2, 2 * ((scaleX + scaleY) / 2));
        tCtx.fillStyle = '#3E365B';
        tCtx.beginPath();
        tCtx.arc(dotCx, dotCy, outerR, 0, Math.PI * 2);
        tCtx.fill();
        tCtx.fillStyle = status === 'offline' ? '#857A99' : '#55D8C1';
        tCtx.beginPath();
        tCtx.arc(dotCx, dotCy, Math.max(1, outerR - borderPx), 0, Math.PI * 2);
        tCtx.fill();
      }
    }

    tCtx.restore();
  };

  for (const container of elements) {
    if (container.matches('[data-testid^="avatar-"], [data-testid="work-channel-icon"]')) {
      paintSlot(container);
    }
    const nested = container.querySelectorAll('[data-testid^="avatar-"], [data-testid="work-channel-icon"]');
    for (let i = 0; i < nested.length; i += 1) {
      paintSlot(nested[i] as HTMLElement);
    }
  }
}

interface PrebakedMessageAction {
  kind: 'message';
  cursorAfter: number;
  timeMs: number;
  msgId: string;
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
  scrollDeltaOutPx: number;
}

interface PrebakedStatusAction {
  kind: 'status';
  cursorAfter: number;
  timeMs: number;
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PrebakedFullFrameAction {
  kind: 'full';
  cursorAfter: number;
  timeMs: number;
  canvas: HTMLCanvasElement;
}

type PrebakedAction =
  | PrebakedMessageAction
  | PrebakedStatusAction
  | PrebakedFullFrameAction;

interface ActiveVideoFallback {
  cursorAfter: number;
  timeMs: number;
  hasVideo: boolean;
}

function releasePrebakedAction(action: PrebakedAction | null | undefined): void {
  if (!action) {
    return;
  }
  releaseCanvas(action.canvas);
}

function shiftStreamUp(
  canvas: HTMLCanvasElement,
  streamRect: { x: number; y: number; w: number; h: number },
  shiftPx: number,
  bgColor: string
): void {
  const shift = Math.round(shiftPx);
  if (shift <= 0) {
    return;
  }
  const cCtx = canvas.getContext('2d');
  if (!cCtx) {
    return;
  }
  const copyH = streamRect.h - shift;
  if (copyH > 0) {
    cCtx.drawImage(
      canvas,
      streamRect.x,
      streamRect.y + shift,
      streamRect.w,
      copyH,
      streamRect.x,
      streamRect.y,
      streamRect.w,
      copyH
    );
  }
  cCtx.fillStyle = bgColor;
  const fillTop = Math.max(streamRect.y, streamRect.y + streamRect.h - shift);
  cCtx.fillRect(streamRect.x, fillTop, streamRect.w, streamRect.y + streamRect.h - fillTop);
}

export function VideoExportModal({
  lang,
  playbackConfig,
  conversation,
  messages,
  statusEvents,
  members,
  characters,
  activeCharacter,
  suggestedStatusTime,
  initialVoiceExpanded = true,
  initialOfflineExpanded = false,
  onClose,
  onNotify,
}: VideoExportModalProps) {
  const t = getUiText(lang);
  const [layout, setLayout] = useState<VideoExportLayout>('desktop');
  const [resolution, setResolution] = useState<VideoExportResolution>('720p');
  const [fps, setFps] = useState<VideoExportFps>(30);
  const [preserveAudio, setPreserveAudio] = useState(true);
  const [selectedFormatId, setSelectedFormatId] = useState<string>('');
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(true);
  const [supportedFormats, setSupportedFormats] = useState<SupportedVideoFormat[]>([]);
  const [capabilitySupported, setCapabilitySupported] = useState(true);
  const [capabilityReason, setCapabilityReason] = useState<string | null>(null);
  const [svgScaleMode, setSvgScaleMode] = useState<SvgForeignObjectScaleMode>('transform');
  const [hasAudioContext, setHasAudioContext] = useState(true);

  const [phase, setPhase] = useState<ExportPhase>('idle');
  const [progressRatio, setProgressRatio] = useState(0);
  const [etaSec, setEtaSec] = useState<number | null>(null);
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [resultInfo, setResultInfo] = useState<{
    url: string;
    filename: string;
    bytes: number;
    mimeType: string;
  } | null>(null);

  const [renderCursor, setRenderCursor] = useState<number>(0);
  const [baseNow, setBaseNow] = useState<Date>(() => new Date());

  const stageRef = useRef<HTMLDivElement | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const cancelledRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const dimensions = useMemo(
    () => computeExportDimensions(layout, resolution),
    [layout, resolution]
  );

  const plan = useMemo(() => {
    if (!playbackConfig) {
      return null;
    }
    return computeExportTimelinePlan(messages, statusEvents, playbackConfig, baseNow);
  }, [playbackConfig, messages, statusEvents, baseNow]);

  const audioCandidates = useMemo(() => {
    if (!plan) {
      return [];
    }
    const found: Array<{ mediaId: string; timeMs: number }> = [];
    for (const ev of plan.events) {
      if (ev.step.kind !== 'message') {
        continue;
      }
      const msg = messages[ev.step.messageIndex];
      if (!msg) {
        continue;
      }
      if (msg.voiceMedia?.mediaId) {
        found.push({ mediaId: msg.voiceMedia.mediaId, timeMs: ev.timeMs });
      }
      if (msg.fileMedia?.kind === 'audio' && msg.fileMedia.mediaId) {
        found.push({ mediaId: msg.fileMedia.mediaId, timeMs: ev.timeMs });
      }
    }
    return found;
  }, [plan, messages]);

  const activeFormat = useMemo(
    () => supportedFormats.find((f) => f.id === selectedFormatId) ?? supportedFormats[0] ?? null,
    [supportedFormats, selectedFormatId]
  );

  const revokeResultUrl = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
  }, []);

  const cleanupMediaResources = useCallback(() => {
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped recorder
      }
    }
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track cleanup errors
        }
      }
    }
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!playbackConfig) {
      return;
    }
    let mounted = true;
    setCapabilitiesLoading(true);
    setPhase('idle');
    setProgressRatio(0);
    setEtaSec(null);
    setErrorDetail('');
    setResultInfo(null);
    revokeResultUrl();

    const freshNow = new Date();
    setBaseNow(freshNow);
    const initialPlan = computeExportTimelinePlan(messages, statusEvents, playbackConfig, freshNow);
    setRenderCursor(initialPlan.initialCursor);

    probeVideoExportCapabilities().then((caps) => {
      if (!mounted) {
        return;
      }
      setCapabilitiesLoading(false);
      setCapabilitySupported(caps.supported);
      setCapabilityReason(caps.reason ?? null);
      setSvgScaleMode(caps.svgScaleMode);
      setHasAudioContext(caps.hasAudioContext);
      setSupportedFormats(caps.formats);
      if (caps.formats.length > 0) {
        // Both MP4 (H.264) and WebM (VP9/VP8) run on deterministic WebCodecs when available,
        // so prefer broadly compatible MP4 first and fall back to WebM VP9/VP8.
        const preferred =
          caps.formats.find((f) => f.id === 'mp4-avc3-aac') ||
          caps.formats.find((f) => f.id === 'mp4-avc1-high-51-aac') ||
          caps.formats.find((f) => f.id === 'mp4-avc1-main-42') ||
          caps.formats.find((f) => f.id === 'mp4-avc3-base-aac') ||
          caps.formats.find((f) => f.id === 'mp4-avc3') ||
          caps.formats.find((f) => f.id === 'webm-vp9-opus') ||
          caps.formats.find((f) => f.id === 'webm-vp9') ||
          caps.formats.find((f) => f.id === 'webm-vp8-opus') ||
          caps.formats[0];
        setSelectedFormatId(preferred.id);
      }
    });

    return () => {
      mounted = false;
      cancelledRef.current = true;
      cleanupMediaResources();
      revokeResultUrl();
    };
  }, [playbackConfig]);

  // Clear stale completed download when user modifies export settings
  useEffect(() => {
    if (phase === 'done' || phase === 'error' || phase === 'cancelled') {
      setPhase('idle');
      setProgressRatio(0);
      setEtaSec(null);
      setErrorDetail('');
      setResultInfo(null);
      revokeResultUrl();
    }
  }, [layout, resolution, fps, selectedFormatId, preserveAudio]);

  useEffect(() => {
    if (!playbackConfig) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && phase !== 'preparing' && phase !== 'recording') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playbackConfig, phase, onClose]);

  useEffect(() => {
    if (
      phase === 'preparing' ||
      phase === 'recording' ||
      phase === 'done' ||
      phase === 'error' ||
      phase === 'cancelled'
    ) {
      const el = modalBodyRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [phase]);

  const stageStepState = useMemo(() => {
    if (!plan || !playbackConfig) {
      return {
        messages: [] as ChatMessage[],
        members,
        hasVoiceTransition: false,
        hasOfflineTransition: false,
      };
    }
    return computePlaybackStepState(
      plan.steps,
      renderCursor,
      messages,
      members,
      playbackConfig.anchorToToday,
      baseNow
    );
  }, [plan, playbackConfig, renderCursor, messages, members, baseNow]);

  const stageConversations = useMemo(
    () => [
      {
        ...conversation,
        messages: stageStepState.messages,
      },
    ],
    [conversation, stageStepState.messages]
  );

  if (!playbackConfig || !plan) {
    return null;
  }

  const isBusy = phase === 'preparing' || phase === 'recording';
  const canStart =
    !isBusy &&
    !capabilitiesLoading &&
    capabilitySupported &&
    activeFormat !== null &&
    plan.steps.length > 0;

  const pacingSummaryText =
    playbackConfig.pacingMode === 'even'
      ? t.videoExportPacingEven(playbackConfig.evenIntervalSec)
      : playbackConfig.timelineSubMode === 'exact'
        ? t.videoExportPacingTimelineExact
        : t.videoExportPacingTimelineScale(playbackConfig.timelineScale);

  const durationFormatted = formatEtaDuration(Math.ceil(plan.totalDurationMs / 1000));

  const triggerDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify?.(filename);
  };

  const handleCancelExport = () => {
    cancelledRef.current = true;
    cleanupMediaResources();
    setPhase('cancelled');
    setEtaSec(null);
  };

  const handleClose = () => {
    cancelledRef.current = true;
    cleanupMediaResources();
    revokeResultUrl();
    onClose();
  };

  const handleStartExport = async () => {
    if (!canStart || !activeFormat || !plan) {
      return;
    }

    cancelledRef.current = false;
    revokeResultUrl();
    setResultInfo(null);
    setErrorDetail('');
    setProgressRatio(0);
    setEtaSec(null);
    setPhase('preparing');

    try {
      const stageEl = stageRef.current;
      if (!stageEl) {
        throw new Error('EXPORT_STAGE_UNAVAILABLE');
      }

      // Reset stage to initial cursor before preparing snapshots
      flushSync(() => {
        setRenderCursor(plan.initialCursor);
      });

      const rawCss = collectAccessibleDocumentCss();
      const filteredCss = filterCssForViewport(
        rawCss,
        dimensions.viewportWidth,
        dimensions.viewportHeight
      );

      // Collect unique characters actually displayed so Google Fonts unicode-range inlining stays fast & compact
      const usedText = [
        conversation.title,
        ...messages.map((m) => `${m.username}${m.text || ''}${m.timestamp}`),
        ...members.map((m) => m.name),
        '25時、ナイトコードで。作業ボイスチャットオフライン今日昨日年月日',
      ].join('');
      const fontCss = await collectEmbeddedFontCss(usedText, { maxFonts: 10, timeoutMs: 2200 });

      const precomputedStyleText = buildScopedExportCss(filteredCss, fontCss);

      // Best-effort wait for fonts & initial images/canvases
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready.catch(() => undefined),
          new Promise<void>((r) => window.setTimeout(r, 1500)),
        ]);
      }
      await waitForImagesInRoot(stageEl, 2000);
      await nextAnimationFrame();
      await nextAnimationFrame();

      if (cancelledRef.current) {
        return;
      }

      const outW = dimensions.width;
      const outH = dimensions.height;
      const vpW = dimensions.viewportWidth;
      const vpH = dimensions.viewportHeight;
      const scaleX = outW / vpW;
      const scaleY = outH / vpH;

      // Prepare target output canvas at exact resolution with alpha:false for faster captureStream readbacks
      const outputCanvas = createOffscreenCanvas(outW, outH);
      const ctx = outputCanvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('CANVAS_2D_UNAVAILABLE');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#3E365B';
      ctx.fillRect(0, 0, outW, outH);

      // Scaled RAM cap for compact sprites (96 MB <=1080p, 160 MB 1440p, 224 MB 4K)
      const MAX_PREBAKE_BYTES = computePrebakeBudgetBytes(outW, outH);
      const prebakedByCursor = new Map<number, PrebakedAction[]>();
      const fallbackVideoEvents = new Map<number, ActiveVideoFallback>();
      let prebakedBytesUsed = 0;

      const avatarImages = new Map<string, HTMLImageElement>();
      const avatarSpriteCache = new Map<string, HTMLCanvasElement>();

      const releaseAvatarCaches = () => {
        avatarSpriteCache.forEach((c) => releaseCanvas(c));
        avatarSpriteCache.clear();
        avatarImages.clear();
      };

      const releaseAllPrebaked = () => {
        prebakedByCursor.forEach((list) => list.forEach(releasePrebakedAction));
        prebakedByCursor.clear();
        prebakedBytesUsed = 0;
      };

      // Shared caches so identical images & canvas avatars aren't re-encoded redundantly
      const imageDataMap = new Map<string, string>();
      const canvasDataUrlCache = new Map<HTMLCanvasElement, string>();
      const mergeMediaCache = async (root: HTMLElement) => {
        const fresh = await prepareRootMediaCache(root);
        fresh.forEach((val, key) => imageDataMap.set(key, val));

        // Pre-decode any custom avatar <img> inside root so Canvas 2D paints them natively with zero drops
        const customHolders = root.querySelectorAll('[data-testid="avatar-custom"]');
        const avatarLoads: Promise<void>[] = [];
        for (let i = 0; i < customHolders.length; i += 1) {
          const holder = customHolders[i] as HTMLElement;
          const mediaId = holder.getAttribute('data-avatar-media-id') || '';
          const img = holder.querySelector('img');
          if (!img) continue;
          const src = img.currentSrc || img.getAttribute('src') || '';
          const cacheKey = mediaId ? `custom:${mediaId}` : src;
          if (!src || !cacheKey || avatarImages.has(cacheKey)) continue;
          avatarLoads.push(
            loadDecodedImage(src).then((decoded) => {
              if (decoded) {
                avatarImages.set(cacheKey, decoded);
                if (src !== cacheKey) {
                  avatarImages.set(src, decoded);
                }
              }
            })
          );
        }
        if (avatarLoads.length > 0) {
          await Promise.all(avatarLoads);
        }
      };

      // Preload static PNG avatars (Amia, Enanan) once for crisp Canvas 2D overlay rendering
      await Promise.all(
        Object.values(STATIC_AVATAR_IMG_SRCS)
          .filter((src): src is string => Boolean(src))
          .map(async (src) => {
            const loaded = await loadDecodedImage(src);
            if (loaded) {
              avatarImages.set(src, loaded);
            }
          })
      );

      const revealTimeByMsgId = new Map<string, number>();

      const ensureStagePinnedToBottom = (root: HTMLElement): void => {
        const streamEl = root.querySelector('[data-testid="message-stream"]') as HTMLElement | null;
        if (streamEl) {
          streamEl.style.scrollBehavior = 'auto';
          streamEl.scrollTop = streamEl.scrollHeight;
        }
      };

      const readLastMessageAnchor = (root: HTMLElement): { id: string; topInStream: number } | null => {
        const streamEl = root.querySelector('[data-testid="message-stream"]') as HTMLElement | null;
        if (!streamEl) {
          return null;
        }
        const msgNodes = streamEl.querySelectorAll('[data-message-id]');
        if (msgNodes.length === 0) {
          return null;
        }
        const lastEl = msgNodes[msgNodes.length - 1] as HTMLElement;
        const id = lastEl.getAttribute('data-message-id');
        if (!id) {
          return null;
        }
        const sRect = streamEl.getBoundingClientRect();
        const mRect = lastEl.getBoundingClientRect();
        return { id, topInStream: mRect.top - sRect.top };
      };

      const readStreamMetrics = (root: HTMLElement) => {
        const streamEl = root.querySelector('[data-testid="message-stream"]') as HTMLElement | null;
        if (!streamEl) {
          return null;
        }
        const rootRect = root.getBoundingClientRect();
        const sRect = streamEl.getBoundingClientRect();
        const x = Math.max(0, Math.floor((sRect.left - rootRect.left) * scaleX));
        const y = Math.max(0, Math.floor((sRect.top - rootRect.top) * scaleY));
        const x1 = Math.min(outW, Math.ceil((sRect.right - rootRect.left) * scaleX));
        const y1 = Math.min(outH, Math.ceil((sRect.bottom - rootRect.top) * scaleY));
        const cs = window.getComputedStyle(streamEl);
        return {
          el: streamEl,
          rootRect,
          sRect,
          rect: x1 > x && y1 > y ? { x, y, w: x1 - x, h: y1 - y } : null,
          bgColor: resolveOpaqueBackgroundColor(streamEl, '#51476A'),
          heightVp: sRect.height,
          widthVp: sRect.width,
          paddingLeft: cs.paddingLeft,
          paddingRight: cs.paddingRight,
          gap: cs.rowGap && cs.rowGap !== 'normal' ? cs.rowGap : cs.gap || '15px',
        };
      };

      // 1. Render initial crisp settled frame at plan.initialCursor (avatars painted natively in Canvas 2D!)
      ensureStagePinnedToBottom(stageEl);
      await mergeMediaCache(stageEl);
      const initialSvgUrl = buildSvgFrameDataUrl({
        rootEl: stageEl,
        viewportWidth: vpW,
        viewportHeight: vpH,
        outputWidth: outW,
        outputHeight: outH,
        filteredCss,
        precomputedStyleText,
        imageDataMap,
        canvasDataUrlCache,
        stripNativeAvatars: true,
        scaleMode: svgScaleMode,
      });
      const initialImg = await loadSvgImageElement(initialSvgUrl);
      const rollingCanvas = createOffscreenCanvas(outW, outH);
      drawImageToCanvas(rollingCanvas, initialImg, outW, outH, '#3E365B', false);
      const initRootRect = stageEl.getBoundingClientRect();
      paintNativeAvatarsOnCanvas({
        targetCanvas: rollingCanvas,
        elements: [stageEl],
        originLeftVp: initRootRect.left,
        originTopVp: initRootRect.top,
        scaleX,
        scaleY,
        avatarImages,
        avatarSpriteCache,
        alpha: false,
      });
      ctx.drawImage(rollingCanvas, 0, 0, outW, outH);

      const initialStreamMetrics = readStreamMetrics(stageEl);
      const streamRect = initialStreamMetrics?.rect ?? null;
      const streamBgColor = initialStreamMetrics?.bgColor ?? '#51476A';

      let prevAnchor = readLastMessageAnchor(stageEl);
      let prevCursor = plan.initialCursor;
      let anyVideoEncountered = stageEl.querySelector('video') !== null;

      // 2. Pre-bake compact sprites (1 small SVG per message row / sidebar snapshot!) during `preparing`
      // so the live 60fps recording loop runs with ZERO SVG decodes and ZERO frame stalls!
      for (let evIdx = 0; evIdx < plan.events.length; evIdx += 1) {
        if (cancelledRef.current) {
          releaseCanvas(rollingCanvas);
          releaseAllPrebaked();
          releaseAvatarCaches();
          return;
        }
        const ev = plan.events[evIdx];
        const msgObj = ev.step.kind === 'message' ? messages[ev.step.messageIndex] : undefined;
        if (msgObj) {
          revealTimeByMsgId.set(msgObj.id, ev.timeMs);
        }

        // Stop pre-baking beyond RAM cap (fallback full-frame baker handles remainder if huge 4K video)
        if (prebakedBytesUsed >= MAX_PREBAKE_BYTES) {
          fallbackVideoEvents.set(ev.cursorAfter, {
            cursorAfter: ev.cursorAfter,
            timeMs: ev.timeMs,
            hasVideo: false,
          });
          continue;
        }

        flushSync(() => {
          setRenderCursor(ev.cursorAfter);
        });
        await nextAnimationFrame();
        const curStageEl = stageRef.current;
        if (!curStageEl) {
          continue;
        }
        await waitForImagesInRoot(curStageEl, 1200);
        ensureStagePinnedToBottom(curStageEl);
        await mergeMediaCache(curStageEl);
        canvasDataUrlCache.clear();

        if (curStageEl.querySelector('video') !== null) {
          anyVideoEncountered = true;
        }
        if (anyVideoEncountered) {
          fallbackVideoEvents.set(ev.cursorAfter, {
            cursorAfter: ev.cursorAfter,
            timeMs: ev.timeMs,
            hasVideo: true,
          });
          prevCursor = ev.cursorAfter;
          prevAnchor = readLastMessageAnchor(curStageEl);
          continue;
        }

        const bucket: PrebakedAction[] = prebakedByCursor.get(ev.cursorAfter) ?? [];

        if (ev.step.kind === 'status' && layout === 'desktop') {
          const asideEl = curStageEl.querySelector('aside') as HTMLElement | null;
          if (asideEl) {
            const rRect = curStageEl.getBoundingClientRect();
            const aRect = asideEl.getBoundingClientRect();
            const sx = Math.max(0, Math.round((aRect.left - rRect.left) * scaleX));
            const sy = Math.max(0, Math.round((aRect.top - rRect.top) * scaleY));
            const sw = Math.max(1, Math.round(aRect.width * scaleX));
            const sh = Math.max(1, Math.round(aRect.height * scaleY));
            const sidebarSvg = buildCompactElementSvgDataUrl({
              rootEl: curStageEl,
              elements: [asideEl],
              viewportBoxWidth: Math.max(1, Math.round(aRect.width)),
              viewportBoxHeight: Math.max(1, Math.round(aRect.height)),
              outputWidth: sw,
              outputHeight: sh,
              precomputedStyleText,
              imageDataMap,
              canvasDataUrlCache,
              containerStyle: {
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: resolveOpaqueBackgroundColor(asideEl, '#322B4A'),
              },
              stripNativeAvatars: true,
              scaleMode: svgScaleMode,
            });
            const sImg = await loadSvgImageElement(sidebarSvg);
            const sCanvas = createOffscreenCanvas(sw, sh);
            drawImageToCanvas(sCanvas, sImg, sw, sh, resolveOpaqueBackgroundColor(asideEl, '#322B4A'));
            paintNativeAvatarsOnCanvas({
              targetCanvas: sCanvas,
              elements: [asideEl],
              originLeftVp: aRect.left,
              originTopVp: aRect.top,
              scaleX: sw / Math.max(1, aRect.width),
              scaleY: sh / Math.max(1, aRect.height),
              avatarImages,
              avatarSpriteCache,
            });
            prebakedBytesUsed += sw * sh * 4;
            bucket.push({
              kind: 'status',
              cursorAfter: ev.cursorAfter,
              timeMs: ev.timeMs,
              canvas: sCanvas,
              x: sx,
              y: sy,
              w: sw,
              h: sh,
            });
          }
        } else if (ev.step.kind === 'message' && msgObj) {
          const sm = readStreamMetrics(curStageEl);
          const rowEl = curStageEl.querySelector(`[data-message-id="${msgObj.id}"]`) as HTMLElement | null;
          const divEl = curStageEl.querySelector(
            `[data-divider-for-message-id="${msgObj.id}"]`
          ) as HTMLElement | null;

          let scrollDeltaOutPx = 0;
          if (prevAnchor && sm) {
            const prevElNow = curStageEl.querySelector(
              `[data-message-id="${prevAnchor.id}"]`
            ) as HTMLElement | null;
            if (prevElNow) {
              const newTopInStream = prevElNow.getBoundingClientRect().top - sm.sRect.top;
              const deltaVp = prevAnchor.topInStream - newTopInStream;
              if (deltaVp > 0.5) {
                if (shouldUseScrollSlide(deltaVp, sm.heightVp)) {
                  scrollDeltaOutPx = Math.round(deltaVp * scaleY);
                } else {
                  // Giant message jump (>90% viewport height): bake a single full frame for crisp swap
                  const fullSvg = buildSvgFrameDataUrl({
                    rootEl: curStageEl,
                    viewportWidth: vpW,
                    viewportHeight: vpH,
                    outputWidth: outW,
                    outputHeight: outH,
                    filteredCss,
                    precomputedStyleText,
                    imageDataMap,
                    canvasDataUrlCache,
                    stripNativeAvatars: true,
                    scaleMode: svgScaleMode,
                  });
                  const fImg = await loadSvgImageElement(fullSvg);
                  const fCanvas = createOffscreenCanvas(outW, outH);
                  drawImageToCanvas(fCanvas, fImg, outW, outH, '#3E365B', false);
                  const fRootRect = curStageEl.getBoundingClientRect();
                  paintNativeAvatarsOnCanvas({
                    targetCanvas: fCanvas,
                    elements: [curStageEl],
                    originLeftVp: fRootRect.left,
                    originTopVp: fRootRect.top,
                    scaleX,
                    scaleY,
                    avatarImages,
                    avatarSpriteCache,
                    alpha: false,
                  });
                  prebakedBytesUsed += outW * outH * 4;
                  bucket.push({
                    kind: 'full',
                    cursorAfter: ev.cursorAfter,
                    timeMs: ev.timeMs,
                    canvas: fCanvas,
                  });
                  prebakedByCursor.set(ev.cursorAfter, bucket);
                  prevCursor = ev.cursorAfter;
                  prevAnchor = readLastMessageAnchor(curStageEl);
                  continue;
                }
              }
            }
          }

          if (rowEl && sm && sm.rect) {
            const els: HTMLElement[] = [];
            if (divEl) els.push(divEl);
            els.push(rowEl);

            const r0 = els[0].getBoundingClientRect();
            const rLast = els[els.length - 1].getBoundingClientRect();
            const unionTop = Math.min(r0.top, rLast.top);
            const unionBottom = Math.max(r0.bottom, rLast.bottom);
            const padVpY = 8;
            const boxWidthVp = sm.widthVp;
            const boxHeightVp = Math.max(1, unionBottom - unionTop + padVpY * 2);
            const spriteW = Math.max(1, Math.round(boxWidthVp * scaleX));
            const spriteH = Math.max(1, Math.round(boxHeightVp * scaleY));
            const spriteX = sm.rect.x;
            const spriteY = Math.round((unionTop - sm.rootRect.top - padVpY) * scaleY);

            const rowSvg = buildCompactElementSvgDataUrl({
              rootEl: curStageEl,
              elements: els,
              viewportBoxWidth: boxWidthVp,
              viewportBoxHeight: boxHeightVp,
              outputWidth: spriteW,
              outputHeight: spriteH,
              precomputedStyleText,
              imageDataMap,
              canvasDataUrlCache,
              containerStyle: {
                display: 'flex',
                flexDirection: 'column',
                gap: sm.gap,
                paddingTop: `${padVpY}px`,
                paddingRight: sm.paddingRight,
                paddingBottom: `${padVpY}px`,
                paddingLeft: sm.paddingLeft,
                backgroundColor: 'transparent',
              },
              stripNativeAvatars: true,
              scaleMode: svgScaleMode,
            });
            const rowImg = await loadSvgImageElement(rowSvg);
            const rowCanvas = createOffscreenCanvas(spriteW, spriteH);
            drawImageToCanvas(rowCanvas, rowImg, spriteW, spriteH, null);
            paintNativeAvatarsOnCanvas({
              targetCanvas: rowCanvas,
              elements: els,
              originLeftVp: sm.sRect.left,
              originTopVp: unionTop - padVpY,
              scaleX: spriteW / Math.max(1, boxWidthVp),
              scaleY: spriteH / Math.max(1, boxHeightVp),
              avatarImages,
              avatarSpriteCache,
              clipScrollContainer: false,
            });
            prebakedBytesUsed += spriteW * spriteH * 4;

            bucket.push({
              kind: 'message',
              cursorAfter: ev.cursorAfter,
              timeMs: ev.timeMs,
              msgId: msgObj.id,
              canvas: rowCanvas,
              x: spriteX,
              y: spriteY,
              w: spriteW,
              h: spriteH,
              centerX: spriteX + spriteW / 2,
              centerY: spriteY + spriteH / 2,
              scrollDeltaOutPx,
            });
          }
        }

        if (bucket.length > 0) {
          prebakedByCursor.set(ev.cursorAfter, bucket);
        }
        prevCursor = ev.cursorAfter;
        prevAnchor = readLastMessageAnchor(curStageEl);
      }

      if (cancelledRef.current) {
        releaseCanvas(rollingCanvas);
        releaseAllPrebaked();
        releaseAvatarCaches();
        return;
      }

      // Reset DOM cursor silently only if live video fallback might need it
      if (anyVideoEncountered || fallbackVideoEvents.size > 0) {
        flushSync(() => {
          setRenderCursor(plan.initialCursor);
        });
      }
      void prevCursor;

      const decodedAudioTracks: Array<{ buffer: AudioBuffer; startSec: number }> = [];
      let audioCtx: AudioContext | null = null;
      let audioDest: MediaStreamAudioDestinationNode | null = null;

      if (preserveAudio && hasAudioContext && audioCandidates.length > 0) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          audioCtxRef.current = audioCtx;
          audioDest = audioCtx.createMediaStreamDestination();
          for (const item of audioCandidates) {
            if (cancelledRef.current) {
              releaseCanvas(rollingCanvas);
              releaseAllPrebaked();
              cleanupMediaResources();
              return;
            }
            try {
              const blob = await loadLocalMediaBlob(item.mediaId);
              if (!blob) {
                continue;
              }
              const arr = await blob.arrayBuffer();
              const buffer = await audioCtx.decodeAudioData(arr);
              decodedAudioTracks.push({
                buffer,
                startSec: item.timeMs / 1000,
              });
            } catch {
              // Skip individual undecodable audio attachments cleanly
            }
          }
          if (decodedAudioTracks.length > 0) {
            // Audio destination track is attached below if using MediaRecorder fallback
          }
        }
      }

      if (cancelledRef.current) {
        releaseCanvas(rollingCanvas);
        releaseAllPrebaked();
        releaseAvatarCaches();
        cleanupMediaResources();
        return;
      }

      const hasAudioTrack = decodedAudioTracks.length > 0;
      const effectiveFormat = selectFormatForAudioPresence(
        activeFormat,
        supportedFormats,
        hasAudioTrack
      );
      const bitrate = computeRecommendedVideoBitrate(outW, outH, fps);

      // Check deterministic WebCodecs support for MP4 (H.264) & WebM/MKV (VP9/VP8)
      // (zero dropped frames, exact 60fps CFR animation, fast-start seeking!)
      const webCodecsSpec =
        typeof VideoEncoder === 'function' && typeof VideoFrame === 'function'
          ? resolveWebCodecsVideoSpec(effectiveFormat, outW, outH, fps)
          : null;

      let chosenVideoConfig: VideoEncoderConfig | null = null;
      let canEncodeSelectedAudio = false;
      const audioSampleRate = 48000;
      const audioChannels = 2;

      if (webCodecsSpec) {
        if (hasAudioTrack && typeof AudioEncoder === 'function' && typeof AudioData === 'function') {
          const audioCodec = webCodecsSpec.kind === 'mp4' ? 'mp4a.40.2' : 'opus';
          try {
            const audioSup = await AudioEncoder.isConfigSupported({
              codec: audioCodec,
              sampleRate: audioSampleRate,
              numberOfChannels: audioChannels,
              bitrate: 128_000,
            });
            canEncodeSelectedAudio = Boolean(audioSup.supported);
          } catch {
            canEncodeSelectedAudio = false;
          }
        }

        // Only skip WebCodecs for MP4 when audio MUST be preserved and the platform lacks an AAC encoder
        const skipForMissingAac =
          webCodecsSpec.kind === 'mp4' && hasAudioTrack && !canEncodeSelectedAudio;

        if (!skipForMissingAac) {
          outerCfg: for (const codecStr of webCodecsSpec.encoderCodecs) {
            const baseCfg: VideoEncoderConfig = {
              codec: codecStr,
              width: outW,
              height: outH,
              bitrate,
              framerate: fps,
              ...(webCodecsSpec.kind === 'mp4' ? { avc: { format: 'avc' as const } } : {}),
            };
            const candidates: VideoEncoderConfig[] = [
              { ...baseCfg, latencyMode: 'quality' },
              baseCfg,
            ];
            for (const cfg of candidates) {
              try {
                const sup = await VideoEncoder.isConfigSupported(cfg);
                if (sup.supported) {
                  chosenVideoConfig = cfg;
                  break outerCfg;
                }
              } catch {
                // Try next candidate config
              }
            }
          }
        }
      }

      if (webCodecsSpec && chosenVideoConfig) {
        setPhase('recording');
        const exportWallStart = performance.now();
        const includeAudioInMux = hasAudioTrack && canEncodeSelectedAudio;

        const webmMuxer =
          webCodecsSpec.kind === 'webm'
            ? new WebmMuxer({
                docType: webCodecsSpec.docType,
                videoCodecId: webCodecsSpec.videoCodecId,
                width: outW,
                height: outH,
                frameRate: fps,
                hasAudio: includeAudioInMux,
                audioSampleRate,
                audioChannels,
              })
            : null;

        let mp4AvcDescription: Uint8Array | null = null;
        let mp4AudioConfig: Uint8Array | undefined;
        const pendingMp4Video: Array<{
          data: Uint8Array;
          timestampUs: number;
          durationUs: number;
          keyFrame: boolean;
        }> = [];
        const pendingMp4Audio: Array<{
          data: Uint8Array;
          timestampUs: number;
          durationUs: number;
        }> = [];

        const copyDecoderDesc = (desc: AllowSharedBufferSource | undefined): Uint8Array | null => {
          if (!desc) return null;
          if (ArrayBuffer.isView(desc)) {
            const out = new Uint8Array(desc.byteLength);
            out.set(new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength));
            return out;
          }
          const src = new Uint8Array(desc);
          const out = new Uint8Array(src.byteLength);
          out.set(src);
          return out;
        };

        let videoEncoderError: Error | null = null;
        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => {
            const bytes = new Uint8Array(chunk.byteLength);
            chunk.copyTo(bytes);
            if (webmMuxer) {
              webmMuxer.addVideoChunk(bytes, chunk.timestamp, chunk.type === 'key');
            } else {
              if (!mp4AvcDescription && meta?.decoderConfig?.description) {
                mp4AvcDescription = copyDecoderDesc(meta.decoderConfig.description);
              }
              pendingMp4Video.push({
                data: bytes,
                timestampUs: chunk.timestamp,
                durationUs: chunk.duration ?? Math.round(1_000_000 / fps),
                keyFrame: chunk.type === 'key',
              });
            }
          },
          error: (err) => {
            videoEncoderError = err instanceof Error ? err : new Error(String(err));
          },
        });
        videoEncoder.configure(chosenVideoConfig);

        const waitVideoQueue = async (maxQueue: number) => {
          while (!cancelledRef.current && !videoEncoderError && videoEncoder.encodeQueueSize > maxQueue) {
            await new Promise<void>((r) => window.setTimeout(r, 8));
          }
        };

        const syncVideosForWebCodecs = async (root: HTMLElement, currentMs: number): Promise<boolean> => {
          const videoEls = Array.from(root.querySelectorAll('video'));
          if (videoEls.length === 0) return false;
          let anyActive = false;
          for (const vid of videoEls) {
            if (vid.readyState < 1 || !Number.isFinite(vid.duration) || vid.duration <= 0) continue;
            const msgRow = vid.closest('[data-message-id]');
            const msgId = msgRow?.getAttribute('data-message-id') ?? '';
            const revealMs = revealTimeByMsgId.get(msgId) ?? 0;
            const targetSec = Math.min(Math.max(0, (currentMs - revealMs) / 1000), vid.duration);
            if (Math.abs(vid.currentTime - targetSec) > 0.04) {
              anyActive = true;
              await new Promise<void>((resolve) => {
                let done = false;
                const finish = () => { if (!done) { done = true; resolve(); } };
                const timer = window.setTimeout(finish, 180);
                vid.addEventListener('seeked', () => { window.clearTimeout(timer); finish(); }, { once: true });
                try { vid.currentTime = targetSec; } catch { window.clearTimeout(timer); finish(); }
              });
            } else if (targetSec < vid.duration - 0.05) {
              anyActive = true;
            }
          }
          return anyActive;
        };

        const commitActionWc = (action: PrebakedMessageAction) => {
          const rCtx = rollingCanvas.getContext('2d', { alpha: false });
          if (!rCtx) { releaseCanvas(action.canvas); return; }
          rCtx.imageSmoothingEnabled = true;
          rCtx.imageSmoothingQuality = 'high';
          if (streamRect) {
            rCtx.save();
            rCtx.beginPath();
            rCtx.rect(streamRect.x, streamRect.y, streamRect.w, streamRect.h);
            rCtx.clip();
            if (action.scrollDeltaOutPx > 0) {
              shiftStreamUp(rollingCanvas, streamRect, action.scrollDeltaOutPx, streamBgColor);
            }
            rCtx.drawImage(action.canvas, action.x, action.y, action.w, action.h);
            rCtx.restore();
          } else {
            rCtx.drawImage(action.canvas, action.x, action.y, action.w, action.h);
          }
          releaseCanvas(action.canvas);
        };

        const applyInstantActionWc = (action: PrebakedAction) => {
          const rCtx = rollingCanvas.getContext('2d', { alpha: false });
          if (!rCtx) { releaseCanvas(action.canvas); return; }
          rCtx.imageSmoothingEnabled = true;
          rCtx.imageSmoothingQuality = 'high';
          if (action.kind === 'status') {
            rCtx.drawImage(action.canvas, action.x, action.y, action.w, action.h);
            releaseCanvas(action.canvas);
          } else if (action.kind === 'full') {
            rCtx.drawImage(action.canvas, 0, 0, outW, outH);
            releaseCanvas(action.canvas);
          } else {
            commitActionWc(action);
          }
        };

        const drawAnimFrameWc = (action: PrebakedMessageAction, currentMs: number): boolean => {
          const age = currentMs - action.timeMs;
          const remainingScrollOut =
            action.scrollDeltaOutPx > 0
              ? computeScrollSlideOffset(action.scrollDeltaOutPx, age, EXPORT_SCROLL_SLIDE_MS)
              : 0;
          const enterDone = age >= EXPORT_MSG_ENTER_MS;
          const scrollDone = remainingScrollOut <= 0.25;
          if (enterDone && scrollDone) return false;

          if (streamRect) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(streamRect.x, streamRect.y, streamRect.w, streamRect.h);
            ctx.clip();
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = shouldUseHighQualitySmoothing(true, outW, outH) ? 'high' : 'medium';
            if (action.scrollDeltaOutPx > 0) {
              const moved = Math.round(action.scrollDeltaOutPx - remainingScrollOut);
              if (moved > 0) {
                const srcH = streamRect.h - moved;
                if (srcH > 0) {
                  ctx.drawImage(rollingCanvas, streamRect.x, streamRect.y + moved, streamRect.w, srcH, streamRect.x, streamRect.y, streamRect.w, srcH);
                }
                ctx.fillStyle = streamBgColor;
                const fillTop = Math.max(streamRect.y, streamRect.y + streamRect.h - moved);
                ctx.fillRect(streamRect.x, fillTop, streamRect.w, streamRect.y + streamRect.h - fillTop);
              } else {
                ctx.drawImage(rollingCanvas, streamRect.x, streamRect.y, streamRect.w, streamRect.h, streamRect.x, streamRect.y, streamRect.w, streamRect.h);
              }
            } else {
              ctx.drawImage(rollingCanvas, action.x, action.y, action.w, action.h, action.x, action.y, action.w, action.h);
            }
          } else {
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
          }

          const style = computeMsgEnterStyle(Math.max(0, age));
          if (style.opacity > 0.001) {
            ctx.save();
            ctx.globalAlpha = style.opacity;
            ctx.translate(action.centerX, action.centerY + remainingScrollOut + style.translateY * scaleY);
            ctx.scale(style.scale, style.scale);
            ctx.drawImage(action.canvas, action.x - action.centerX, action.y - action.centerY, action.w, action.h);
            ctx.restore();
          }

          if (streamRect) ctx.restore();
          return true;
        };

        const totalFrames = Math.max(1, Math.ceil((plan.totalDurationMs * fps) / 1000));
        const frameDurationUs = Math.round(1_000_000 / fps);
        const keyFrameIntervalFrames = Math.max(fps, fps * 2);
        const idleStrideFrames = Math.max(1, Math.round(fps / 6));

        let currentCursorWc = plan.initialCursor;
        let activeAnimMsgWc: PrebakedMessageAction | null = null;
        let activeFallbackWc: ActiveVideoFallback | null = null;
        let frameDirtyWc = true;
        let lastEncodedFrameIdx = -1;
        let lastKeyFrameIdx = -1;
        let lastUiUpdateWc = 0;

        for (let fi = 0; fi <= totalFrames && !cancelledRef.current && !videoEncoderError; fi += 1) {
          const currentMs = Math.min(plan.totalDurationMs, (fi * 1000) / fps);
          const nextCursor = getCursorAtTimeMs(plan, currentMs);
          const isFirst = fi === 0;
          const isLast = fi === totalFrames;

          if (nextCursor !== currentCursorWc) {
            if (activeAnimMsgWc) {
              commitActionWc(activeAnimMsgWc);
              activeAnimMsgWc = null;
              frameDirtyWc = true;
            }
            const stepCursors: number[] = [];
            for (const ev of plan.events) {
              if (ev.cursorAfter > currentCursorWc && ev.cursorAfter <= nextCursor) {
                stepCursors.push(ev.cursorAfter);
              }
            }
            for (let sIdx = 0; sIdx < stepCursors.length; sIdx += 1) {
              const c = stepCursors[sIdx];
              const isLastStep = sIdx === stepCursors.length - 1;
              const actions = prebakedByCursor.get(c);
              if (actions && actions.length > 0) {
                prebakedByCursor.delete(c);
                for (let aIdx = 0; aIdx < actions.length; aIdx += 1) {
                  const act = actions[aIdx];
                  const isFinalAct = isLastStep && aIdx === actions.length - 1;
                  if (isFinalAct && act.kind === 'message') {
                    activeAnimMsgWc = act;
                    frameDirtyWc = true;
                  } else {
                    applyInstantActionWc(act);
                    frameDirtyWc = true;
                  }
                }
              } else {
                const fb = fallbackVideoEvents.get(c);
                if (fb) {
                  activeFallbackWc = fb;
                  if (isLastStep) {
                    flushSync(() => { setRenderCursor(c); });
                    await nextAnimationFrame();
                    if (stageRef.current) {
                      await waitForImagesInRoot(stageRef.current, 1000);
                      ensureStagePinnedToBottom(stageRef.current);
                      await mergeMediaCache(stageRef.current);
                      const fbSvg = buildSvgFrameDataUrl({
                        rootEl: stageRef.current,
                        viewportWidth: vpW,
                        viewportHeight: vpH,
                        outputWidth: outW,
                        outputHeight: outH,
                        filteredCss,
                        precomputedStyleText,
                        imageDataMap,
                        canvasDataUrlCache,
                        stripNativeAvatars: true,
                        scaleMode: svgScaleMode,
                      });
                      const fbImg = await loadSvgImageElement(fbSvg);
                      drawImageToCanvas(rollingCanvas, fbImg, outW, outH, '#3E365B', false);
                      const fbRect = stageRef.current.getBoundingClientRect();
                      paintNativeAvatarsOnCanvas({
                        targetCanvas: rollingCanvas,
                        elements: [stageRef.current],
                        originLeftVp: fbRect.left,
                        originTopVp: fbRect.top,
                        scaleX,
                        scaleY,
                        avatarImages,
                        avatarSpriteCache,
                        alpha: false,
                      });
                      frameDirtyWc = true;
                    }
                  }
                }
              }
            }
            currentCursorWc = nextCursor;
            if (frameDirtyWc) {
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
            }
          }

          let shouldEncode = isFirst || isLast || frameDirtyWc;
          if (activeAnimMsgWc) {
            const stillGoing = drawAnimFrameWc(activeAnimMsgWc, currentMs);
            if (!stillGoing) {
              commitActionWc(activeAnimMsgWc);
              activeAnimMsgWc = null;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
            }
            shouldEncode = true;
            frameDirtyWc = false;
          } else if (activeFallbackWc?.hasVideo && stageRef.current) {
            const vidActive = await syncVideosForWebCodecs(stageRef.current, currentMs);
            if (vidActive) {
              const vSvg = buildSvgFrameDataUrl({
                rootEl: stageRef.current,
                viewportWidth: vpW,
                viewportHeight: vpH,
                outputWidth: outW,
                outputHeight: outH,
                filteredCss,
                precomputedStyleText,
                imageDataMap,
                canvasDataUrlCache,
                stripNativeAvatars: true,
                scaleMode: svgScaleMode,
              });
              const vImg = await loadSvgImageElement(vSvg);
              drawImageToCanvas(rollingCanvas, vImg, outW, outH, '#3E365B', false);
              const vRect = stageRef.current.getBoundingClientRect();
              paintNativeAvatarsOnCanvas({
                targetCanvas: rollingCanvas,
                elements: [stageRef.current],
                originLeftVp: vRect.left,
                originTopVp: vRect.top,
                scaleX,
                scaleY,
                avatarImages,
                avatarSpriteCache,
                alpha: false,
              });
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
              shouldEncode = true;
              frameDirtyWc = false;
            } else if (frameDirtyWc) {
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
              shouldEncode = true;
              frameDirtyWc = false;
            }
          } else if (isLast) {
            if (prebakedByCursor.size > 0) {
              const remaining = Array.from(prebakedByCursor.entries()).sort((a, b) => a[0] - b[0]);
              for (const [, actions] of remaining) {
                for (const act of actions) applyInstantActionWc(act);
              }
              prebakedByCursor.clear();
            }
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
            frameDirtyWc = false;
            shouldEncode = true;
          } else if (frameDirtyWc) {
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
            frameDirtyWc = false;
          } else if (fi - lastEncodedFrameIdx >= idleStrideFrames) {
            shouldEncode = true;
          }

          if (shouldEncode) {
            await waitVideoQueue(6);
            if (cancelledRef.current || videoEncoderError) break;
            const timestampUs = Math.round(currentMs * 1000);
            const isKey = isFirst || fi - lastKeyFrameIdx >= keyFrameIntervalFrames;
            const frame = new VideoFrame(outputCanvas, {
              timestamp: timestampUs,
              duration: frameDurationUs,
            });
            videoEncoder.encode(frame, { keyFrame: isKey });
            frame.close();
            lastEncodedFrameIdx = fi;
            if (isKey) {
              lastKeyFrameIdx = fi;
            }
          }

          const ratio = Math.min(1, fi / totalFrames);
          const nowUi = performance.now();
          if (nowUi - lastUiUpdateWc >= 100 || isLast) {
            lastUiUpdateWc = nowUi;
            setProgressRatio(includeAudioInMux ? ratio * 0.92 : ratio);
            setEtaSec(estimateEtaSeconds(nowUi - exportWallStart, ratio));
            await new Promise<void>((r) => window.setTimeout(r, 0));
          }
        }

        if (cancelledRef.current) {
          releasePrebakedAction(activeAnimMsgWc);
          releaseCanvas(rollingCanvas);
          releaseAllPrebaked();
          releaseAvatarCaches();
          try { videoEncoder.close(); } catch { /* ignore */ }
          cleanupMediaResources();
          return;
        }
        if (videoEncoderError) {
          releasePrebakedAction(activeAnimMsgWc);
          releaseCanvas(rollingCanvas);
          releaseAllPrebaked();
          releaseAvatarCaches();
          try { videoEncoder.close(); } catch { /* ignore */ }
          cleanupMediaResources();
          throw videoEncoderError;
        }

        await videoEncoder.flush();
        videoEncoder.close();

        // Deterministically mix & encode audio tracks (Opus for WebM/MKV, AAC-LC for MP4)
        if (includeAudioInMux && !cancelledRef.current) {
          try {
            const totalSamples = Math.max(
              audioSampleRate,
              Math.ceil((plan.totalDurationMs / 1000) * audioSampleRate)
            );
            const offlineCtx = new OfflineAudioContext(audioChannels, totalSamples, audioSampleRate);
            for (const track of decodedAudioTracks) {
              const srcNode = offlineCtx.createBufferSource();
              srcNode.buffer = track.buffer;
              srcNode.connect(offlineCtx.destination);
              srcNode.start(Math.max(0, track.startSec));
            }
            const rendered = await offlineCtx.startRendering();
            const ch0 = rendered.getChannelData(0);
            const ch1 = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : ch0;

            let audioErr: Error | null = null;
            const isMp4Audio = webCodecsSpec.kind === 'mp4';
            const audioEncoder = new AudioEncoder({
              output: (chunk, meta) => {
                const bytes = new Uint8Array(chunk.byteLength);
                chunk.copyTo(bytes);
                if (webmMuxer) {
                  webmMuxer.addAudioChunk(bytes, chunk.timestamp);
                } else {
                  if (!mp4AudioConfig && meta?.decoderConfig?.description) {
                    const desc = copyDecoderDesc(meta.decoderConfig.description);
                    if (desc) mp4AudioConfig = desc;
                  }
                  pendingMp4Audio.push({
                    data: bytes,
                    timestampUs: chunk.timestamp,
                    durationUs:
                      chunk.duration ?? Math.round((1024 * 1_000_000) / audioSampleRate),
                  });
                }
              },
              error: (err) => {
                audioErr = err instanceof Error ? err : new Error(String(err));
              },
            });
            audioEncoder.configure({
              codec: isMp4Audio ? 'mp4a.40.2' : 'opus',
              sampleRate: audioSampleRate,
              numberOfChannels: audioChannels,
              bitrate: 128_000,
              ...(isMp4Audio ? { aac: { format: 'aac' as const } } : {}),
            });

            const frameSize = isMp4Audio ? 1024 : 960;
            for (let off = 0; off < rendered.length && !cancelledRef.current && !audioErr; off += frameSize) {
              const len = Math.min(frameSize, rendered.length - off);
              const planar = new Float32Array(len * audioChannels);
              planar.set(ch0.subarray(off, off + len), 0);
              planar.set(ch1.subarray(off, off + len), len);
              const ad = new AudioData({
                format: 'f32-planar',
                sampleRate: audioSampleRate,
                numberOfFrames: len,
                numberOfChannels: audioChannels,
                timestamp: Math.round((off * 1_000_000) / audioSampleRate),
                data: planar,
              });
              audioEncoder.encode(ad);
              ad.close();
              while (!cancelledRef.current && !audioErr && audioEncoder.encodeQueueSize > 24) {
                await new Promise<void>((r) => window.setTimeout(r, 4));
              }
            }
            if (!cancelledRef.current && !audioErr) {
              await audioEncoder.flush();
            }
            audioEncoder.close();
          } catch {
            // Keep clean video even if optional audio encoding fails on a device
          }
        }

        releasePrebakedAction(activeAnimMsgWc);
        releaseCanvas(rollingCanvas);
        releaseAllPrebaked();
        releaseAvatarCaches();
        cleanupMediaResources();

        if (cancelledRef.current) {
          return;
        }

        let blob: Blob;
        if (webmMuxer) {
          blob = webmMuxer.finalizeBlob(effectiveFormat.mimeType, plan.totalDurationMs);
        } else {
          if (!mp4AvcDescription) {
            throw new Error('MP4_AVC_CONFIG_MISSING');
          }
          const mp4Muxer = new Mp4Muxer({
            width: outW,
            height: outH,
            frameRate: fps,
            avcDescription: mp4AvcDescription,
            hasAudio: pendingMp4Audio.length > 0,
            audioSampleRate,
            audioChannels,
            audioSpecificConfig: mp4AudioConfig,
          });
          for (const v of pendingMp4Video) {
            mp4Muxer.addVideoChunk(v.data, v.timestampUs, v.durationUs, v.keyFrame);
          }
          for (const a of pendingMp4Audio) {
            mp4Muxer.addAudioChunk(a.data, a.timestampUs, a.durationUs);
          }
          blob = mp4Muxer.finalizeBlob('video/mp4', plan.totalDurationMs);
        }

        if (!blob || blob.size === 0) {
          throw new Error('EMPTY_EXPORT_OUTPUT');
        }
        setProgressRatio(1);
        setEtaSec(0);
        const filename = computeSafeExportFilename(
          conversation.title,
          layout,
          resolution,
          effectiveFormat.extension
        );
        const url = URL.createObjectURL(blob);
        resultUrlRef.current = url;
        setResultInfo({
          url,
          filename,
          bytes: blob.size,
          mimeType: webmMuxer ? effectiveFormat.mimeType : 'video/mp4',
        });
        setPhase('done');
        return;
      }

      // === MediaRecorder Fallback (MP4 / MOV / Android 9 WebView Chrome 74 / Safari without WebCodecs) ===
      const captureFn = outputCanvas.captureStream.bind(outputCanvas);
      const testStream = captureFn(0);
      const primaryTrack = testStream.getVideoTracks()[0] as MediaStreamTrack & {
        requestFrame?: () => void;
      };
      const useManualRequestFrame = Boolean(primaryTrack && typeof primaryTrack.requestFrame === 'function');
      const videoStream = useManualRequestFrame
        ? testStream
        : (() => {
            testStream.getTracks().forEach((tr) => tr.stop());
            return captureFn(fps);
          })();
      const videoTrack = videoStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioDest && decodedAudioTracks.length > 0) {
        combinedTracks.push(...audioDest.stream.getAudioTracks());
      }
      const finalStream = new MediaStream(combinedTracks);
      streamRef.current = finalStream;

      const recorderOptions: MediaRecorderOptions = {
        mimeType: effectiveFormat.mimeType,
        videoBitsPerSecond: bitrate,
      };

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(finalStream, recorderOptions);
      } catch {
        recorder = new MediaRecorder(finalStream, { mimeType: effectiveFormat.mimeType });
      }
      recorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      let resolveStarted: (() => void) | null = null;
      const startedPromise = new Promise<void>((resolve) => {
        resolveStarted = resolve;
      });
      const stoppedPromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstart = () => {
          if (resolveStarted) {
            const fn = resolveStarted;
            resolveStarted = null;
            fn();
          }
        };
        recorder.ondataavailable = (ev: BlobEvent) => {
          if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
          }
        };
        recorder.onerror = () => {
          if (resolveStarted) {
            const fn = resolveStarted;
            resolveStarted = null;
            fn();
          }
          reject(new Error('MEDIA_RECORDER_ERROR'));
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: effectiveFormat.mimeType });
          resolve(blob);
        };
      });

      if (audioCtx && audioDest && decodedAudioTracks.length > 0) {
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
      }

      setPhase('recording');

      recorder.start(250);
      await Promise.race([
        startedPromise,
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
      const startWallMs = performance.now();

      if (audioCtx && audioDest && decodedAudioTracks.length > 0) {
        const audioBase = audioCtx.currentTime;
        for (const track of decodedAudioTracks) {
          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = track.buffer;
          srcNode.connect(audioDest);
          srcNode.start(audioBase + track.startSec);
        }
      }

      if (useManualRequestFrame && videoTrack?.requestFrame) {
        videoTrack.requestFrame();
      }

      const syncStageVideosToTimeline = async (root: HTMLElement, currentMs: number): Promise<boolean> => {
        const videoEls = Array.from(root.querySelectorAll('video'));
        if (videoEls.length === 0) {
          return false;
        }
        let anyActive = false;
        for (const vid of videoEls) {
          if (vid.readyState < 1 || !Number.isFinite(vid.duration) || vid.duration <= 0) {
            continue;
          }
          const msgRow = vid.closest('[data-message-id]');
          const msgId = msgRow?.getAttribute('data-message-id') ?? '';
          const revealMs = revealTimeByMsgId.get(msgId) ?? 0;
          const targetSec = Math.min(Math.max(0, (currentMs - revealMs) / 1000), vid.duration);
          if (Math.abs(vid.currentTime - targetSec) > 0.04) {
            anyActive = true;
            await new Promise<void>((resolve) => {
              let done = false;
              const finish = () => {
                if (!done) {
                  done = true;
                  resolve();
                }
              };
              const timer = window.setTimeout(finish, 180);
              vid.addEventListener(
                'seeked',
                () => {
                  window.clearTimeout(timer);
                  finish();
                },
                { once: true }
              );
              try {
                vid.currentTime = targetSec;
              } catch {
                window.clearTimeout(timer);
                finish();
              }
            });
          } else if (targetSec < vid.duration - 0.05) {
            anyActive = true;
          }
        }
        return anyActive;
      };

      const commitMessageAction = (action: PrebakedMessageAction) => {
        const rCtx = rollingCanvas.getContext('2d', { alpha: false });
        if (!rCtx) {
          releaseCanvas(action.canvas);
          return;
        }
        rCtx.imageSmoothingEnabled = true;
        rCtx.imageSmoothingQuality = 'high';
        if (streamRect) {
          rCtx.save();
          rCtx.beginPath();
          rCtx.rect(streamRect.x, streamRect.y, streamRect.w, streamRect.h);
          rCtx.clip();
          if (action.scrollDeltaOutPx > 0) {
            shiftStreamUp(rollingCanvas, streamRect, action.scrollDeltaOutPx, streamBgColor);
          }
          rCtx.drawImage(action.canvas, action.x, action.y, action.w, action.h);
          rCtx.restore();
        } else {
          rCtx.drawImage(action.canvas, action.x, action.y, action.w, action.h);
        }
        releaseCanvas(action.canvas);
      };

      const applyInstantAction = (action: PrebakedAction) => {
        const rCtx = rollingCanvas.getContext('2d', { alpha: false });
        if (!rCtx) {
          releaseCanvas(action.canvas);
          return;
        }
        rCtx.imageSmoothingEnabled = true;
        rCtx.imageSmoothingQuality = 'high';
        if (action.kind === 'status') {
          rCtx.drawImage(action.canvas, action.x, action.y, action.w, action.h);
          releaseCanvas(action.canvas);
        } else if (action.kind === 'full') {
          rCtx.drawImage(action.canvas, 0, 0, outW, outH);
          releaseCanvas(action.canvas);
        } else {
          commitMessageAction(action);
        }
      };

      const drawMessageAnimationFrame = (action: PrebakedMessageAction, currentMs: number): boolean => {
        const age = currentMs - action.timeMs;
        const remainingScrollOut =
          action.scrollDeltaOutPx > 0
            ? computeScrollSlideOffset(action.scrollDeltaOutPx, age, EXPORT_SCROLL_SLIDE_MS)
            : 0;
        const enterDone = age >= EXPORT_MSG_ENTER_MS;
        const scrollDone = remainingScrollOut <= 0.25;
        if (enterDone && scrollDone) {
          return false;
        }

        // Dirty-rect optimization: during message entrance, only repaint inside streamRect
        // so 1080p/2K/4K frames never waste bandwidth copying the static sidebar/header/composer.
        if (streamRect) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(streamRect.x, streamRect.y, streamRect.w, streamRect.h);
          ctx.clip();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = shouldUseHighQualitySmoothing(true, outW, outH) ? 'high' : 'medium';

          if (action.scrollDeltaOutPx > 0) {
            const moved = Math.round(action.scrollDeltaOutPx - remainingScrollOut);
            if (moved > 0) {
              const srcH = streamRect.h - moved;
              if (srcH > 0) {
                ctx.drawImage(
                  rollingCanvas,
                  streamRect.x,
                  streamRect.y + moved,
                  streamRect.w,
                  srcH,
                  streamRect.x,
                  streamRect.y,
                  streamRect.w,
                  srcH
                );
              }
              ctx.fillStyle = streamBgColor;
              const fillTop = Math.max(streamRect.y, streamRect.y + streamRect.h - moved);
              ctx.fillRect(streamRect.x, fillTop, streamRect.w, streamRect.y + streamRect.h - fillTop);
            } else {
              ctx.drawImage(
                rollingCanvas,
                streamRect.x,
                streamRect.y,
                streamRect.w,
                streamRect.h,
                streamRect.x,
                streamRect.y,
                streamRect.w,
                streamRect.h
              );
            }
          } else {
            ctx.drawImage(
              rollingCanvas,
              action.x,
              action.y,
              action.w,
              action.h,
              action.x,
              action.y,
              action.w,
              action.h
            );
          }
        } else {
          ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
        }

        // Draw entering message sprite with exact .nc-msg-enter curve
        const style = computeMsgEnterStyle(Math.max(0, age));
        if (style.opacity > 0.001) {
          ctx.save();
          ctx.globalAlpha = style.opacity;
          ctx.translate(
            action.centerX,
            action.centerY + remainingScrollOut + style.translateY * scaleY
          );
          ctx.scale(style.scale, style.scale);
          ctx.drawImage(
            action.canvas,
            action.x - action.centerX,
            action.y - action.centerY,
            action.w,
            action.h
          );
          ctx.restore();
        }

        if (streamRect) {
          ctx.restore();
        }
        return true;
      };

      // Pure Canvas 2D 60fps loop — ZERO SVG builds, ZERO flushSync, ZERO frame stalls!
      const frameIntervalMs = 1000 / fps;
      const idleHeartbeatMs = 250;
      let frameIndex = 1;
      let currentCursor = plan.initialCursor;
      let activeAnimMsg: PrebakedMessageAction | null = null;
      let activeFallback: ActiveVideoFallback | null = null;
      let frameDirty = false;
      let lastRequestFrameMs = startWallMs;
      let lastUiUpdateMs = 0;

      while (!cancelledRef.current) {
        const now = performance.now();
        const elapsedMs = now - startWallMs;
        const clampedMs = Math.min(elapsedMs, plan.totalDurationMs);
        const nextCursor = getCursorAtTimeMs(plan, clampedMs);

        if (nextCursor !== currentCursor) {
          // Commit any in-flight message animation immediately before advancing to new cursor
          if (activeAnimMsg) {
            commitMessageAction(activeAnimMsg);
            activeAnimMsg = null;
            frameDirty = true;
          }

          // Apply all pre-baked actions between currentCursor and nextCursor in strict chronological order
          const stepCursors: number[] = [];
          for (const ev of plan.events) {
            if (ev.cursorAfter > currentCursor && ev.cursorAfter <= nextCursor) {
              stepCursors.push(ev.cursorAfter);
            }
          }

          for (let sIdx = 0; sIdx < stepCursors.length; sIdx += 1) {
            const c = stepCursors[sIdx];
            const isLast = sIdx === stepCursors.length - 1;
            const actions = prebakedByCursor.get(c);
            if (actions && actions.length > 0) {
              prebakedByCursor.delete(c);
              for (let aIdx = 0; aIdx < actions.length; aIdx += 1) {
                const act = actions[aIdx];
                const isFinalAction = isLast && aIdx === actions.length - 1;
                if (isFinalAction && act.kind === 'message') {
                  activeAnimMsg = act;
                  frameDirty = true;
                } else {
                  applyInstantAction(act);
                  frameDirty = true;
                }
              }
            } else {
              const fb = fallbackVideoEvents.get(c);
              if (fb) {
                activeFallback = fb;
                if (isLast) {
                  flushSync(() => {
                    setRenderCursor(c);
                  });
                  await nextAnimationFrame();
                  if (stageRef.current) {
                    await waitForImagesInRoot(stageRef.current, 1000);
                    ensureStagePinnedToBottom(stageRef.current);
                    await mergeMediaCache(stageRef.current);
                    const fbSvg = buildSvgFrameDataUrl({
                      rootEl: stageRef.current,
                      viewportWidth: vpW,
                      viewportHeight: vpH,
                      outputWidth: outW,
                      outputHeight: outH,
                      filteredCss,
                      precomputedStyleText,
                      imageDataMap,
                      canvasDataUrlCache,
                      stripNativeAvatars: true,
                      scaleMode: svgScaleMode,
                    });
                    const fbImg = await loadSvgImageElement(fbSvg);
                    drawImageToCanvas(rollingCanvas, fbImg, outW, outH, '#3E365B', false);
                    const fbRect = stageRef.current.getBoundingClientRect();
                    paintNativeAvatarsOnCanvas({
                      targetCanvas: rollingCanvas,
                      elements: [stageRef.current],
                      originLeftVp: fbRect.left,
                      originTopVp: fbRect.top,
                      scaleX,
                      scaleY,
                      avatarImages,
                      avatarSpriteCache,
                      alpha: false,
                    });
                    frameDirty = true;
                  }
                }
              }
            }
          }
          currentCursor = nextCursor;
          if (frameDirty) {
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
          }
        }

        let shouldPushFrame = false;
        if (activeAnimMsg) {
          const stillGoing = drawMessageAnimationFrame(activeAnimMsg, clampedMs);
          if (!stillGoing) {
            commitMessageAction(activeAnimMsg);
            activeAnimMsg = null;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
          }
          shouldPushFrame = true;
          frameDirty = false;
        } else if (activeFallback?.hasVideo && stageRef.current) {
          const videoActive = await syncStageVideosToTimeline(stageRef.current, clampedMs);
          if (videoActive) {
            const vSvg = buildSvgFrameDataUrl({
              rootEl: stageRef.current,
              viewportWidth: vpW,
              viewportHeight: vpH,
              outputWidth: outW,
              outputHeight: outH,
              filteredCss,
              precomputedStyleText,
              imageDataMap,
              canvasDataUrlCache,
              stripNativeAvatars: true,
              scaleMode: svgScaleMode,
            });
            const vImg = await loadSvgImageElement(vSvg);
            drawImageToCanvas(rollingCanvas, vImg, outW, outH, '#3E365B', false);
            const vRect = stageRef.current.getBoundingClientRect();
            paintNativeAvatarsOnCanvas({
              targetCanvas: rollingCanvas,
              elements: [stageRef.current],
              originLeftVp: vRect.left,
              originTopVp: vRect.top,
              scaleX,
              scaleY,
              avatarImages,
              avatarSpriteCache,
              alpha: false,
            });
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
            shouldPushFrame = true;
            frameDirty = false;
          } else if (frameDirty) {
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
            shouldPushFrame = true;
            frameDirty = false;
          }
        } else if (frameDirty || !useManualRequestFrame) {
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
          shouldPushFrame = frameDirty;
          frameDirty = false;
        }

        // Push every animated/changed frame at full target FPS (30/60), and only a lightweight
        // 250ms heartbeat during static idle holds so 1080p/2K/4K encoders never choke on duplicates.
        if (
          useManualRequestFrame &&
          videoTrack?.requestFrame &&
          (shouldPushFrame || now - lastRequestFrameMs >= idleHeartbeatMs)
        ) {
          videoTrack.requestFrame();
          lastRequestFrameMs = now;
        }

        const ratio = Math.min(1, clampedMs / plan.totalDurationMs);
        if (now - lastUiUpdateMs >= 100 || ratio >= 1) {
          lastUiUpdateMs = now;
          setProgressRatio(ratio);
          setEtaSec(estimateEtaSeconds(elapsedMs, ratio));
        }

        if (elapsedMs >= plan.totalDurationMs) {
          break;
        }

        const nowAfter = performance.now();
        const elapsedAfter = nowAfter - startWallMs;
        if (elapsedAfter > frameIndex * frameIntervalMs + frameIntervalMs * 2) {
          frameIndex = Math.ceil(elapsedAfter / frameIntervalMs);
        }
        const targetWallMs = startWallMs + frameIndex * frameIntervalMs;
        frameIndex += 1;
        const sleepMs = Math.max(0, Math.round(targetWallMs - nowAfter));
        await new Promise<void>((resolve) => window.setTimeout(resolve, sleepMs));
      }

      if (cancelledRef.current) {
        releasePrebakedAction(activeAnimMsg);
        releaseCanvas(rollingCanvas);
        releaseAllPrebaked();
        releaseAvatarCaches();
        cleanupMediaResources();
        return;
      }

      // Guarantee final frame shows all steps completely settled (never mid-fade)
      if (activeAnimMsg) {
        commitMessageAction(activeAnimMsg);
        activeAnimMsg = null;
      }
      if (prebakedByCursor.size > 0) {
        const remaining = Array.from(prebakedByCursor.entries()).sort((a, b) => a[0] - b[0]);
        for (const [, actions] of remaining) {
          for (const act of actions) {
            applyInstantAction(act);
          }
        }
        prebakedByCursor.clear();
      }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(rollingCanvas, 0, 0, outW, outH);
      releaseCanvas(rollingCanvas);
      releaseAllPrebaked();
      releaseAvatarCaches();

      if (useManualRequestFrame && videoTrack?.requestFrame) {
        videoTrack.requestFrame();
        await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
        videoTrack.requestFrame();
        await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
      }

      const actualDurationMs = Math.max(plan.totalDurationMs, performance.now() - startWallMs);
      setProgressRatio(1);
      setEtaSec(0);

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const rawBlob = await stoppedPromise;
      cleanupMediaResources();

      if (cancelledRef.current) {
        return;
      }
      if (!rawBlob || rawBlob.size === 0) {
        throw new Error('EMPTY_EXPORT_OUTPUT');
      }

      // Inject accurate Duration metadata into WebM / MKV containers (fixes Chromium Infinity/null duration)
      const blob =
        effectiveFormat.extension === 'webm' || effectiveFormat.extension === 'mkv'
          ? await patchWebmDurationBlob(rawBlob, actualDurationMs)
          : rawBlob;

      const filename = computeSafeExportFilename(
        conversation.title,
        layout,
        resolution,
        effectiveFormat.extension
      );
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      setResultInfo({
        url,
        filename,
        bytes: blob.size,
        mimeType: effectiveFormat.mimeType,
      });
      setPhase('done');
    } catch (err) {
      cleanupMediaResources();
      if (cancelledRef.current) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      setErrorDetail(message);
      setPhase('error');
    }
  };

  const progressPercent = Math.round(progressRatio * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-export-modal-title"
      onClick={isBusy ? undefined : handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nc-modal-enter flex max-h-[92dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] text-[#EFEBF5] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
          <div className="flex items-center gap-2">
            <WorkChannelIcon size={17} />
            <h2 id="video-export-modal-title" className="text-[13.5px] font-bold text-[#EFEBF5]">
              {t.videoExportTitle}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-[9px] w-[9px] rounded-full bg-[#45DDFD]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FFDD57]" />
            <span className="h-[9px] w-[9px] rounded-full bg-[#FE55A8]" />
          </div>
        </div>

        {/* Body */}
        <div
          ref={modalBodyRef}
          className="nc-scroll flex flex-col gap-3.5 overflow-y-auto p-4"
        >
          <p className="text-[11.5px] leading-[1.45] text-[#C7BED8]">{t.videoExportSubtitle}</p>

          {/* Inherited playback summary */}
          <div className="rounded-[8px] border border-[#5E547A] bg-[#29203B] px-3 py-2.5">
            <div className="text-[11px] font-bold text-[#45DDFD]">{t.videoExportInheritedTitle}</div>
            <div className="mt-1 text-[12px] text-[#EFEBF5]">
              {t.videoExportInheritedSummary(plan.steps.length, durationFormatted, pacingSummaryText)}
            </div>
            <div className="mt-1 text-[10.5px] text-[#A99EC0]">
              {audioCandidates.length > 0
                ? t.videoExportAudioCountNote(audioCandidates.length)
                : t.videoExportAudioNoneNote}
              {' · '}
              {t.videoExportRealDurationNote}
            </div>
          </div>

          {/* Layout style picker with accurate aspect-ratio preview */}
          <div className="flex flex-col gap-2">
            <span className="text-[11.5px] font-bold text-[#C7BED8]">{t.videoExportLayoutLabel}</span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                data-action="video-export-layout-desktop"
                aria-pressed={layout === 'desktop'}
                disabled={isBusy}
                onClick={() => setLayout('desktop')}
                className={`flex cursor-pointer flex-col gap-2 rounded-[8px] border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  layout === 'desktop'
                    ? 'border-[#45DDFD] bg-[#51476A] text-white'
                    : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                }`}
              >
                <div className="flex h-[68px] w-full items-center justify-center rounded-[5px] bg-[#29203B] p-2">
                  {/* Accurate 16:9 miniature Nightcord desktop wireframe */}
                  <div className="flex aspect-video h-full max-w-full flex-col overflow-hidden rounded-[3px] border border-[#6B6483] bg-[#51476A]">
                    <div className="flex h-[5px] items-center justify-end gap-[2px] border-b border-[#29203B] bg-[#3E365B] px-[3px]">
                      <span className="h-[2.5px] w-[2.5px] rounded-full bg-[#45DDFD]" />
                      <span className="h-[2.5px] w-[2.5px] rounded-full bg-[#FFDD57]" />
                      <span className="h-[2.5px] w-[2.5px] rounded-full bg-[#FE55A8]" />
                    </div>
                    <div className="flex flex-1 min-h-0">
                      <div className="w-[24%] border-r border-[#29203B] bg-[#3E365B]" />
                      <div className="flex flex-1 flex-col gap-[3px] p-[4px]">
                        <div className="h-[4px] w-[42%] rounded-full bg-[#EFEBF5]/60" />
                        <div className="h-[3px] w-[70%] rounded-full bg-[#C7BED8]/45" />
                        <div className="mt-[2px] h-[3px] w-[58%] rounded-full bg-[#C7BED8]/45" />
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-[12.5px] font-bold">{t.videoExportDesktopLabel}</div>
                  <div className="mt-0.5 text-[10.5px] leading-[1.35] text-[#C7BED8]">
                    {t.videoExportDesktopSub}
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-action="video-export-layout-mobile"
                aria-pressed={layout === 'mobile'}
                disabled={isBusy}
                onClick={() => setLayout('mobile')}
                className={`flex cursor-pointer flex-col gap-2 rounded-[8px] border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  layout === 'mobile'
                    ? 'border-[#45DDFD] bg-[#51476A] text-white'
                    : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]/70'
                }`}
              >
                <div className="flex h-[68px] w-full items-center justify-center rounded-[5px] bg-[#29203B] p-1.5">
                  {/* Accurate 9:16 miniature Nightcord mobile wireframe */}
                  <div className="flex aspect-[9/16] h-full flex-col overflow-hidden rounded-[4px] border border-[#6B6483] bg-[#51476A]">
                    <div className="flex h-[5px] items-center justify-end gap-[2px] border-b border-[#29203B] bg-[#3E365B] px-[3px]">
                      <span className="h-[2.5px] w-[2.5px] rounded-full bg-[#45DDFD]" />
                      <span className="h-[2.5px] w-[2.5px] rounded-full bg-[#FFDD57]" />
                      <span className="h-[2.5px] w-[2.5px] rounded-full bg-[#FE55A8]" />
                    </div>
                    <div className="flex h-[7px] items-center border-b border-[#2C2946] px-[3px]">
                      <span className="h-[2px] w-[6px] rounded-full bg-[#EFEBF5]/75" />
                    </div>
                    <div className="flex flex-1 flex-col gap-[3px] p-[3px]">
                      <div className="h-[3px] w-[80%] rounded-full bg-[#EFEBF5]/60" />
                      <div className="h-[3px] w-[62%] rounded-full bg-[#C7BED8]/45" />
                      <div className="h-[3px] w-[72%] rounded-full bg-[#C7BED8]/45" />
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-[12.5px] font-bold">{t.videoExportMobileLabel}</div>
                  <div className="mt-0.5 text-[10.5px] leading-[1.35] text-[#C7BED8]">
                    {t.videoExportMobileSub}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Resolution selector */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-bold text-[#C7BED8]">
                {t.videoExportResolutionLabel}
              </span>
              <span
                data-testid="video-export-dimensions"
                className="font-mono text-[11px] text-[#45DDFD]"
              >
                {dimensions.width} × {dimensions.height}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {VIDEO_EXPORT_RESOLUTIONS.map((resKey) => {
                const dim = computeExportDimensions(layout, resKey);
                const selected = resolution === resKey;
                return (
                  <button
                    key={resKey}
                    type="button"
                    data-action={`video-export-res-${resKey}`}
                    aria-pressed={selected}
                    disabled={isBusy}
                    onClick={() => setResolution(resKey)}
                    className={`cursor-pointer rounded-[6px] border px-2 py-1.5 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? 'border-[#45DDFD] bg-[#45DDFD] text-[#29203B]'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]'
                    }`}
                  >
                    <div className="text-[11.5px] font-bold">
                      {VIDEO_EXPORT_RESOLUTION_LABELS[resKey]}
                    </div>
                    <div
                      className={`font-mono text-[9.5px] ${
                        selected ? 'text-[#29203B]/80' : 'text-[#A99EC0]'
                      }`}
                    >
                      {dim.width}×{dim.height}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FPS & Format */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11.5px] font-bold text-[#C7BED8]">
                {t.videoExportFpsLabel}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([30, 60] as VideoExportFps[]).map((fpsOpt) => (
                  <button
                    key={fpsOpt}
                    type="button"
                    data-action={`video-export-fps-${fpsOpt}`}
                    aria-pressed={fps === fpsOpt}
                    disabled={isBusy}
                    onClick={() => setFps(fpsOpt)}
                    className={`cursor-pointer rounded-[6px] border px-2 py-1.5 text-[12px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      fps === fpsOpt
                        ? 'border-[#45DDFD] bg-[#45DDFD] text-[#29203B]'
                        : 'border-[#5E547A] bg-[#322B4A] text-[#DCD7E5] hover:bg-[#51476A]'
                    }`}
                  >
                    {fpsOpt} FPS
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="video-export-format-select"
                className="text-[11.5px] font-bold text-[#C7BED8]"
              >
                {t.videoExportFormatLabel}
              </label>
              <select
                id="video-export-format-select"
                data-action="video-export-format-select"
                disabled={isBusy || capabilitiesLoading || supportedFormats.length === 0}
                value={activeFormat?.id ?? ''}
                onChange={(e) => setSelectedFormatId(e.target.value)}
                className="w-full cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#29203B] px-2.5 py-1.5 text-[12px] text-[#EFEBF5] outline-none focus:border-[#45DDFD] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {supportedFormats.length === 0 ? (
                  <option value="">{t.videoExportNoFormatsError}</option>
                ) : (
                  supportedFormats.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label} (.{fmt.extension})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Audio preservation toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border border-[#5E547A] bg-[#322B4A] px-3 py-2">
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-[#EFEBF5]">
                {t.videoExportAudioLabel}
              </div>
              <div className="text-[10.5px] text-[#C7BED8]">{t.videoExportAudioSub}</div>
            </div>
            <input
              type="checkbox"
              data-action="video-export-audio-toggle"
              checked={preserveAudio}
              disabled={isBusy || !hasAudioContext}
              onChange={(e) => setPreserveAudio(e.target.checked)}
              className="h-4 w-4 shrink-0 cursor-pointer accent-[#45DDFD]"
            />
          </label>

          {/* Compatibility hint / unsupported notice */}
          {!capabilitiesLoading && !capabilitySupported && (
            <div
              data-testid="video-export-unsupported"
              className="rounded-[8px] border border-[#FE55A8] bg-[#FE55A8]/15 px-3 py-2 text-[11.5px] leading-[1.45] text-[#FFD5E8]"
            >
              <div>{t.videoExportUnsupportedHint}</div>
              {capabilityReason && (
                <div className="mt-1 font-mono text-[10px] opacity-85">{capabilityReason}</div>
              )}
            </div>
          )}

          <p className="text-[10.5px] leading-[1.4] text-[#A99EC0]">
            {t.videoExportCompatibilityNote}
          </p>

          {/* Progress / Status feedback */}
          {(phase === 'preparing' || phase === 'recording') && (
            <div
              data-testid="video-export-progress"
              className="flex flex-col gap-2 rounded-[8px] border border-[#45DDFD]/60 bg-[#29203B] p-3"
            >
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-[#45DDFD]">
                  {phase === 'preparing'
                    ? t.videoExportPreparingLabel
                    : t.videoExportProgressLabel(progressPercent)}
                </span>
                {phase === 'recording' && (
                  <span className="font-mono text-[11px] text-[#DCD7E5]">
                    {t.videoExportEtaLabel(formatEtaDuration(etaSec))}
                  </span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#3E365B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#45DDFD] to-[#FE55A8] transition-all duration-150"
                  style={{ width: `${phase === 'preparing' ? 8 : Math.max(4, progressPercent)}%` }}
                />
              </div>
            </div>
          )}

          {phase === 'done' && resultInfo && (
            <div
              data-testid="video-export-done"
              className="flex flex-col gap-2 rounded-[8px] border border-[#45DDFD] bg-[#45DDFD]/12 p-3"
            >
              <div className="text-[12px] font-semibold text-[#EFEBF5]">
                {t.videoExportDoneLabel(resultInfo.filename, formatBytes(resultInfo.bytes))}
              </div>
              <div className="font-mono text-[10px] text-[#C7BED8]">{resultInfo.mimeType}</div>
              <button
                type="button"
                data-action="video-export-download"
                onClick={() => triggerDownload(resultInfo.url, resultInfo.filename)}
                className="w-full cursor-pointer rounded-[6px] bg-[#45DDFD] px-3 py-2 text-[12.5px] font-bold text-[#29203B] transition-all hover:brightness-110"
              >
                {t.videoExportDownloadBtn}
              </button>
            </div>
          )}

          {phase === 'cancelled' && (
            <div className="rounded-[8px] border border-[#FFDD57]/70 bg-[#FFDD57]/12 px-3 py-2 text-[11.5px] text-[#FFF0A8]">
              {t.videoExportCancelledLabel}
            </div>
          )}

          {phase === 'error' && (
            <div
              data-testid="video-export-error"
              className="rounded-[8px] border border-[#FE55A8] bg-[#FE55A8]/15 px-3 py-2 text-[11.5px] text-[#FFD5E8]"
            >
              {t.videoExportFailedPrefix}: {errorDetail}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2C2946] bg-[#322B4A] px-4 py-3">
          {isBusy ? (
            <button
              type="button"
              data-action="video-export-cancel"
              onClick={handleCancelExport}
              className="cursor-pointer rounded-[6px] border border-[#FE55A8] bg-[#3E365B] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#FFD5E8] transition-colors hover:bg-[#FE55A8]/20"
            >
              {t.videoExportCancelBtn}
            </button>
          ) : (
            <>
              <button
                type="button"
                data-action="video-export-close"
                onClick={handleClose}
                className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#3E365B] px-3.5 py-1.5 text-[12.5px] font-medium text-[#DCD7E5] transition-colors hover:bg-[#51476A] hover:text-white"
              >
                {t.videoExportCloseBtn}
              </button>
              <button
                type="button"
                data-action="video-export-start"
                disabled={!canStart}
                onClick={handleStartExport}
                className={`rounded-[6px] px-4 py-1.5 text-[12.5px] font-bold transition-colors ${
                  canStart
                    ? 'cursor-pointer bg-[#FE55A8] text-[#29203B] hover:brightness-110'
                    : 'cursor-not-allowed bg-[#51476A] text-[#9A90AC]'
                }`}
              >
                {phase === 'done' || phase === 'error' || phase === 'cancelled'
                  ? t.videoExportRetryBtn
                  : t.videoExportStartBtn}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Isolated offscreen render stage using the real Nightcord UI components */}
      <VideoExportStage
        ref={stageRef}
        layout={layout}
        viewportWidth={dimensions.viewportWidth}
        viewportHeight={dimensions.viewportHeight}
        lang={lang}
        conversations={stageConversations}
        activeConversationId={conversation.id}
        channelTitle={conversation.title}
        messages={stageStepState.messages}
        animatedFromIndex={null}
        members={stageStepState.members}
        characters={characters}
        activeCharacter={activeCharacter}
        voiceExpanded={
          initialVoiceExpanded ||
          (playbackConfig.includeStatusEvents && stageStepState.hasVoiceTransition)
        }
        offlineExpanded={
          initialOfflineExpanded ||
          (playbackConfig.includeStatusEvents && stageStepState.hasOfflineTransition)
        }
        activeStatusEvents={statusEvents}
        suggestedStatusTime={suggestedStatusTime}
      />
    </div>
  );
}
