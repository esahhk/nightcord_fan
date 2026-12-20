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
import {
  VIDEO_EXPORT_RESOLUTIONS,
  VIDEO_EXPORT_RESOLUTION_LABELS,
  buildSvgFrameDataUrl,
  collectAccessibleDocumentCss,
  collectEmbeddedFontCss,
  computeExportDimensions,
  computeExportTimelinePlan,
  computeRecommendedVideoBitrate,
  computeSafeExportFilename,
  drawSvgDataUrlToCanvas,
  estimateEtaSeconds,
  filterCssForViewport,
  formatEtaDuration,
  getCursorAtTimeMs,
  prepareRootMediaCache,
  probeVideoExportCapabilities,
} from '../utils/videoExport';
import { patchWebmDurationBlob } from '../utils/webmDuration';
import type {
  SupportedVideoFormat,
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

function drawCanvasFromImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number
): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#3E365B';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('SVG_FRAME_DECODE_FAILED'));
    img.src = src;
  });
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
      setHasAudioContext(caps.hasAudioContext);
      setSupportedFormats(caps.formats);
      if (caps.formats.length > 0) {
        // Prefer MP4 H.264+AAC when supported, otherwise WebM VP9/VP8
        const preferred =
          caps.formats.find((f) => f.id === 'mp4-avc1-aac') ||
          caps.formats.find((f) => f.id === 'mp4-avc1-baseline-31') ||
          caps.formats.find((f) => f.id === 'webm-vp9-opus') ||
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

      // Prepare target output canvas at exact resolution (e.g. 1920x1080 or 1080x1920)
      const outputCanvas = document.createElement('canvas');
      outputCanvas.width = dimensions.width;
      outputCanvas.height = dimensions.height;
      const ctx = outputCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('CANVAS_2D_UNAVAILABLE');
      }
      ctx.fillStyle = '#3E365B';
      ctx.fillRect(0, 0, dimensions.width, dimensions.height);

      // Prepare initial frame BEFORE starting MediaRecorder so frame 0 is crisp
      const imageDataMap = new Map<string, string>();
      const mergeMediaCache = async (root: HTMLElement) => {
        const fresh = await prepareRootMediaCache(root);
        fresh.forEach((val, key) => imageDataMap.set(key, val));
      };
      await mergeMediaCache(stageEl);

      let currentCursor = plan.initialCursor;
      const initialSvgUrl = buildSvgFrameDataUrl({
        rootEl: stageEl,
        viewportWidth: dimensions.viewportWidth,
        viewportHeight: dimensions.viewportHeight,
        outputWidth: dimensions.width,
        outputHeight: dimensions.height,
        filteredCss,
        fontCss,
        imageDataMap,
      });
      await drawSvgDataUrlToCanvas(ctx, initialSvgUrl, dimensions.width, dimensions.height);

      if (cancelledRef.current) {
        return;
      }

      // Prefer captureStream(0) + manual requestFrame() for deterministic CFR frames and lower idle CPU
      const captureFn = outputCanvas.captureStream.bind(outputCanvas);
      const testStream = captureFn(0);
      const primaryTrack = testStream.getVideoTracks()[0] as MediaStreamTrack & {
        requestFrame?: () => void;
      };
      const useManualRequestFrame = Boolean(primaryTrack && typeof primaryTrack.requestFrame === 'function');
      const videoStream = useManualRequestFrame ? testStream : (() => {
        testStream.getTracks().forEach((tr) => tr.stop());
        return captureFn(fps);
      })();
      streamRef.current = videoStream;
      const videoTrack = videoStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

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
            combinedTracks.push(...audioDest.stream.getAudioTracks());
          }
        }
      }

      if (cancelledRef.current) {
        return;
      }

      const finalStream = new MediaStream(combinedTracks);
      streamRef.current = finalStream;

      const bitrate = computeRecommendedVideoBitrate(dimensions.width, dimensions.height, fps);
      const recorderOptions: MediaRecorderOptions = {
        mimeType: activeFormat.mimeType,
        videoBitsPerSecond: bitrate,
      };

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(finalStream, recorderOptions);
      } catch {
        // Fallback without explicit bitrate if browser rejects bitrate hint
        recorder = new MediaRecorder(finalStream, { mimeType: activeFormat.mimeType });
      }
      recorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      const stoppedPromise = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (ev: BlobEvent) => {
          if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
          }
        };
        recorder.onerror = () => {
          reject(new Error('MEDIA_RECORDER_ERROR'));
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: activeFormat.mimeType });
          resolve(blob);
        };
      });

      // Decode initial SVG frame BEFORE starting MediaRecorder so cold-start decoding never eats into timeline t=0
      let cachedBitmap: HTMLImageElement | null = await loadImageElement(initialSvgUrl);
      let bitmapValid = true;
      let frameIndex = 1;

      setPhase('recording');

      // Start recorder and schedule audio tracks at exact timeline offsets
      recorder.start(250);
      const startWallMs = performance.now();

      if (audioCtx && audioDest && decodedAudioTracks.length > 0) {
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const audioBase = audioCtx.currentTime;
        for (const track of decodedAudioTracks) {
          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = track.buffer;
          srcNode.connect(audioDest);
          srcNode.start(audioBase + track.startSec);
        }
      }

      // Push initial frame immediately once recording starts
      if (useManualRequestFrame && videoTrack?.requestFrame) {
        videoTrack.requestFrame();
      }

      // Deterministic drift-corrected timeline frame loop
      const frameIntervalMs = 1000 / fps;

      // Track message reveal timestamps so entrance animations & video attachments sync cleanly
      const revealTimeByMsgId = new Map<string, number>();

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

      let lastFrameSettled = true;
      while (!cancelledRef.current) {
        const now = performance.now();
        const elapsedMs = now - startWallMs;
        const clampedMs = Math.min(elapsedMs, plan.totalDurationMs);
        const nextCursor = getCursorAtTimeMs(plan, clampedMs);

        if (nextCursor !== currentCursor) {
          // Record exact reveal timestamps for any newly visible messages
          for (const ev of plan.events) {
            if (ev.cursorAfter > currentCursor && ev.cursorAfter <= nextCursor) {
              if (ev.step.kind === 'message') {
                const msg = messages[ev.step.messageIndex];
                if (msg) {
                  revealTimeByMsgId.set(msg.id, ev.timeMs);
                }
              }
            }
          }

          currentCursor = nextCursor;
          flushSync(() => {
            setRenderCursor(nextCursor);
          });
          await nextAnimationFrame();
          if (stageRef.current) {
            await waitForImagesInRoot(stageRef.current, 1000);
            await mergeMediaCache(stageRef.current);
          }
          bitmapValid = false;
        }

        // Check whether any newly revealed message is still inside the 320ms entrance curve
        const enteringAges = new Map<string, number>();
        for (const [msgId, revealMs] of revealTimeByMsgId.entries()) {
          const age = clampedMs - revealMs;
          if (age >= -5 && age < 340) {
            enteringAges.set(msgId, Math.max(0, age));
          }
        }

        let hasActiveVideo = false;
        if (stageRef.current) {
          hasActiveVideo = await syncStageVideosToTimeline(stageRef.current, clampedMs);
        }

        if (!bitmapValid || enteringAges.size > 0 || hasActiveVideo) {
          const currentStageEl = stageRef.current;
          if (currentStageEl) {
            const svgUrl = buildSvgFrameDataUrl({
              rootEl: currentStageEl,
              viewportWidth: dimensions.viewportWidth,
              viewportHeight: dimensions.viewportHeight,
              outputWidth: dimensions.width,
              outputHeight: dimensions.height,
              filteredCss,
              fontCss,
              imageDataMap,
              enteringMsgAgesMs: enteringAges.size > 0 ? enteringAges : undefined,
            });
            cachedBitmap = await loadImageElement(svgUrl);
            drawCanvasFromImage(ctx, cachedBitmap, dimensions.width, dimensions.height);
            bitmapValid = enteringAges.size === 0 && !hasActiveVideo;
            lastFrameSettled = enteringAges.size === 0;
          }
        } else if (cachedBitmap && !useManualRequestFrame) {
          drawCanvasFromImage(ctx, cachedBitmap, dimensions.width, dimensions.height);
        }

        if (useManualRequestFrame && videoTrack?.requestFrame) {
          videoTrack.requestFrame();
        }

        const ratio = Math.min(1, clampedMs / plan.totalDurationMs);
        setProgressRatio(ratio);
        setEtaSec(estimateEtaSeconds(elapsedMs, ratio));

        if (elapsedMs >= plan.totalDurationMs) {
          break;
        }

        const targetWallMs = startWallMs + frameIndex * frameIntervalMs;
        frameIndex += 1;
        const sleepMs = Math.max(4, Math.round(targetWallMs - performance.now()));
        await new Promise<void>((resolve) => window.setTimeout(resolve, sleepMs));
      }

      if (cancelledRef.current) {
        cleanupMediaResources();
        return;
      }

      // Ensure the final frame shows all steps fully settled (no mid-fade cut-off on slow CPUs)
      if (currentCursor < plan.steps.length || !lastFrameSettled) {
        if (currentCursor < plan.steps.length) {
          currentCursor = plan.steps.length;
          flushSync(() => {
            setRenderCursor(currentCursor);
          });
          await nextAnimationFrame();
          if (stageRef.current) {
            await waitForImagesInRoot(stageRef.current, 1000);
            await mergeMediaCache(stageRef.current);
          }
        }
        const finalStageEl = stageRef.current;
        if (finalStageEl) {
          const finalSvgUrl = buildSvgFrameDataUrl({
            rootEl: finalStageEl,
            viewportWidth: dimensions.viewportWidth,
            viewportHeight: dimensions.viewportHeight,
            outputWidth: dimensions.width,
            outputHeight: dimensions.height,
            filteredCss,
            fontCss,
            imageDataMap,
          });
          cachedBitmap = await loadImageElement(finalSvgUrl);
          drawCanvasFromImage(ctx, cachedBitmap, dimensions.width, dimensions.height);
        }
      }
      if (useManualRequestFrame && videoTrack?.requestFrame) {
        videoTrack.requestFrame();
        await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
        videoTrack.requestFrame();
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
        activeFormat.extension === 'webm' || activeFormat.extension === 'mkv'
          ? await patchWebmDurationBlob(rawBlob, actualDurationMs)
          : rawBlob;

      const filename = computeSafeExportFilename(
        conversation.title,
        layout,
        resolution,
        activeFormat.extension
      );
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      setResultInfo({
        url,
        filename,
        bytes: blob.size,
        mimeType: activeFormat.mimeType,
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
        animatedFromIndex={playbackConfig.startIndex}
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
