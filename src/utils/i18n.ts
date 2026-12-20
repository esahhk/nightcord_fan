import type { UiLanguage } from '../types/nightcord';

export interface UiText {
  guideTitle: string;
  stepBadges: [string, string, string, string, string, string];
  step1Title: string;
  step1Desc: string;
  step1Note: string;
  step2Title: string;
  step2Desc: string;
  step3Title: string;
  step3Desc: string;
  step3Label: string;
  step4Title: string;
  step4Desc: string;
  step4Label: string;
  step5Title: string;
  step5Desc: string;
  step5Label: string;
  step6Title: string;
  step6Desc: string;
  step6Label: string;
  skip: string;
  back: string;
  next: string;
  start: string;
  convListTitle: string;
  templateBadge: string;
  createConvTitle: string;
  createConvPlaceholder: string;
  copyTemplateLabel: string;
  createConvBtn: string;
  langLabel: string;
  editChar: string;
  addChar: string;
  sendImage: string;
  recordVoice: string;
  audioFile: string;
  recording: string;
  send: string;
  stopCancel: string;
  charNamePlaceholder: string;
  chooseImage: string;
  cancel: string;
  save: string;
  add: string;
  imageModalTitle: string;
  imageModeLabel: string;
  imageModeCard: string;
  imageModeCardSub: string;
  imageModeFull: string;
  imageModeFullSub: string;
  imageFilenameLabel: string;
  imageFilenamePlaceholder: string;
  emptyConvTitle: (title: string) => string;
  emptyConvSub: string;
  emptyConvSubStudio: string;
  switchImmersiveBtn: string;
  studioSpeakerLabel: string;
  studioGestureHint: string;
  studioInputPlaceholder: (name: string) => string;
  toastStudioMode: string;
  toastConvCreated: (title: string) => string;
  toastConvDeleted: string;
  toastCharSaved: (name: string) => string;
  toastImageSaved: string;
  toastAudioSaved: string;
  toastVoiceSaved: string;
  toastMicUnsupported: string;
  toastMicDenied: string;
  toastBoldOn: string;
  toastBoldOff: string;
  toastMuted: (name: string) => string;
  toastUnmuted: (name: string) => string;
  toastProfile: (name: string) => string;
  toastDownloading: (filename: string, sizeLabel: string) => string;
  dataSectionTitle: string;
  exportDataBtn: string;
  importDataBtn: string;
  clearCacheBtn: string;
  clearModalTitle: string;
  clearStep1Badge: string;
  clearStep2Badge: string;
  clearStep1Heading: string;
  clearStep1Desc: string;
  clearStep1Next: string;
  clearStep2Heading: string;
  clearStep2Desc: string;
  clearStep2Confirm: string;
  toastExportSuccess: string;
  toastImportSuccess: (count: number, aiCount?: number) => string;
  toastImportInvalid: string;
  toastCacheCleared: string;
  timeBtnLabel: string;
  timeCustomToggle: string;
  timeMinHint: (minTs: string) => string;
  timeAnyHint: string;
  timeEarlierError: (minTs: string) => string;
  timeResetNow: string;
  playbackModalTitle: string;
  playbackModalSub: string;
  playbackPacingLabel: string;
  playbackTimelineTitle: string;
  playbackTimelineSub: string;
  playbackEvenTitle: string;
  playbackEvenSub: string;
  playbackIntervalLabel: (sec: number) => string;
  playbackStartLabel: string;
  playbackStartEmpty: string;
  playbackStartFromMsg: (index: number, username: string, timestamp: string, preview: string) => string;
  playbackNoMessages: string;
  playbackStartBtn: string;
  playbackCapNote: string;
  toastPlaybackDone: string;
  playbackAnchorLabel: string;
  playbackAnchorTodayTitle: string;
  playbackAnchorTodaySub: string;
  playbackAnchorFlowTitle: string;
  playbackAnchorFlowSub: string;
  linksSectionTitle: string;
  reportIssueLabel: string;
  setOfflineBtn: string;
  setOnlineBtn: string;
  toastMemberOnline: (name: string) => string;
  toastMemberOffline: (name: string) => string;
  mentionTargetBtn: (name: string) => string;
  mentionPickerTitle: string;
  deleteMessageBtn: string;
  toastMessageDeleted: string;
  sendMp4: string;
  sendMp3: string;
  sendFile: string;
  fileModalTitle: string;
  toastFileSaved: string;
  yearUnit: string;
  monthUnit: string;
  dayUnit: string;
  statusOnlineBtn: string;
  statusVoiceBtn: string;
  statusOfflineBtn: string;
  toastMemberVoice: (name: string) => string;
  removeCharBtn: string;
  toastCharRemoved: (name: string) => string;
  toastCannotRemoveLastChar: string;
  homepageLabel: string;
  tutorialLabel: string;
  githubLabel: string;
  bilibiliLabel: string;
  playbackTimelineModeLabel: string;
  playbackTimelineExact: string;
  playbackTimelineExactSub: string;
  playbackTimelineProp: string;
  playbackTimelinePropSub: string;
  playbackSpeedLabel: (scale: number) => string;
  videoTutorialSectionLabel: string;
  videoTutorialTitle: string;
  youtubeTutorialTitle: string;
  videoTutorialBtn: string;
  templatePageBtn: string;
  templatePageTitle: string;
  templatePageSubtitle: string;
  templateBackBtn: string;
  templatePreviewTitle: string;
  templatePreviewDesktop: string;
  templatePreviewMobile: string;
  templatePaletteTitle: string;
  templateCodeTitle: string;
  templateCopyCodeBtn: string;
  templateCopiedBtn: string;
  templateDownloadBtn: string;
  templateArchitectureTitle: string;
  templateArchitectureDesc: string;
  templateLicenseNote: string;
  templateCopiedColor: (hex: string) => string;
  templateSkillEntryTitle: string;
  templateSkillEntryDesc: string;
  templateSkillJumpBtn: string;
  templateSkillDownloadBtn: string;
  templateSkillTab: string;
  statusAddTimeToggle: string;
  statusAddTimeHint: string;
  statusTimeInvalid: string;
  statusTimeSyncBtn: string;
  statusScheduledListLabel: (count: number) => string;
  toastStatusEventAdded: (name: string, statusLabel: string, timeLabel: string) => string;
  toastStatusEventRemoved: string;
  toastStatusEventsCleared: string;
  playbackStatusSyncLabel: string;
  playbackStatusSyncOnTitle: string;
  playbackStatusSyncOnSub: (count: number) => string;
  playbackStatusSyncOffTitle: string;
  playbackStatusSyncOffSub: string;
  playbackStatusEventsManage: (count: number) => string;
  playbackClearStatusEventsBtn: string;
  aiModeBtn: string;
  aiModeBackBtn: string;
  aiModeActiveBadge: string;
  aiCharSettingsBtn: string;
  aiReadyBadge: string;
  aiUnconfiguredBadge: string;
  aiCharModalTitle: (name: string) => string;
  aiProviderPresetLabel: string;
  aiProviderPresetCustom: string;
  aiProtocolLabel: string;
  aiProtocolOpenai: string;
  aiProtocolDeepseek: string;
  aiProtocolGemini: string;
  aiProtocolAnthropic: string;
  aiBaseUrlLabel: string;
  aiBaseUrlHint: string;
  aiResetDefaultUrl: string;
  aiApiKeyLabel: string;
  aiApiKeyPlaceholder: string;
  aiLocalOnlyNote: string;
  aiUsingGlobalKeyBadge: string;
  aiModelLabel: string;
  aiFetchModelsBtn: string;
  aiFetchingModels: string;
  aiFetchModelsOk: (count: number) => string;
  aiFetchModelsFail: string;
  aiCustomModelPlaceholder: string;
  aiPromptLabel: string;
  aiPromptPlaceholder: string;
  toastAiCharSaved: (name: string) => string;
  aiGlobalModalTitle: string;
  aiGlobalModalSub: string;
  aiGlobalTabProfile: string;
  aiGlobalTabChat: string;
  aiGlobalTabApi: string;
  aiGlobalApiToggle: string;
  aiGlobalApiDesc: string;
  aiFollowUpToggle: string;
  aiFollowUpDesc: string;
  aiFollowUpProbLabel: (prob: number) => string;
  aiUserIdentityTitle: string;
  aiUserNamePlaceholder: string;
  aiUserAvatarLabel: string;
  aiUploadAvatarBtn: string;
  aiResetAvatarBtn: string;
  aiUserPersonaLabel: string;
  aiUserPersonaPlaceholder: string;
  aiWorldviewTitle: string;
  aiWorldviewPlaceholder: string;
  aiTimeModeTitle: string;
  aiTimeModeRealtime: string;
  aiTimeModeRealtimeSub: string;
  aiTimeModeInferred: string;
  aiTimeModeInferredSub: string;
  aiCharPromptSectionTitle: string;
  aiCharPromptSectionDesc: string;
  aiConfiguredCharsCount: (ready: number, total: number) => string;
  toastAiGlobalSaved: string;
  aiEmptyTitle: (title: string) => string;
  aiEmptySub: string;
  aiEmptyReadySummary: (ready: number, total: number) => string;
  aiOpenGlobalQuickBtn: string;
  aiOpenGuideBtn: string;
  aiHeaderGuideBtn: string;
  aiOwnKeyBadge: string;
  aiNoKeyStatusBadge: string;
  aiOfflineStatusBadge: string;
  aiGeneratingStatus: (name: string) => string;
  aiToastBusy: string;
  aiToastNoConfiguredChar: string;
  aiToastAllOffline: string;
  aiToastCharOffline: (name: string) => string;
  aiToastTargetMissingKey: (name: string) => string;
  aiToastRequestFailed: (name: string, reason: string) => string;
  aiGuideTitle: string;
  aiGuideBadges: [string, string, string, string, string];
  aiGuideStep1Title: string;
  aiGuideStep1Desc: string;
  aiGuideStep1Note: string;
  aiGuideStep2Title: string;
  aiGuideStep2Desc: string;
  aiGuideStep3Title: string;
  aiGuideStep3Desc: string;
  aiGuideStep4Title: string;
  aiGuideStep4Desc: string;
  aiGuideStep5Title: string;
  aiGuideStep5Desc: string;
  aiGuideOpenConfigBtn: string;
  editMessageBtn: string;
  regenerateMessageBtn: string;
  saveEditBtn: string;
  toastMessageUpdated: string;
  aiHeaderContinueBtn: string;
  aiHeaderStopBtn: string;
  aiHeaderSettingsBtn: string;
  aiDropdownSettingsBtn: string;
  aiDropdownContinueBtn: string;
  aiDropdownAutoChatBtn: string;
  aiUserAvatarPresetLabel: string;
  aiReplyLengthLabel: string;
  aiReplyLengthShort: string;
  aiReplyLengthNormal: string;
  aiReplyLengthDetailed: string;
  aiDetailedMaxCharsLabel: (max: number) => string;
  aiDetailedMaxCharsDesc: string;
  aiTemperatureLabel: (temp: number) => string;
  aiCharTempUseGlobalBtn: string;
  aiFillPresetBtn: string;
  aiToastPresetFilled: (name: string) => string;
  aiTestConnBtn: string;
  aiTestingConnBtn: string;
  aiTestConnOk: (latencyMs: number, model: string) => string;
  aiTestConnFail: (detail: string) => string;
  aiExportTranscriptBtn: string;
  aiToastTranscriptExported: string;
  aiToastAborted: string;
  aiToastPartialOffline: (names: string) => string;
  aiToastPartialMissingKey: (names: string) => string;
  aiWebSearchToggle: string;
  aiWebSearchDesc: string;
  aiThinkingToggle: string;
  aiThinkingDesc: string;
  aiGuideMenuBtn: string;
  aiCopyToMainBtn: string;
  copyAiToMainModalTitle: string;
  copyAiToMainModalSub: string;
  copyAiToMainLabel: string;
  copyAiToMainPlaceholder: string;
  copyAiToMainSummary: (count: number) => string;
  copyAiToMainConfirm: string;
  toastCopiedAiToMain: (title: string) => string;
  aiAutoChatModalTitle: string;
  aiAutoChatModalSub: string;
  aiAutoChatModeLabel: string;
  aiAutoChatModeStandard: string;
  aiAutoChatModeStandardSub: string;
  aiAutoChatModeCompanion: string;
  aiAutoChatModeCompanionSub: string;
  aiAutoChatRandomPresenceToggle: string;
  aiAutoChatRandomPresenceDesc: string;
  aiAutoChatIntervalLabel: (sec: number) => string;
  aiAutoChatCompanionMinLabel: (sec: number) => string;
  aiAutoChatCompanionMaxLabel: (sec: number) => string;
  aiAutoChatCompanionTimeNote: string;
  aiAutoChatStartBtn: string;
  aiAutoChatToastStarted: string;
  aiAutoChatToastStopped: string;
  aiAutoChatHeaderStopBtn: string;
  aiTimeFrequencyLabel: string;
  aiTimeFreqHigh: string;
  aiTimeFreqHighDesc: string;
  aiTimeFreqSomewhatHigh: string;
  aiTimeFreqSomewhatHighDesc: string;
  aiTimeFreqBalanced: string;
  aiTimeFreqBalancedDesc: string;
  aiTimeFreqSomewhatLow: string;
  aiTimeFreqSomewhatLowDesc: string;
  aiTimeFreqLow: string;
  aiTimeFreqLowDesc: string;
  aiOutputLanguageLabel: string;
  aiOutputLanguageHint: string;
  aiOutputLangAuto: string;
  aiOutputLangZhCn: string;
  aiOutputLangZhTw: string;
  aiOutputLangEn: string;
  aiOutputLangJa: string;
  aiUsageBtn: string;
  aiUsageModalTitle: string;
  aiUsageModalSub: string;
  aiUsageSessionTitle: string;
  aiUsageHistoryTitle: string;
  aiUsageResetSessionBtn: string;
  closeModal: string;
  aiUsageToastSessionReset: string;
  aiUsageRequestsLabel: string;
  aiUsageKnownRequestsLabel: string;
  aiUsageUnknownRequestsLabel: string;
  aiUsageInputLabel: string;
  aiUsageOutputLabel: string;
  aiUsageTotalLabel: string;
  aiUsageThinkingLabel: string;
  aiUsageCachedLabel: string;
  aiUsageExtraLabel: string;
  aiUsageUnknown: string;
  aiUsagePartialUnknownNote: (unknownCount: number) => string;
  aiUsageCostNotice: string;
  aiUsageBreakdownTitle: string;
  aiUsageFilterSession: string;
  aiUsageFilterHistory: string;
  aiUsageNoRecords: string;
  aiUsageStatusOk: string;
  aiUsageStatusError: string;
  aiUsagePurposeChat: string;
  aiUsagePurposeFollowUp: string;
  aiUsagePurposeAutoChat: string;
  aiUsagePurposeContinue: string;
  aiUsagePurposeRegenerate: string;
  aiUsagePurposeTimeAnalysis: string;
  aiUsagePurposeTest: string;
  errorDetailsBtn: string;
  errorModalTitle: string;
  errorScreenshotHint: string;
  errorSummaryHeading: string;
  errorWhatHappenedHeading: string;
  errorContextHeading: string;
  errorRecentActionsHeading: string;
  errorSuggestionsHeading: string;
  errorTechnicalHeading: string;
  errorDeviceHeading: string;
  errorCopyReportBtn: string;
  errorCopiedReportToast: string;
  errorCodeLabel: string;
  errorTimeLabel: string;
  errorCategoryLabel: string;
  errorCharNameRequired: string;
  stagePageBtn: string;
  stageGuideTitle: string;
  stageGuideStep1Title: string;
  stageGuideStep1Desc: string;
  stageGuideStep2Title: string;
  stageGuideStep2Desc: string;
  stageGuideDismissBtn: string;
  stageLogoBackAria: string;
  stageToggleThemeAria: string;
  stageMenuAria: string;
  stageSearchAria: string;
  charApplyGlobalLabel: string;
  toastCharSavedGlobal: (name: string) => string;
  removeCharGlobalBtn: string;
  toastCharRemovedGlobal: (name: string, count: number) => string;
  aiScopedConvHint: (title: string) => string;
  aiGlobalCopyAllBtn: string;
  toastAiGlobalCopiedAll: (count: number) => string;
  editCharMenuBtn: string;
  addMemberSidebarBtn: string;
  charEditorCreateTitle: string;
  charEditorEditTitle: string;
  charEditorScopedHint: (title: string) => string;
  downloadsPageBtn: string;
  downloadsPageTitle: string;
  downloadsPageSubtitle: string;
  downloadsDetectedDevice: (platformLabel: string) => string;
  downloadsDetectedBadge: string;
  downloadsApkPriorityNote: string;
  downloadsLatestLabel: string;
  downloadsMinVersionLabel: (ver: string) => string;
  downloadsSyncedAtLabel: string;
  downloadsPublishedAtLabel: string;
  downloadsVersionSelectLabel: string;
  downloadsChangelogTitle: string;
  downloadsChangelogEmpty: string;
  downloadsBtnLabel: string;
  downloadsSha256Label: string;
  downloadsCopySha256Btn: string;
  downloadsCopiedSha256Toast: string;
  downloadsNoAssetForPlatform: (platformLabel: string) => string;
  downloadsManifestLinkLabel: string;
  downloadsLoadingLabel: string;
  downloadsLoadErrorTitle: string;
  downloadsRetryBtn: string;
  downloadsPlatformAndroid: string;
  downloadsPlatformWindows: string;
  downloadsPlatformMacos: string;
  downloadsPlatformLinux: string;
  downloadsPlatformIos: string;
  downloadsPlatformUnknown: string;
  downloadsSourceLabel: string;
  downloadsSourcePrimaryBtn: string;
  downloadsSourceGithubBtn: string;
  downloadsSwitchToGithubBtn: string;
  downloadsSwitchToPrimaryBtn: string;
  downloadsBackupLinkLabel: string;
  downloadsPrimaryLinkLabel: string;
  privacyLinkLabel: string;
  privacyGuideHint: string;
  privacyModalTitle: string;
  privacyModalSubtitle: string;
  privacySections: Array<{
    title: string;
    dotColor: string;
    body: string;
  }>;
  copyMessageBtn: string;
  toastMessageCopied: string;
  aiUsagePurposeMediaGen: string;
  aiUsagePurposeTextFile: string;
  aiFileFreqLabel: string;
  aiFileFreqHint: string;
  aiFileFreqOff: string;
  aiFileFreqLow: string;
  aiFileFreqNormal: string;
  aiFileFreqHigh: string;
  aiFileFreqFrequent: string;
  aiReplyLengthCadenceHint: string;
  aiGlobalTabMedia: string;
  aiMediaIntro: string;
  aiMediaEnableToggle: string;
  aiMediaReuseChatToggle: string;
  aiMediaPresetLabel: string;
  aiMediaModelPlaceholder: string;
  aiMediaVoiceLabel: string;
  aiMediaImageSectionTitle: string;
  aiMediaImageSectionDesc: string;
  aiMediaMusicSectionTitle: string;
  aiMediaMusicSectionDesc: string;
  aiMediaVideoSectionTitle: string;
  aiMediaVideoSectionDesc: string;
  aiTextFileSectionTitle: string;
  aiTextFileSectionDesc: string;
  aiTextFileModeChatApi: string;
  aiTextFileModeChatApiSub: string;
  aiTextFileModeCustom: string;
  aiTextFileModeCustomSub: string;
  aiMediaTestBtn: string;
  aiMediaTestingBtn: string;
  aiMediaTestOk: (latencyMs: number, detail: string) => string;
  aiMediaTestFail: (detail: string) => string;
  aiTextFileEnableToggle: string;
  aiImageDisplayModeLabel: string;
  aiImageDisplayModeImage: string;
  aiImageDisplayModeCard: string;
  aiShellFileStatusNotGenerated: string;
  aiShellFilePromptLabel: string;
  aiShellFileNoDataHint: string;
  aiShellFileActionHint: string;
  aiAudioPlayLabel: string;
  aiAudioPauseLabel: string;
  playbackExportVideoBtn: string;
  videoExportTitle: string;
  videoExportSubtitle: string;
  videoExportLayoutLabel: string;
  videoExportDesktopLabel: string;
  videoExportDesktopSub: string;
  videoExportMobileLabel: string;
  videoExportMobileSub: string;
  videoExportResolutionLabel: string;
  videoExportFpsLabel: string;
  videoExportFormatLabel: string;
  videoExportAudioLabel: string;
  videoExportAudioSub: string;
  videoExportInheritedTitle: string;
  videoExportInheritedSummary: (steps: number, durationText: string, pacingText: string) => string;
  videoExportStartBtn: string;
  videoExportCancelBtn: string;
  videoExportDownloadBtn: string;
  videoExportRetryBtn: string;
  videoExportCloseBtn: string;
  videoExportPreparingLabel: string;
  videoExportProgressLabel: (percent: number) => string;
  videoExportEtaLabel: (eta: string) => string;
  videoExportDoneLabel: (filename: string, sizeText: string) => string;
  videoExportCancelledLabel: string;
  videoExportUnsupportedHint: string;
  videoExportCompatibilityNote: string;
  videoExportNoFormatsError: string;
  videoExportFailedPrefix: string;
  videoExportNoContentError: string;
  videoExportPacingTimelineExact: string;
  videoExportPacingTimelineScale: (scale: number) => string;
  videoExportPacingEven: (sec: number) => string;
  videoExportAudioCountNote: (count: number) => string;
  videoExportAudioNoneNote: string;
  videoExportRealDurationNote: string;
}

const JA_TEXT: UiText = {
  guideTitle: 'nightcord ガイド',
  stepBadges: [
    'ステップ 1 / 6',
    'ステップ 2 / 6',
    'ステップ 3 / 6',
    'ステップ 4 / 6',
    'ステップ 5 / 6',
    'ステップ 6 / 6',
  ],
  step1Title: 'ガイドと操作UIの言語を選択',
  step1Desc: 'ガイドと編集ボタンの表示言語を選んでください。',
  step1Note:
    '起動時は編集モードです。設定で切り替えても、没入画面内のキャラ名や会話は日本語のまま維持されます。',
  step2Title: '会話切替・AIモード・UIテンプレート',
  step2Desc:
    '左上の「25時、ナイトコードで。▾」から会話の切替・作成、AIチャットモード、UIテンプレート、JSONバックアップ、キャッシュ消去、このガイドの再表示ができます。',
  step3Title: '編集モード（初期表示・青い点）',
  step3Desc:
    '下のツールバーでキャラ切替・編集、画像／MP4／MP3送信、太字「Aa」、送信時刻指定が可能です。メッセージ右端「···」で編集・削除、左メンバー「···」で状態切替と時刻予約ができます。',
  step3Label: '編集モード・送信／編集可能',
  step4Title: '没入モード（黄色ボタン・黄色い点）',
  step4Desc:
    '右上の黄色い「没入モードへ」ボタンまたは2番目の黄色い点を押すと、編集欄をすべて隠して閲覧専用画面に切り替わります。',
  step4Label: '没入モード・閲覧専用',
  step5Title: '自動再生モード（赤い点）',
  step5Desc:
    '右上の赤い点（3番目）でメッセージと予約済みの状態切替を順番に再生します。流速（実時間／等比例）または固定間隔（0.5〜60秒）、日時基準（今日固定／進行）、開始位置を選択できます。',
  step5Label: '自動再生モード',
  step6Title: 'AI チャットモード',
  step6Desc:
    'メニューの「AIチャットモード」で通常画面のまま会話できます。Web検索、深い思考、通話状態連動、AI時刻、返信言語、使用量モニター、自動フリートーク、通常会話へのコピーに対応。',
  step6Label: 'AIチャットモード',
  skip: 'スキップ',
  back: '戻る',
  next: '次へ',
  start: 'はじめる',
  convListTitle: '会話一覧',
  templateBadge: 'テンプレ',
  createConvTitle: '新しい会話を作成',
  createConvPlaceholder: '会話名を入力（例：雑談）',
  copyTemplateLabel: 'テンプレートの会話をコピー',
  createConvBtn: '+ 会話を追加',
  langLabel: '操作言語',
  editChar: '編集',
  addChar: '+ キャラ追加',
  sendImage: '画像',
  recordVoice: '録音',
  audioFile: '音声ファイル',
  recording: '録音中',
  send: '送信',
  stopCancel: '中止',
  charNamePlaceholder: 'キャラクター名を入力',
  chooseImage: '画像を選択',
  cancel: 'キャンセル',
  save: '保存',
  add: '追加',
  imageModalTitle: '画像の送信形式を選択',
  imageModeLabel: '表示スタイル',
  imageModeCard: 'ファイル名カードのみ',
  imageModeCardSub: '原図を隠して元の画面と同じカードで表示',
  imageModeFull: '原図をそのまま表示',
  imageModeFullSub: 'チャット内に画像プレビューを表示',
  imageFilenameLabel: 'ファイル名',
  imageFilenamePlaceholder: '例：ラフC.jpg',
  emptyConvTitle: (title) => `${title} の会話をはじめましょう`,
  emptyConvSub: '右上の青い点（1番目）を押すとメッセージを送信できます',
  emptyConvSubStudio:
    '下のバーでキャラを選んで入力・メディア送信できます。右上の黄色いボタンで没入モードに切り替わります。',
  switchImmersiveBtn: '没入モードへ',
  studioSpeakerLabel: '発言',
  studioGestureHint: 'メッセージ右「···」で編集/削除 · メンバー右「···」で状態切替',
  studioInputPlaceholder: (name) => `${name} としてメッセージを送信`,
  toastStudioMode: 'ロール切替モードに切り替えました',
  toastConvCreated: (title) => `会話「${title}」を作成しました`,
  toastConvDeleted: '会話を削除しました',
  toastCharSaved: (name) => `キャラクター「${name}」を保存しました`,
  toastImageSaved: '画像をローカルに保存して送信しました',
  toastAudioSaved: '音声をローカルに保存して送信しました',
  toastVoiceSaved: 'ボイスメッセージをローカルに保存しました',
  toastMicUnsupported: '録音非対応のため音声ファイルを選択してください',
  toastMicDenied: 'マイク許可がないため音声ファイルを選択してください',
  toastBoldOn: '太字モードをオンにしました',
  toastBoldOff: '太字モードをオフにしました',
  toastMuted: (name) => `${name} をミュートにしました`,
  toastUnmuted: (name) => `${name} のミュートを解除しました`,
  toastProfile: (name) => `${name} のプロフィール`,
  toastDownloading: (filename, sizeLabel) => `${filename} (${sizeLabel}) をダウンロード中...`,
  dataSectionTitle: 'ローカルデータ管理',
  exportDataBtn: '書出し',
  importDataBtn: '読込み',
  clearCacheBtn: 'ローカルキャッシュを全消去',
  clearModalTitle: 'ローカルキャッシュの消去',
  clearStep1Badge: '確認 1 / 2',
  clearStep2Badge: '最終確認 2 / 2',
  clearStep1Heading: 'ローカル保存データを初期化しますか？',
  clearStep1Desc:
    '作成した会話・メッセージ・キャラ・保存済みメディアを削除し、初期状態に戻します。',
  clearStep1Next: '次へ進む',
  clearStep2Heading: '本当にすべて削除しますか？',
  clearStep2Desc: '消去後は元に戻せません。',
  clearStep2Confirm: '完全に消去する',
  toastExportSuccess: '会話と添付ファイルを ZIP で書き出しました',
  toastImportSuccess: (count, aiCount = 0) =>
    aiCount > 0
      ? `ローカルデータを読み込みました（通常 ${count}件 / AI ${aiCount}件）`
      : `ローカルデータを読み込みました（${count}件の会話）`,
  toastImportInvalid: 'ファイルの形式が正しくありません',
  toastCacheCleared: 'ローカルキャッシュを消去しました',
  timeBtnLabel: '時刻',
  timeCustomToggle: '送信時刻を指定',
  timeMinHint: (minTs) => `${minTs} 以降のみ指定できます`,
  timeAnyHint: '任意の時刻を指定できます',
  timeEarlierError: (minTs) => `前のメッセージ（${minTs}）より前の時刻は指定できません`,
  timeResetNow: '現在時刻に合わせる',
  playbackModalTitle: 'メッセージ自動再生',
  playbackModalSub: '',
  playbackPacingLabel: '送信ペース',
  playbackTimelineTitle: '送信時刻の流速で送信',
  playbackTimelineSub: '完全実時間または等比例スピードで時間差を再現',
  playbackEvenTitle: '固定時間間隔で送信',
  playbackEvenSub: '一定の間隔で再生（0.5秒〜60秒）',
  playbackIntervalLabel: (sec) => `固定送信間隔：${sec}秒`,
  playbackStartLabel: '開始位置',
  playbackStartEmpty: 'メッセージなし（最初から順番に表示）',
  playbackStartFromMsg: (index, username, timestamp, preview) =>
    `${index}件目から開始（${username}・${timestamp}）${preview}`,
  playbackNoMessages: '再生できるメッセージがありません。先にロール切替モードで作成してください。',
  playbackStartBtn: '開始',
  playbackCapNote: '最短間隔 0.5 秒。再生中に赤い点を押すと再設定または停止できます。',
  toastPlaybackDone: 'メッセージの自動再生が完了しました',
  playbackAnchorLabel: '日時の基準',
  playbackAnchorTodayTitle: '今日の日時に固定する',
  playbackAnchorTodaySub: '同月の過去は「13日 23:13」、別月・別年は「2021年6月17日 15:30」表示',
  playbackAnchorFlowTitle: '再生中のメッセージ日時を基準',
  playbackAnchorFlowSub: '開始メッセージを「今日」とし、24時を過ぎると前日が「昨日」に変化',
  linksSectionTitle: 'リンク・お問い合わせ',
  reportIssueLabel: '不具合報告',
  setOfflineBtn: 'オフラインにする',
  setOnlineBtn: 'オンラインにする',
  toastMemberOnline: (name) => `${name} をオンラインにしました`,
  toastMemberOffline: (name) => `${name} をオフラインにしました`,
  mentionTargetBtn: (name) => `@${name} をメンション`,
  mentionPickerTitle: 'メンション相手を選択',
  deleteMessageBtn: 'メッセージを削除',
  toastMessageDeleted: 'メッセージを削除しました',
  sendMp4: 'MP4',
  sendMp3: 'MP3',
  sendFile: 'ファイル',
  fileModalTitle: 'ファイル送信設定',
  toastFileSaved: 'ファイルをローカルに保存して送信しました',
  yearUnit: '年',
  monthUnit: '月',
  dayUnit: '日',
  statusOnlineBtn: 'オンライン',
  statusVoiceBtn: 'ボイスチャット',
  statusOfflineBtn: 'オフライン',
  toastMemberVoice: (name) => `${name} をボイスチャットに移動しました`,
  removeCharBtn: 'キャラクターを削除',
  toastCharRemoved: (name) => `キャラクター「${name}」を削除しました`,
  toastCannotRemoveLastChar: '最低1人のキャラクターが必要です',
  homepageLabel: '個人ページ',
  tutorialLabel: 'ガイド',
  githubLabel: 'GitHub',
  bilibiliLabel: 'Bilibili',
  playbackTimelineModeLabel: '時間流速モード',
  playbackTimelineExact: '完全に実時間流速',
  playbackTimelineExactSub: '設定した分差をそのまま実時間で待機（最短 0.5 秒）',
  playbackTimelineProp: '等比例スピード',
  playbackTimelinePropSub: '時間差を倍率で圧縮して再生（0.5 秒〜1 分）',
  playbackSpeedLabel: (scale) => `等比例倍率：${scale}×`,
  videoTutorialSectionLabel: '動画チュートリアル',
  videoTutorialTitle: 'Bilibili 動画',
  youtubeTutorialTitle: 'YouTube 動画',
  videoTutorialBtn: '動画を見る',
  templatePageBtn: 'UI テンプレート',
  templatePageTitle: 'Nightcord 本体 UI オープンソーステンプレート',
  templatePageSubtitle:
    '「25時、ナイトコードで。」本体 UI（タイトルバー・サイドバー・チャット・ファイルカード）を再利用できるテンプレートとしてまとめています。',
  templateBackBtn: '本体に戻る',
  templatePreviewTitle: '本体 UI ライブプレビュー',
  templatePreviewDesktop: 'PC 表示',
  templatePreviewMobile: 'スマホ幅',
  templatePaletteTitle: 'カラーパレット（クリックでコピー）',
  templateCodeTitle: 'そのまま使えるテンプレートコード',
  templateCopyCodeBtn: 'コードをコピー',
  templateCopiedBtn: 'コピーしました',
  templateDownloadBtn: 'ファイルをダウンロード',
  templateArchitectureTitle: 'UI 構成',
  templateArchitectureDesc:
    '上部バー（3色ドット）＋ サイドバー（サーバー切替・作業チャンネル・ボイス／オフライン）＋ チャット領域（日付区切り・アバター・ファイルカード・入力欄）の 4 部構成です。下の TSX または単一 HTML をそのまま組み込めます。',
  templateLicenseNote:
    'CC BY-NC-SA 4.0（コード部分）／ キャラクターおよび Nightcord の著作権は SEGA に帰属します。',
  templateCopiedColor: (hex) => `カラーコード ${hex} をコピーしました`,
  templateSkillEntryTitle: 'Nightcord UI スタイル Skill (SKILL.md)',
  templateSkillEntryDesc:
    '配色・寸法・SVGアイコン・パネル仕様をまとめた Markdown です。そのまま AI コーディングツールへ渡せます。',
  templateSkillJumpBtn: 'SKILL.md を見る',
  templateSkillDownloadBtn: 'SKILL.md を保存',
  templateSkillTab: 'Style Skill (SKILL.md)',
  statusAddTimeToggle: '状態切替に時間を設定',
  statusAddTimeHint: '自動再生時にこの時刻へ合わせて状態を切り替えます。',
  statusTimeInvalid: '正しい時刻（HH:MM）を入力してください',
  statusTimeSyncBtn: '最新時刻',
  statusScheduledListLabel: (count) => `予約済みの切替（${count}件）`,
  toastStatusEventAdded: (name, statusLabel, timeLabel) =>
    `${name} の「${statusLabel}」切替を ${timeLabel} に予約しました（自動再生時に反映）`,
  toastStatusEventRemoved: '予約済みの状態切替を削除しました',
  toastStatusEventsCleared: 'この会話の状態切替予約をすべて消去しました',
  playbackStatusSyncLabel: '左メンバーの状態連動',
  playbackStatusSyncOnTitle: 'オンライン／オフライン切替も再生',
  playbackStatusSyncOnSub: (count) =>
    count > 0
      ? `予約済みの ${count} 件の切替を右側メッセージと同時再生`
      : '左メンバー長押しで予約した時刻に合わせて状態を同期切替',
  playbackStatusSyncOffTitle: '右側のメッセージのみ再生',
  playbackStatusSyncOffSub: '左メンバー欄の状態は現在のまま固定して再生',
  playbackStatusEventsManage: (count) => `予約済みの状態切替を確認（${count}件）`,
  playbackClearStatusEventsBtn: 'すべて削除',
  aiModeBtn: 'AI チャットモード',
  aiModeBackBtn: '通常モードへ戻る',
  aiModeActiveBadge: '使用中',
  aiCharSettingsBtn: 'AI 設定',
  aiReadyBadge: '利用可',
  aiUnconfiguredBadge: '未設定',
  aiCharModalTitle: (name) => `${name} の設定`,
  aiProviderPresetLabel: '公式プリセット（初心者向け）',
  aiProviderPresetCustom: 'カスタム URL',
  aiProtocolLabel: '接続方式',
  aiProtocolOpenai: 'OpenAI 互換（汎用）',
  aiProtocolDeepseek: 'DeepSeek 公式 (api.deepseek.com)',
  aiProtocolGemini: 'Google Gemini API',
  aiProtocolAnthropic: 'Anthropic Claude API',
  aiBaseUrlLabel: '接続先 URL',
  aiBaseUrlHint: 'ブラウザから直接接続します。公式または CORS 対応アドレスを入力してください。',
  aiResetDefaultUrl: '初期値に戻す',
  aiApiKeyLabel: 'API Key',
  aiApiKeyPlaceholder: 'sk-... または各サービスのキー',
  aiLocalOnlyNote: 'このブラウザ内のみに保存。',
  aiUsingGlobalKeyBadge: '共通キーを使用中',
  aiModelLabel: 'モデル',
  aiFetchModelsBtn: '一覧を取得',
  aiFetchingModels: '取得中...',
  aiFetchModelsOk: (count) => `${count} 件のモデルを読み込みました`,
  aiFetchModelsFail: '取得できませんでした。手入力もできます',
  aiCustomModelPlaceholder: 'モデル名を入力（例：deepseek-chat / gpt-4o-mini）',
  aiPromptLabel: 'キャラクター設定・口調メモ',
  aiPromptPlaceholder: '性格や口調、関係性などを自由に入力...',
  toastAiCharSaved: (name) => `「${name}」の設定を保存しました`,
  aiGlobalModalTitle: '設定',
  aiGlobalModalSub: 'この会話でのプロフィール・背景・ペース・API 接続を設定します（下のボタンで全 AI 会話へ適用可能）。',
  aiGlobalTabProfile: 'プロフィール・背景',
  aiGlobalTabChat: '会話・時刻・言語',
  aiGlobalTabApi: '接続・メンバー',
  aiGlobalApiToggle: '共通の API Key を使う',
  aiGlobalApiDesc: 'この会話で個別キー未設定のメンバーに適用',
  aiFollowUpToggle: '会話のあと別のメンバーも続けて反応する',
  aiFollowUpDesc: '返信後、設定確率でもう1人が一言返します',
  aiFollowUpProbLabel: (prob) => `続けて反応する確率：${prob}%`,
  aiUserIdentityTitle: '自分のプロフィール',
  aiUserNamePlaceholder: '表示名（初期値：あなた）',
  aiUserAvatarLabel: 'アイコン',
  aiUploadAvatarBtn: '画像をアップロード',
  aiResetAvatarBtn: '初期画像に戻す',
  aiUserPersonaLabel: '自分の立場・メモ',
  aiUserPersonaPlaceholder: '例：ナイトコードの作曲担当や友人として会話に参加...',
  aiWorldviewTitle: '共通の舞台・世界観',
  aiWorldviewPlaceholder: 'メンバー全員に共有したい背景や、今夜の作業状況など...',
  aiTimeModeTitle: 'メッセージの時刻',
  aiTimeModeRealtime: '端末の現在時刻を使う',
  aiTimeModeRealtimeSub: '送信時の現在時刻を使用',
  aiTimeModeInferred: '場面に合わせて AI が時刻を決める',
  aiTimeModeInferredSub: '話題や作息に合わせて時刻を進行',
  aiCharPromptSectionTitle: 'メンバーごとの接続・設定',
  aiCharPromptSectionDesc: '',
  aiConfiguredCharsCount: (ready, total) => `オンライン ${ready} / ${total}`,
  toastAiGlobalSaved: 'この会話の設定を保存しました',
  aiEmptyTitle: (title) => `${title} のチャット`,
  aiEmptySub: '下の入力欄から送信できます。右上の青い点で設定、黄色い点で自動会話、左メニューでメンバー追加・削除を行えます。',
  aiEmptyReadySummary: (ready, total) => `話せるメンバー：${ready} / ${total}`,
  aiOpenGlobalQuickBtn: '設定を開く',
  aiOpenGuideBtn: 'ガイドを見る',
  aiHeaderGuideBtn: 'ガイド',
  aiOwnKeyBadge: '個別キー使用',
  aiNoKeyStatusBadge: 'キー未設定',
  aiOfflineStatusBadge: 'オフライン',
  aiGeneratingStatus: (name) => `${name} が入力中...`,
  aiToastBusy: '返信の生成中です',
  aiToastNoConfiguredChar: 'オンラインでキー設定済みのメンバーがいません',
  aiToastAllOffline: '設定済みのメンバーが全員オフラインです',
  aiToastCharOffline: (name) => `「${name}」は今オフラインです`,
  aiToastTargetMissingKey: (name) => `「${name}」の API Key がまだ設定されていません`,
  aiToastRequestFailed: (name, reason) => `${name} の返信に失敗しました（${reason}）`,
  aiGuideTitle: 'AI チャットガイド',
  aiGuideBadges: ['1 / 5', '2 / 5', '3 / 5', '4 / 5', '5 / 5'],
  aiGuideStep1Title: '画面とメニュー',
  aiGuideStep1Desc:
    '通常画面のまま下の入力欄から会話できます（Aa 太字・@メンション対応）。右上の青い点で設定、左上の「25時、ナイトコードで。▾」から設定・使用量・通常会話コピー・このガイドを開け、左のメンバー欄から会話ごとの追加や削除も行えます。',
  aiGuideStep1Note: '',
  aiGuideStep2Title: 'API 接続とメンバー管理',
  aiGuideStep2Desc:
    '左側の「メンバー追加」や各メンバーの「···」（長押し・右クリック）から、メンバーの追加・編集・会話ごとの削除、さらに OpenAI 互換・DeepSeek・Gemini・Claude の個別接続や初期設定を行えます。',
  aiGuideStep3Title: '状態連動・時刻ペース・返信設定',
  aiGuideStep3Desc:
    '通話・オンライン・ミュート・オフラインは AI へ共有されます。AI 時刻推算＋5段階ペースはメッセージ時刻に直接記録。返信長さ、Web 検索、深い思考、返信言語にも対応。',
  aiGuideStep4Title: 'ファイル送信と黄色い点の自動会話',
  aiGuideStep4Desc:
    '文脈に応じて @メンションやファイルカードも送信します。右上の黄色い点から「連続会話」と5秒〜30分の「陪伴（おとも）モード」（状態ランダム切替可）を開始・停止できます。',
  aiGuideStep5Title: '使用量・メッセージ編集・コピー',
  aiGuideStep5Desc:
    '「25時▾」の「API 使用量モニター」で応答トークンを確認できます。メッセージ長押しで編集・やり直し・削除が可能で、「通常会話へコピー」でメインページに複製できます。',
  aiGuideOpenConfigBtn: '設定を開く',
  editMessageBtn: '編集',
  regenerateMessageBtn: 'やり直す',
  saveEditBtn: '保存',
  toastMessageUpdated: 'メッセージを更新しました',
  aiHeaderContinueBtn: '続けて話す',
  aiHeaderStopBtn: '停止',
  aiHeaderSettingsBtn: '設定',
  aiDropdownSettingsBtn: '設定',
  aiDropdownContinueBtn: '続けて話す',
  aiDropdownAutoChatBtn: '自動会話',
  aiUserAvatarPresetLabel: '既定アイコン',
  aiReplyLengthLabel: '返信の長さ',
  aiReplyLengthShort: '短め',
  aiReplyLengthNormal: 'ふつう',
  aiReplyLengthDetailed: 'くわしく',
  aiDetailedMaxCharsLabel: (max) => `くわしく時の最大文字数：${max} 文字`,
  aiDetailedMaxCharsDesc: '長めの返答を中心に短い相槌も混ぜつつ、この文字数を超えないよう調整します。',
  aiTemperatureLabel: (temp) => `ゆらぎ (Temperature)：${temp.toFixed(2)}`,
  aiCharTempUseGlobalBtn: '共通設定に戻す',
  aiFillPresetBtn: 'Nightcord 初期設定を入れる',
  aiToastPresetFilled: (name) => `${name} の初期設定を入れました`,
  aiTestConnBtn: '接続テスト',
  aiTestingConnBtn: '確認中...',
  aiTestConnOk: (latencyMs, model) => `接続できました（${latencyMs}ms · ${model}）`,
  aiTestConnFail: (detail) => `接続できませんでした：${detail}`,
  aiExportTranscriptBtn: '会話ログを保存 (.txt)',
  aiToastTranscriptExported: '会話ログをテキストで保存しました',
  aiToastAborted: '生成を止めました',
  aiToastPartialOffline: (names) => `オフラインのためスキップ：${names}`,
  aiToastPartialMissingKey: (names) => `キー未設定のためスキップ：${names}`,
  aiWebSearchToggle: 'Web 検索を使う',
  aiWebSearchDesc: '調べものや最近の話題が出たときに検索を有効化',
  aiThinkingToggle: '深い思考モードを使う（対応モデルのみ）',
  aiThinkingDesc: '対応モデルで推論を有効化（思考内容は表示されずトークンのみ集計）',
  aiGuideMenuBtn: 'AI ガイド',
  aiCopyToMainBtn: '通常会話へコピー',
  copyAiToMainModalTitle: '通常ページへコピー',
  copyAiToMainModalSub: '',
  copyAiToMainLabel: '新しい会話名',
  copyAiToMainPlaceholder: '例：深夜の打ち合わせ',
  copyAiToMainSummary: (count) => `コピーするメッセージ：${count} 件`,
  copyAiToMainConfirm: '作成してコピー',
  toastCopiedAiToMain: (title) => `「${title}」としてメインページにコピーしました`,
  aiAutoChatModalTitle: 'メンバー同士の自動会話',
  aiAutoChatModalSub: '',
  aiAutoChatModeLabel: '会話モード',
  aiAutoChatModeStandard: 'テンポよく連続会話',
  aiAutoChatModeStandardSub: '数秒おきに続けて発言',
  aiAutoChatModeCompanion: '陪伴（おとも）モード',
  aiAutoChatModeCompanionSub: '5秒〜30分のランダムな間隔で発言',
  aiAutoChatRandomPresenceToggle: '会話の合間に参加メンバーや通話状態をランダムに入れ替える',
  aiAutoChatRandomPresenceDesc: '発言の合間に通話・オンライン・ミュート・オフラインを切替',
  aiAutoChatIntervalLabel: (sec) => `発言の間隔：${sec} 秒`,
  aiAutoChatCompanionMinLabel: (sec) =>
    sec >= 60 ? `最短の間隔：${Math.round(sec / 60)} 分 (${sec} 秒)` : `最短の間隔：${sec} 秒`,
  aiAutoChatCompanionMaxLabel: (sec) =>
    sec >= 60 ? `最長の間隔：${Math.round(sec / 60)} 分 (${sec} 秒)` : `最長の間隔：${sec} 秒`,
  aiAutoChatCompanionTimeNote:
    'AI 時刻推算モードでは待機した秒数分だけ時刻が進みます',
  aiAutoChatStartBtn: 'はじめる',
  aiAutoChatToastStarted: '自動会話をはじめました（もう一度黄色い点で停止）',
  aiAutoChatToastStopped: '自動会話を止めました',
  aiAutoChatHeaderStopBtn: '自動会話を止める',
  aiTimeFrequencyLabel: '会話のペース傾向',
  aiTimeFreqHigh: '高頻度',
  aiTimeFreqHighDesc: '数分おきのテンポよいやり取りが中心',
  aiTimeFreqSomewhatHigh: 'やや高頻度',
  aiTimeFreqSomewhatHighDesc: '短い間隔が多めで、たまに長めの間が空く',
  aiTimeFreqBalanced: 'バランス',
  aiTimeFreqBalancedDesc: '短い会話と時間経過が自然に混ざる',
  aiTimeFreqSomewhatLow: 'やや低頻度',
  aiTimeFreqSomewhatLowDesc: '数十分〜数時間おきが中心',
  aiTimeFreqLow: '低頻度',
  aiTimeFreqLowDesc: '数時間以上あけて話すことが多め',
  aiOutputLanguageLabel: '返信の言語',
  aiOutputLanguageHint: '',
  aiOutputLangAuto: '自動',
  aiOutputLangZhCn: '简体中文',
  aiOutputLangZhTw: '繁體中文',
  aiOutputLangEn: 'English',
  aiOutputLangJa: '日本語',
  aiUsageBtn: 'API 使用量モニター',
  aiUsageModalTitle: 'API 使用量モニター',
  aiUsageModalSub: 'API 応答に含まれる実トークン数のみ集計。',
  aiUsageSessionTitle: '今のセッション',
  aiUsageHistoryTitle: 'これまでの累計',
  aiUsageResetSessionBtn: '今のセッションをリセット',
  closeModal: '閉じる',
  aiUsageToastSessionReset: '今のセッションの統計をリセットしました',
  aiUsageRequestsLabel: 'リクエスト',
  aiUsageKnownRequestsLabel: '集計できた回数',
  aiUsageUnknownRequestsLabel: '内訳なし',
  aiUsageInputLabel: '入力',
  aiUsageOutputLabel: '出力',
  aiUsageTotalLabel: '合計',
  aiUsageThinkingLabel: '思考',
  aiUsageCachedLabel: 'キャッシュ',
  aiUsageExtraLabel: 'その他',
  aiUsageUnknown: '未知',
  aiUsagePartialUnknownNote: (unknownCount) => `内 ${unknownCount} 件は未返却`,
  aiUsageCostNotice: 'API 応答の生トークン数のみ集計（請求額とは別）。未返却は「未知」表示。',
  aiUsageBreakdownTitle: '通信履歴',
  aiUsageFilterSession: '今のセッション',
  aiUsageFilterHistory: 'すべて',
  aiUsageNoRecords: 'まだ記録がありません。',
  aiUsageStatusOk: '成功',
  aiUsageStatusError: '失敗',
  aiUsagePurposeChat: '返信',
  aiUsagePurposeFollowUp: '追撃',
  aiUsagePurposeAutoChat: '自動会話',
  aiUsagePurposeContinue: '続けて話す',
  aiUsagePurposeRegenerate: 'やり直し',
  aiUsagePurposeTimeAnalysis: '時刻推算',
  aiUsagePurposeTest: '接続テスト',
  errorDetailsBtn: '詳細を見る',
  errorModalTitle: 'エラー診断',
  errorScreenshotHint:
    '共有・切り分け時はこの画面をそのままスクリーンショットしてください（キーやトークンはマスク済み）。',
  errorSummaryHeading: '原因と解析',
  errorWhatHappenedHeading: '発生状況',
  errorContextHeading: 'コンテキスト・状態スナップショット',
  errorRecentActionsHeading: '操作タイムライン',
  errorSuggestionsHeading: '対処手順',
  errorTechnicalHeading: '生の技術詳細・ヘッダー',
  errorDeviceHeading: '端末・画面・ネットワーク・ストレージ',
  errorCopyReportBtn: '診断テキストをコピー',
  errorCopiedReportToast: '診断情報をコピーしました',
  errorCodeLabel: 'コード',
  errorTimeLabel: '発生時刻',
  errorCategoryLabel: '分類',
  errorCharNameRequired: 'キャラクター名が空です',
  stagePageBtn: 'ナイトコード ステージ',
  stageGuideTitle: 'ステージ画面の操作方法',
  stageGuideStep1Title: '配色テーマの切り替え（大きいアイコン）',
  stageGuideStep1Desc:
    '左上の紺色の大きい Nightcord アイコンをクリックすると、「colors（奏・まふゆ）」と「colorslist2（絵名・瑞希）」を切り替えます。',
  stageGuideStep2Title: 'メイン画面に戻る（上の NIGHTCORD ロゴ）',
  stageGuideStep2Desc:
    '一番上の黒いバー左にある光る紫の「NIGHTCORD」ロゴをクリックすると、元のチャット画面に戻ります。',
  stageGuideDismissBtn: 'はじめる',
  stageLogoBackAria: 'NIGHTCORD（メイン画面へ戻る）',
  stageToggleThemeAria: 'Nightcord テーマ切り替え',
  stageMenuAria: 'メニュー（装飾）',
  stageSearchAria: '検索（選択のみ）',
  charApplyGlobalLabel: 'すべての会話に反映',
  toastCharSavedGlobal: (name) => `全会話でキャラ「${name}」を更新しました`,
  removeCharGlobalBtn: '全会話から削除',
  toastCharRemovedGlobal: (name, count) => `${count} 件の会話から「${name}」を削除しました`,
  aiScopedConvHint: (title) => `対象：「${title}」`,
  aiGlobalCopyAllBtn: '全 AI 会話に適用',
  toastAiGlobalCopiedAll: (count) => `全 ${count} 件の AI 会話に設定を適用しました`,
  editCharMenuBtn: 'メンバー編集',
  addMemberSidebarBtn: 'メンバー追加',
  charEditorCreateTitle: 'メンバーを追加',
  charEditorEditTitle: 'メンバーを編集',
  charEditorScopedHint: (title) => `通常は「${title}」のみに反映されます`,
  downloadsPageBtn: 'アプリをダウンロード',
  downloadsPageTitle: 'Nightcord ダウンロードセンター',
  downloadsPageSubtitle:
    '公式サイト（download.esahhk.xyz）または GitHub Releases の予備ミラーから各プラットフォーム向けパッケージを取得できます。',
  downloadsDetectedDevice: (platformLabel) => `利用中の環境：${platformLabel}`,
  downloadsDetectedBadge: 'この端末向け',
  downloadsApkPriorityNote: 'Android APK を先頭に配置し、Windows / macOS / Linux / iOS の順に表示しています。',
  downloadsLatestLabel: '最新',
  downloadsMinVersionLabel: (ver) => `対応下限 v${ver}`,
  downloadsSyncedAtLabel: '同期日時',
  downloadsPublishedAtLabel: '公開日時',
  downloadsVersionSelectLabel: 'バージョン履歴',
  downloadsChangelogTitle: 'リリースノート・変更内容',
  downloadsChangelogEmpty: 'このバージョンの更新メモは記載されていません。',
  downloadsBtnLabel: 'ダウンロード',
  downloadsSha256Label: 'SHA-256',
  downloadsCopySha256Btn: 'SHA-256 をコピー',
  downloadsCopiedSha256Toast: 'SHA-256 ハッシュをコピーしました',
  downloadsNoAssetForPlatform: (platformLabel) => `このバージョンには ${platformLabel} 用ファイルがまだありません。`,
  downloadsManifestLinkLabel: '/app/version.json を見る',
  downloadsLoadingLabel: 'バージョン情報を読み込み中...',
  downloadsLoadErrorTitle: 'ソフトウェア情報の読み込みに失敗しました',
  downloadsRetryBtn: '再試行',
  downloadsPlatformAndroid: 'Android (APK)',
  downloadsPlatformWindows: 'Windows',
  downloadsPlatformMacos: 'macOS',
  downloadsPlatformLinux: 'Linux',
  downloadsPlatformIos: 'iOS',
  downloadsPlatformUnknown: '自動判別なし',
  downloadsSourceLabel: 'ダウンロード元',
  downloadsSourcePrimaryBtn: 'メイン回線 (download.esahhk.xyz)',
  downloadsSourceGithubBtn: '予備 (GitHub Releases)',
  downloadsSwitchToGithubBtn: 'ダウンロードできない？GitHub 予備に切替',
  downloadsSwitchToPrimaryBtn: 'メイン回線 (download.esahhk.xyz) に戻す',
  downloadsBackupLinkLabel: 'GitHub 予備',
  downloadsPrimaryLinkLabel: 'メイン回線',
  privacyLinkLabel: 'プライバシーポリシー',
  privacyGuideHint: 'プライバシーポリシー',
  privacyModalTitle: 'プライバシーについて',
  privacyModalSubtitle: '実際の動作に沿って、データの保存場所と通信内容をそのまま記載しています。',
  privacySections: [
    {
      title: '個人情報は一切取得しません',
      dotColor: '#45DDFD',
      body: 'アカウント登録・ログインは不要で、氏名・メールアドレス・電話番号・端末IDの収集や、広告SDK・追跡用Cookieは使っていません。',
    },
    {
      title: '会話やメディアはすべて端末内に保存',
      dotColor: '#FFDD57',
      body: '作成した会話・メッセージ・キャラ設定・表示言語や、AIモードで入力したAPI Key・接続先URL・トークン使用履歴はブラウザの localStorage / sessionStorage に、画像・動画・音声・録音・独自アイコンは IndexedDB にのみ保存されます。いつでも「書出し」でバックアップしたり、「ローカルキャッシュを全消去」で削除できます。',
    },
    {
      title: '訪問回数だけのカウント通信',
      dotColor: '#FE55A8',
      body: 'オンラインでページを開いた際（管理ページやオフライン環境を除く）、来訪総数を数えるためだけに /api/hit へ通信し、D1 データベース上の合計カウントを 1 増やします（アクセス数を数えるだけでもちょっと楽しいので！）。個人の特定や行動記録は保存しません。',
    },
    {
      title: 'AI チャットモード時の外部接続',
      dotColor: '#45DDFD',
      body: '通常の編集・没入・自動再生モードでは AI サーバーへ何も送信しません。AI チャットモードで自ら API Key を設定した場合のみ、ブラウザから指定した接続先（チャット・画像・音楽・動画・テキスト生成 API）へ直接送信されます。「Web 検索」を有効にした場合も、その提供元側で処理され、当サイトがキーや会話を中継・保存することはありません。',
    },
    {
      title: 'ダウンロード・診断パネル・外部リンク',
      dotColor: '#9A96E4',
      body: 'アプリダウンロード画面は公開リリース一覧を読み込み、download.esahhk.xyz または GitHub Releases から取得します。エラー診断パネルでは API Key 等をマスク表示し、自動送信は行いません（メール等で手動共有した場合のみ送信されます）。外部リンクや Web フォントは各サービスの規約に従います。',
    },
  ],
  copyMessageBtn: 'コピー',
  toastMessageCopied: 'メッセージをコピーしました',
  aiUsagePurposeMediaGen: '画像/音楽/動画生成',
  aiUsagePurposeTextFile: 'テキスト生成',
  aiFileFreqLabel: 'ファイル添付の頻度',
  aiFileFreqHint: 'AI が曲デモ・ラフ画・歌詞テキストなどを自発的に送る頻度です。',
  aiFileFreqOff: '送らない',
  aiFileFreqLow: '低め',
  aiFileFreqNormal: 'ふつう',
  aiFileFreqHigh: '高め',
  aiFileFreqFrequent: '頻繁',
  aiReplyLengthCadenceHint: '「短め」「くわしく」のどちらを選んでも、会話が続くと自然なリズムとして時折長め・短めの返信が混ざります。',
  aiGlobalTabMedia: 'メディア・TXT',
  aiMediaIntro: 'ここで画像・音楽・動画の生成 API を有効にすると、AI が会話中にファイルタグを出したとき実データを生成してブラウザ内に保存・表示します。アドレスは https:// のみ安全許可されます。',
  aiMediaEnableToggle: '有効にする',
  aiMediaReuseChatToggle: '未入力時はチャット用の接続先と Key を流用する',
  aiMediaPresetLabel: 'サービス・プリセット',
  aiMediaModelPlaceholder: 'モデル名を入力',
  aiMediaVoiceLabel: '音声 (Voice)',
  aiMediaImageSectionTitle: '画像生成 API',
  aiMediaImageSectionDesc: 'AI が .png / .jpg を送るときに実画像を生成し、チャット内に表示します。',
  aiMediaMusicSectionTitle: '音楽・音声生成 API',
  aiMediaMusicSectionDesc: 'AI が .mp3 / .wav を送るときに音源を生成し、カードから再生できるようにします。',
  aiMediaVideoSectionTitle: '動画生成 API',
  aiMediaVideoSectionDesc: 'AI が .mp4 などを送るときに動画クリップを生成し、カードから再生できるようにします。',
  aiTextFileSectionTitle: '.txt / メモファイル生成設定',
  aiTextFileSectionDesc: 'AI が .txt や .md を送るときの中身をどの API で書くか選びます。',
  aiTextFileModeChatApi: 'チャット API をそのまま使う',
  aiTextFileModeChatApiSub: '発言メンバーまたは共通のチャット API で本文を生成',
  aiTextFileModeCustom: '専用の API を指定する',
  aiTextFileModeCustomSub: 'テキストファイル用に別の接続先・モデル・Key を使う',
  aiMediaTestBtn: '接続確認',
  aiMediaTestingBtn: '確認中...',
  aiMediaTestOk: (latencyMs, detail) => `接続できました（${latencyMs}ms · ${detail}）`,
  aiMediaTestFail: (detail) => `接続できませんでした：${detail}`,
  aiTextFileEnableToggle: '有効にする',
  aiImageDisplayModeLabel: '表示形式',
  aiImageDisplayModeImage: '画像を表示',
  aiImageDisplayModeCard: 'ファイル名カードのみ',
  aiShellFileStatusNotGenerated: '実ファイル未生成',
  aiShellFilePromptLabel: '生成プロンプト / 指示',
  aiShellFileNoDataHint: 'この添付はプレースホルダーのため実データはまだ保存されていません。設定の「メディア・TXT」から対応する API を有効にすると、次回から自動で実ファイルが生成されます。',
  aiShellFileActionHint: 'プロンプトをコピーして再利用できます。',
  aiAudioPlayLabel: '再生',
  aiAudioPauseLabel: '一時停止',
  playbackExportVideoBtn: '動画を書き出し',
  videoExportTitle: '再生動画を書き出し',
  videoExportSubtitle: '実際の Nightcord 画面・コンポーネント・自動再生設定をそのまま動画化します。',
  videoExportLayoutLabel: '画面スタイル',
  videoExportDesktopLabel: 'PC スタイル (16:9)',
  videoExportDesktopSub: 'サイドバー・会話・メンバー・入力欄をそのまま再現',
  videoExportMobileLabel: 'スマホスタイル (9:16)',
  videoExportMobileSub: 'モバイル縦画面のレイアウトと間隔をそのまま再現',
  videoExportResolutionLabel: '解像度',
  videoExportFpsLabel: 'フレームレート',
  videoExportFormatLabel: '形式 / コーデック',
  videoExportAudioLabel: '音声を含める',
  videoExportAudioSub: 'ローカル保存のボイス・音声ファイルをタイムライン同期で合成',
  videoExportInheritedTitle: '引き継ぐ自動再生設定',
  videoExportInheritedSummary: (steps, durationText, pacingText) =>
    `${pacingText} · 全 ${steps} ステップ · 推定約 ${durationText}`,
  videoExportStartBtn: '書き出し開始',
  videoExportCancelBtn: 'キャンセル',
  videoExportDownloadBtn: '動画ファイルを保存',
  videoExportRetryBtn: 'もう一度書き出す',
  videoExportCloseBtn: '閉じる',
  videoExportPreparingLabel: 'レンダリング環境と素材を準備中...',
  videoExportProgressLabel: (percent) => `書き出し中 ${percent}%`,
  videoExportEtaLabel: (eta) => `残り目安 ${eta}`,
  videoExportDoneLabel: (filename, sizeText) => `完了：${filename}（${sizeText}）`,
  videoExportCancelledLabel: '書き出しをキャンセルしました',
  videoExportUnsupportedHint: 'このブラウザ環境では動画エンコードに必要な API（MediaRecorder / captureStream）または対応コーデックが見つかりません。',
  videoExportCompatibilityNote: '検出済みのブラウザ標準エンコーダーのみ表示されます。拡張子の偽装は行いません。',
  videoExportNoFormatsError: '利用可能な動画エンコード形式が検出されませんでした。',
  videoExportFailedPrefix: '書き出しに失敗しました',
  videoExportNoContentError: '書き出せるメッセージまたは状態イベントがありません。',
  videoExportPacingTimelineExact: '完全実時間流速',
  videoExportPacingTimelineScale: (scale) => `等比例流速 (${scale}×)`,
  videoExportPacingEven: (sec) => `固定間隔 (${sec}s)`,
  videoExportAudioCountNote: (count) => `ローカル音声 ${count} 件を合成予定`,
  videoExportAudioNoneNote: '同期可能なローカル音声なし',
  videoExportRealDurationNote: '実際のエンコード時間は動画の長さと解像度に応じて変動します。',
};

const ZH_TEXT: UiText = {
  guideTitle: 'nightcord 使用引导',
  stepBadges: ['步骤 1 / 6', '步骤 2 / 6', '步骤 3 / 6', '步骤 4 / 6', '步骤 5 / 6', '步骤 6 / 6'],
  step1Title: '选择引导与操作界面语言',
  step1Desc: '选择后续引导与菜单按钮的显示语言。',
  step1Note:
    '默认直接进入编辑模式。无论界面语言怎么切换，沉浸画面里的角色名与原版界面都保持日文。',
  step2Title: '对话管理、AI 模式与 UI 模板',
  step2Desc:
    '点左上角「25時、ナイトコードで。▾」可切换或新建对话、进入「AI 对话模式」、打开开源 UI 模板、导入导出备份（含 AI 数据与媒体）、清空缓存或重看引导。',
  step3Title: '编辑模式（默认启动・蓝色圆点）',
  step3Desc:
    '在下方编辑栏切角色/改头像、发图片（卡片或原图）/MP4/MP3、开关「Aa」加粗与设置发送时间；点消息右侧「···」可编辑或删除，点左侧成员「···」可改状态与定时切换。',
  step3Label: '编辑模式・可发送与编辑',
  step4Title: '沉浸模式（右侧黄色按钮・黄色圆点）',
  step4Desc:
    '点右侧显眼的黄色「切换沉浸模式」按钮（或右上角第 2 个黄点）即可隐藏全部编辑控件，得到干净的原版浏览画面。',
  step4Label: '沉浸模式・纯净浏览',
  step5Title: '消息自动播放（红色圆点）',
  step5Desc:
    '点右上角红点回放消息和成员定时上下线：支持时间流速（实时间／等比例）或固定间隔（0.5–60 秒）、锚定今日或跨天推进，及自选起始消息。',
  step5Label: '自动播放模式',
  step6Title: 'AI 对话模式',
  step6Desc:
    '从左上角进入「AI 对话模式」直接在原版界面聊天，支持联网搜索、深度思考、语音状态同步、5 档 AI 时间、回复语言、用量统计、黄点群聊与复制到主页面。',
  step6Label: 'AI 对话模式',
  skip: '跳过',
  back: '上一步',
  next: '下一步',
  start: '开始使用',
  convListTitle: '对话列表',
  templateBadge: '模板',
  createConvTitle: '新建对话',
  createConvPlaceholder: '输入对话名称（例：雑談）',
  copyTemplateLabel: '复制模板对话内容',
  createConvBtn: '+ 添加对话',
  langLabel: '界面语言',
  editChar: '编辑',
  addChar: '+ 添加角色',
  sendImage: '图片',
  recordVoice: '录音',
  audioFile: '音频文件',
  recording: '录音中',
  send: '发送',
  stopCancel: '取消',
  charNamePlaceholder: '输入角色名称',
  chooseImage: '选择本地图片',
  cancel: '取消',
  save: '保存',
  add: '添加',
  imageModalTitle: '选择图片发送方式',
  imageModeLabel: '显示方式',
  imageModeCard: '仅显示文件名卡片',
  imageModeCardSub: '不显示原图，按原网页文件卡片样式展示',
  imageModeFull: '发送原图',
  imageModeFullSub: '在聊天中直接显示本地图片预览',
  imageFilenameLabel: '文件名（可编辑）',
  imageFilenamePlaceholder: '例如：ラフC.jpg',
  emptyConvTitle: (title) => `开始「${title}」的对话吧`,
  emptyConvSub: '点击右上角第 1 个蓝色圆点即可发消息',
  emptyConvSubStudio: '在下方选好角色就可以直接发消息或媒体；点右上黄色「切换沉浸模式」按钮可进入浏览视图。',
  switchImmersiveBtn: '切换沉浸模式',
  studioSpeakerLabel: '发言角色',
  studioGestureHint: '点消息右侧「···」编辑/删除 · 点成员右侧「···」切状态',
  studioInputPlaceholder: (name) => `以 ${name} 的身份发送消息`,
  toastStudioMode: '已切换到角色切换模式',
  toastConvCreated: (title) => `已创建对话「${title}」`,
  toastConvDeleted: '已删除该对话',
  toastCharSaved: (name) => `已保存角色「${name}」`,
  toastImageSaved: '图片已保存至本地并发送',
  toastAudioSaved: '音频已保存至本地并发送',
  toastVoiceSaved: '语音消息已保存至本地',
  toastMicUnsupported: '当前环境不支持录音，请选择本地音频文件',
  toastMicDenied: '未获取麦克风权限，请选择本地音频文件',
  toastBoldOn: '已开启加粗输入',
  toastBoldOff: '已关闭加粗输入',
  toastMuted: (name) => `已将 ${name} 静音`,
  toastUnmuted: (name) => `已取消 ${name} 静音`,
  toastProfile: (name) => `${name} 的资料`,
  toastDownloading: (filename, sizeLabel) => `正在下载 ${filename} (${sizeLabel})...`,
  dataSectionTitle: '本地数据管理',
  exportDataBtn: '导出',
  importDataBtn: '导入',
  clearCacheBtn: '一键清空本地缓存',
  clearModalTitle: '清空本地缓存',
  clearStep1Badge: '确认 1 / 2',
  clearStep2Badge: '最终确认 2 / 2',
  clearStep1Heading: '确定要清空本地缓存的消息吗？',
  clearStep1Desc:
    '将删除你创建的全部对话、消息、自定义角色及本地媒体，并恢复默认模板。',
  clearStep1Next: '下一步',
  clearStep2Heading: '再次确认：彻底清空全部缓存？',
  clearStep2Desc: '清空后无法恢复。',
  clearStep2Confirm: '确认清空',
  toastExportSuccess: '已将对话、设定与全部附件打包导出为 ZIP',
  toastImportSuccess: (count, aiCount = 0) =>
    aiCount > 0
      ? `已导入本地备份（普通对话 ${count} 个 / AI 对话 ${aiCount} 个）`
      : `已导入本地文件（共 ${count} 个对话）`,
  toastImportInvalid: '导入失败：文件格式无效',
  toastCacheCleared: '已清空本地缓存并恢复默认模板',
  timeBtnLabel: '时间',
  timeCustomToggle: '自定义发送时间',
  timeMinHint: (minTs) => `不能早于上一条消息（${minTs}）`,
  timeAnyHint: '可自由设置发送时间',
  timeEarlierError: (minTs) => `时间不能早于上一条消息（${minTs}）`,
  timeResetNow: '同步当前时间',
  playbackModalTitle: '消息自动播放设置',
  playbackModalSub: '',
  playbackPacingLabel: '发送节奏',
  playbackTimelineTitle: '按发送时间流速发送',
  playbackTimelineSub: '按真实时间差或等比例速度推进',
  playbackEvenTitle: '固定时间间隔发送',
  playbackEvenSub: '按固定间隔依次发送（0.5 秒 – 60 秒）',
  playbackIntervalLabel: (sec) => `固定发送间隔：${sec} 秒`,
  playbackStartLabel: '起始消息位置',
  playbackStartEmpty: '从没有消息开始（从头逐条发送）',
  playbackStartFromMsg: (index, username, timestamp, preview) =>
    `从第 ${index} 条开始（${username}・${timestamp}）${preview}`,
  playbackNoMessages: '当前对话暂无可播放的消息，请先在角色切换模式下添加消息。',
  playbackStartBtn: '开始',
  playbackCapNote: '最短间隔 0.5 秒；播放中再点红点可重设或取消。',
  toastPlaybackDone: '消息逐条播放已完成',
  playbackAnchorLabel: '时间基准',
  playbackAnchorTodayTitle: '锚定在今日时间',
  playbackAnchorTodaySub: '同月之前显示「13日 23:13」，跨月/跨年显示「2021年6月17日 15:30」',
  playbackAnchorFlowTitle: '不锚定（随播放时间推进）',
  playbackAnchorFlowSub: '以播放消息的时间为「今日」，跨过 24 点后之前的消息自动变为「昨日」',
  linksSectionTitle: '相关链接与反馈',
  reportIssueLabel: '报告问题',
  setOfflineBtn: '设为离线',
  setOnlineBtn: '设为在线',
  toastMemberOnline: (name) => `已将 ${name} 设为在线`,
  toastMemberOffline: (name) => `已将 ${name} 设为离线`,
  mentionTargetBtn: (name) => `@${name}`,
  mentionPickerTitle: '选择要 @ 的角色',
  deleteMessageBtn: '删除消息',
  toastMessageDeleted: '已删除该消息',
  sendMp4: 'MP4',
  sendMp3: 'MP3',
  sendFile: '文件',
  fileModalTitle: '文件发送设置',
  toastFileSaved: '文件已保存至本地并发送',
  yearUnit: '年',
  monthUnit: '月',
  dayUnit: '日',
  statusOnlineBtn: '在线',
  statusVoiceBtn: '语音聊天',
  statusOfflineBtn: '离线',
  toastMemberVoice: (name) => `已将 ${name} 设为语音聊天`,
  removeCharBtn: '移除角色',
  toastCharRemoved: (name) => `已移除角色「${name}」`,
  toastCannotRemoveLastChar: '至少需要保留 1 个角色',
  homepageLabel: '个人主页',
  tutorialLabel: '新手教程',
  githubLabel: 'GitHub',
  bilibiliLabel: 'B站',
  playbackTimelineModeLabel: '时间流速方式',
  playbackTimelineExact: '完全按发送时间流速',
  playbackTimelineExactSub: '严格按两条消息的真实时间差等待（最少 0.5 秒）',
  playbackTimelineProp: '等比例速度',
  playbackTimelinePropSub: '按倍率等比例缩放时间差（0.5 秒 – 1 分钟）',
  playbackSpeedLabel: (scale) => `等比例倍率：${scale}×`,
  videoTutorialSectionLabel: '视频教程',
  videoTutorialTitle: 'B站视频教程',
  youtubeTutorialTitle: 'YouTube 教程',
  videoTutorialBtn: '前往观看',
  templatePageBtn: '开源 UI 模板',
  templatePageTitle: 'Nightcord 本体 UI 开源模板',
  templatePageSubtitle:
    '抽离「25時、ナイトコードで。」本体界面（窗口栏、侧边栏、消息流、文件卡片与底部输入框）为独立前端模板。',
  templateBackBtn: '返回主应用',
  templatePreviewTitle: '本体 UI 实时预览',
  templatePreviewDesktop: '桌面视图',
  templatePreviewMobile: '移动端宽度',
  templatePaletteTitle: '配色色值（点击复制）',
  templateCodeTitle: '模板源码',
  templateCopyCodeBtn: '复制代码',
  templateCopiedBtn: '已复制',
  templateDownloadBtn: '下载模板文件',
  templateArchitectureTitle: '界面结构',
  templateArchitectureDesc:
    '由顶部窗口栏（#3E365B / 分界线 #29203B）、左侧频道与成员栏（#3E365B / 选中 #51476A）、消息流与文件卡片（#51476A / #6B6483）及底部输入框（#3E365B）组成。下方可直接复制或下载 TSX 组件与单文件 HTML。',
  templateLicenseNote:
    '代码与 UI 模板采用 CC BY-NC-SA 4.0；角色与 Nightcord 版权归 SEGA 所有。',
  templateCopiedColor: (hex) => `已复制色值 ${hex}`,
  templateSkillEntryTitle: 'Nightcord 风格指南 Skill（SKILL.md）',
  templateSkillEntryDesc:
    '包含整套配色、窗口比例、SVG 图标画法及组件写法的 Markdown 文件，可直接投喂给 AI 编程工具或参考复用。',
  templateSkillJumpBtn: '查看 / 复制 SKILL.md',
  templateSkillDownloadBtn: '下载 SKILL.md',
  templateSkillTab: 'Style Skill (SKILL.md)',
  statusAddTimeToggle: '为状态切换添加时间',
  statusAddTimeHint: '自动播放时按设定时间与消息同步切状态。',
  statusTimeInvalid: '请输入有效时间（HH:MM）',
  statusTimeSyncBtn: '同步时间',
  statusScheduledListLabel: (count) => `已添加的定时切换（${count}）`,
  toastStatusEventAdded: (name, statusLabel, timeLabel) =>
    `已记录 ${name} 在 ${timeLabel} 切换为「${statusLabel}」（自动播放时同步生效）`,
  toastStatusEventRemoved: '已删除该定时状态切换',
  toastStatusEventsCleared: '已清空当前对话的所有状态切换记录',
  playbackStatusSyncLabel: '左侧角色上下线同步',
  playbackStatusSyncOnTitle: '播放角色上下线状态',
  playbackStatusSyncOnSub: (count) =>
    count > 0
      ? `按设定时间与右侧消息同步切换（已记录 ${count} 条）`
      : '若长按左侧角色记录了切换时间，播放时会同步切换状态',
  playbackStatusSyncOffTitle: '仅播放右侧消息',
  playbackStatusSyncOffSub: '保持左侧角色栏当前状态不变，只逐条展示聊天消息',
  playbackStatusEventsManage: (count) => `管理已记录的状态切换（${count} 条）`,
  playbackClearStatusEventsBtn: '全部清空',
  aiModeBtn: 'AI 对话模式',
  aiModeBackBtn: '返回主页面',
  aiModeActiveBadge: '当前',
  aiCharSettingsBtn: 'AI 设置',
  aiReadyBadge: '已就绪',
  aiUnconfiguredBadge: '未填 Key',
  aiCharModalTitle: (name) => `${name} 的设定`,
  aiProviderPresetLabel: '常见官方预设',
  aiProviderPresetCustom: '自定义地址',
  aiProtocolLabel: '接口协议',
  aiProtocolOpenai: 'OpenAI 兼容（通用）',
  aiProtocolDeepseek: 'DeepSeek 官方 (api.deepseek.com)',
  aiProtocolGemini: 'Google Gemini API',
  aiProtocolAnthropic: 'Anthropic Claude API',
  aiBaseUrlLabel: '接口地址',
  aiBaseUrlHint: '浏览器直连请求，填写官方或支持跨域的兼容地址。',
  aiResetDefaultUrl: '恢复默认',
  aiApiKeyLabel: 'API Key',
  aiApiKeyPlaceholder: '填入你的 API Key',
  aiLocalOnlyNote: '仅存于当前浏览器本地。',
  aiUsingGlobalKeyBadge: '正使用全局 Key',
  aiModelLabel: '模型',
  aiFetchModelsBtn: '获取列表',
  aiFetchingModels: '获取中...',
  aiFetchModelsOk: (count) => `已加载 ${count} 个模型`,
  aiFetchModelsFail: '获取失败，可以直接手填模型名',
  aiCustomModelPlaceholder: '输入模型名称（如 deepseek-chat / gpt-4o-mini）',
  aiPromptLabel: '角色人设与说话习惯',
  aiPromptPlaceholder: '写下角色的性格、口吻、和你的关系...',
  toastAiCharSaved: (name) => `已保存「${name}」的设定`,
  aiGlobalModalTitle: '设置',
  aiGlobalModalSub: '默认只保存给当前会话；如果想让所有 AI 会话共用，点左下角「应用到全局」即可。',
  aiGlobalTabProfile: '身份与背景',
  aiGlobalTabChat: '对话与时间',
  aiGlobalTabApi: '接口与成员',
  aiGlobalApiToggle: '启用共享 API Key',
  aiGlobalApiDesc: '当前会话里未单独填 Key 的成员共用这套配置',
  aiFollowUpToggle: '偶尔让其他成员接话',
  aiFollowUpDesc: '一条回复后，按概率触发另一位在线成员接一句',
  aiFollowUpProbLabel: (prob) => `接话几率：${prob}%`,
  aiUserIdentityTitle: '我的资料',
  aiUserNamePlaceholder: '显示昵称（默认：あなた）',
  aiUserAvatarLabel: '我的头像',
  aiUploadAvatarBtn: '上传头像',
  aiResetAvatarBtn: '恢复默认',
  aiUserPersonaLabel: '我的身份 / 个人简介',
  aiUserPersonaPlaceholder: '比如：负责编曲的社团成员、认识很久的朋友...',
  aiWorldviewTitle: '共同世界观与背景',
  aiWorldviewPlaceholder: '写下大家共享的世界观、深夜连线的缘由或眼下的剧情背景...',
  aiTimeModeTitle: '消息发送时间',
  aiTimeModeRealtime: '按设备当前时间',
  aiTimeModeRealtimeSub: '直接使用当前本地时间',
  aiTimeModeInferred: '由 AI 根据对话推算时间',
  aiTimeModeInferredSub: '随聊天气氛和作息往后推进时间',
  aiCharPromptSectionTitle: '成员单独设定',
  aiCharPromptSectionDesc: '',
  aiConfiguredCharsCount: (ready, total) => `在线可聊 ${ready} / ${total}`,
  toastAiGlobalSaved: '已保存当前会话设置',
  aiEmptyTitle: (title) => `${title}`,
  aiEmptySub: '直接在下方发消息就能聊起来；点右上角蓝点打开设置，黄点开启自由互动，左侧栏可管理当前会话成员。',
  aiEmptyReadySummary: (ready, total) => `在线成员 ${ready} / ${total}`,
  aiOpenGlobalQuickBtn: '打开设置',
  aiOpenGuideBtn: '查看新手引导',
  aiHeaderGuideBtn: '引导',
  aiOwnKeyBadge: '独立 Key',
  aiNoKeyStatusBadge: '未填 Key',
  aiOfflineStatusBadge: '离线中',
  aiGeneratingStatus: (name) => `${name} 正在输入...`,
  aiToastBusy: '还在输入中，稍等一下',
  aiToastNoConfiguredChar: '还没有在线且填好 Key 的成员，请先在设置或点左侧成员配置接口。',
  aiToastAllOffline: '填好 Key 的成员目前都离线了，可在左侧切换为在线或语音聊天。',
  aiToastCharOffline: (name) => `${name} 现在离线中`,
  aiToastTargetMissingKey: (name) => `${name} 还没填 API Key`,
  aiToastRequestFailed: (name, reason) => `${name} 回复失败（${reason}）`,
  aiGuideTitle: 'AI 新手引导',
  aiGuideBadges: ['1 / 5', '2 / 5', '3 / 5', '4 / 5', '5 / 5'],
  aiGuideStep1Title: '界面与菜单',
  aiGuideStep1Desc:
    '保持原版聊天界面，底部可直接发消息（支持 Aa 加粗与 @）。右上角蓝点打开当前会话设置，左上角「25時、ナイトコードで。▾」包含设置、用量监测、复制到主页和本引导；左侧成员栏可直接增删当前会话成员。',
  aiGuideStep1Note: '',
  aiGuideStep2Title: '接口连接与成员管理',
  aiGuideStep2Desc:
    '支持共享 Key，也支持在左侧点「添加成员」或点击成员「···」（长按/右键）编辑昵称头像、移除当前会话成员，或单独配置 OpenAI 兼容、DeepSeek、Gemini、Claude 接口与预设人设。',
  aiGuideStep3Title: '状态感知、时间节奏与回复',
  aiGuideStep3Desc:
    '语音通话、静音、在线、离线状态同步给 AI。开启 AI 推算时间后可设 5 档频率，时间写入消息时间戳不混入正文；另支持联网搜索、深度思考、篇幅上限与回复语言。',
  aiGuideStep4Title: '文件卡片与黄点自由互动',
  aiGuideStep4Desc:
    '成员会视对话情况 @ 别人或发文件卡片。右上角黄点支持标准连聊，或 5 秒～30 分钟不定时发言的「陪伴模式」（可随机切上下线/语音），再点黄点即可停止。',
  aiGuideStep5Title: '用量监测、消息操作与复制到主页',
  aiGuideStep5Desc:
    '在「25時▾」打开「API 用量监测」可看每次和累计 Token。长按消息可编辑、重新生成或删除，也能导出 .txt 或复制到主页面。',
  aiGuideOpenConfigBtn: '去配置设置',
  editMessageBtn: '编辑',
  regenerateMessageBtn: '重新生成',
  saveEditBtn: '保存',
  toastMessageUpdated: '已更新消息',
  aiHeaderContinueBtn: '续聊',
  aiHeaderStopBtn: '停止',
  aiHeaderSettingsBtn: '设置',
  aiDropdownSettingsBtn: '设置',
  aiDropdownContinueBtn: '续聊',
  aiDropdownAutoChatBtn: '随机发言',
  aiUserAvatarPresetLabel: '快捷头像',
  aiReplyLengthLabel: '回复长度',
  aiReplyLengthShort: '简短',
  aiReplyLengthNormal: '适中',
  aiReplyLengthDetailed: '详细',
  aiDetailedMaxCharsLabel: (max) => `详细模式字数上限：${max} 字`,
  aiDetailedMaxCharsDesc: '长句较多同时交织少量短句，单条回复严格不超过设定字数。',
  aiTemperatureLabel: (temp) => `随机度 (Temperature)：${temp.toFixed(2)}`,
  aiCharTempUseGlobalBtn: '跟随默认',
  aiFillPresetBtn: '填入 Nightcord 预设',
  aiToastPresetFilled: (name) => `已填入「${name}」的预设人设`,
  aiTestConnBtn: '测试连接',
  aiTestingConnBtn: '连接中...',
  aiTestConnOk: (latencyMs, model) => `连接成功（${latencyMs}ms · ${model}）`,
  aiTestConnFail: (detail) => `连接失败：${detail}`,
  aiExportTranscriptBtn: '导出对话 (.txt)',
  aiToastTranscriptExported: '已导出对话记录',
  aiToastAborted: '已停止回复',
  aiToastPartialOffline: (names) => `已跳过离线成员：${names}`,
  aiToastPartialMissingKey: (names) => `已跳过未配 Key 的成员：${names}`,
  aiWebSearchToggle: '允许联网搜索',
  aiWebSearchDesc: '聊到近况或需要查资料时联网检索',
  aiThinkingToggle: '开启深度思考模式（如模型支持）',
  aiThinkingDesc: '仅支持思考链的模型生效，过程不展示在聊天中',
  aiGuideMenuBtn: 'AI 新手引导',
  aiCopyToMainBtn: '会话复制到主页面',
  copyAiToMainModalTitle: '复制到主页面',
  copyAiToMainModalSub: '',
  copyAiToMainLabel: '新对话名称',
  copyAiToMainPlaceholder: '比如：深夜随便聊聊',
  copyAiToMainSummary: (count) => `共包含 ${count} 条消息`,
  copyAiToMainConfirm: '保存并复制',
  toastCopiedAiToMain: (title) => `已保存到主页面对话「${title}」`,
  aiAutoChatModalTitle: '成员自由互动',
  aiAutoChatModalSub: '',
  aiAutoChatModeLabel: '互动模式',
  aiAutoChatModeStandard: '标准连聊',
  aiAutoChatModeStandardSub: '按固定秒数连续轮流接话',
  aiAutoChatModeCompanion: '陪伴模式',
  aiAutoChatModeCompanionSub: '按 5 秒～30 分钟随机间隔不定时发言',
  aiAutoChatRandomPresenceToggle: '过程中随机切换上下线与通话状态',
  aiAutoChatRandomPresenceDesc: '轮流发言的间隙随机切换语音、在线、静音或离线',
  aiAutoChatIntervalLabel: (sec) => `每轮间隔：${sec} 秒`,
  aiAutoChatCompanionMinLabel: (sec) =>
    sec >= 60 ? `最短间隔：${Math.round(sec / 60)} 分钟 (${sec} 秒)` : `最短间隔：${sec} 秒`,
  aiAutoChatCompanionMaxLabel: (sec) =>
    sec >= 60 ? `最长间隔：${Math.round(sec / 60)} 分钟 (${sec} 秒)` : `最长间隔：${sec} 秒`,
  aiAutoChatCompanionTimeNote:
    '在「AI 推算时间」模式下，消息时间会按实际等待时长推进',
  aiAutoChatStartBtn: '开始互动',
  aiAutoChatToastStarted: '自由互动已开始（再点一下右上角小黄点结束）',
  aiAutoChatToastStopped: '已停止自由互动',
  aiAutoChatHeaderStopBtn: '结束互动',
  aiTimeFrequencyLabel: '聊天频率倾向',
  aiTimeFreqHigh: '高频',
  aiTimeFreqHighDesc: '几分钟内的连续互动为主',
  aiTimeFreqSomewhatHigh: '偏高频',
  aiTimeFreqSomewhatHighDesc: '短间隔较多，偶尔隔久一点',
  aiTimeFreqBalanced: '均衡',
  aiTimeFreqBalancedDesc: '短、中、长间隔自然交替',
  aiTimeFreqSomewhatLow: '偏低频',
  aiTimeFreqSomewhatLowDesc: '中长间隔较多，偶尔连聊几句',
  aiTimeFreqLow: '低频',
  aiTimeFreqLowDesc: '聊天稀疏，经常隔上几个小时',
  aiOutputLanguageLabel: '回复语言',
  aiOutputLanguageHint: '',
  aiOutputLangAuto: '自动',
  aiOutputLangZhCn: '简体中文',
  aiOutputLangZhTw: '繁体中文',
  aiOutputLangEn: 'English',
  aiOutputLangJa: '日本語',
  aiUsageBtn: 'API 用量监测',
  aiUsageModalTitle: 'API 用量监测',
  aiUsageModalSub: '仅统计接口返回的实际用量字段。',
  aiUsageSessionTitle: '本次会话',
  aiUsageHistoryTitle: '历史累计',
  aiUsageResetSessionBtn: '重置本次统计',
  closeModal: '关闭',
  aiUsageToastSessionReset: '已清零本次统计，历史累计保留',
  aiUsageRequestsLabel: '请求次数',
  aiUsageKnownRequestsLabel: '含用量数据',
  aiUsageUnknownRequestsLabel: '未返回',
  aiUsageInputLabel: '输入',
  aiUsageOutputLabel: '输出',
  aiUsageTotalLabel: '总计',
  aiUsageThinkingLabel: '思考',
  aiUsageCachedLabel: '缓存',
  aiUsageExtraLabel: '其他',
  aiUsageUnknown: '未知',
  aiUsagePartialUnknownNote: (unknownCount) => `另有 ${unknownCount} 次未返回`,
  aiUsageCostNotice: '仅显示接口返回的原始 Token 数，与账单计费无关；未返回项记为「未知」。',
  aiUsageBreakdownTitle: '请求明细',
  aiUsageFilterSession: '本次会话',
  aiUsageFilterHistory: '全部历史',
  aiUsageNoRecords: '还没有接口调用记录。',
  aiUsageStatusOk: '成功',
  aiUsageStatusError: '失败',
  aiUsagePurposeChat: '对话',
  aiUsagePurposeFollowUp: '接话',
  aiUsagePurposeAutoChat: '自由互动',
  aiUsagePurposeContinue: '续聊',
  aiUsagePurposeRegenerate: '重新生成',
  aiUsagePurposeTimeAnalysis: '时间推算',
  aiUsagePurposeTest: '测试连接',
  errorDetailsBtn: '查看详情',
  errorModalTitle: '报错诊断面板',
  errorScreenshotHint:
    '排查遇到问题时，可截取本页发给开发者（API Key 和令牌已自动脱敏）。',
  errorSummaryHeading: '原因分析',
  errorWhatHappenedHeading: '发生过程',
  errorContextHeading: '请求参数与应用快照',
  errorRecentActionsHeading: '近期操作时间线',
  errorSuggestionsHeading: '排查步骤',
  errorTechnicalHeading: '原始报错与响应头/体',
  errorDeviceHeading: '设备、视口、网络与本地存储',
  errorCopyReportBtn: '复制诊断文本',
  errorCopiedReportToast: '已复制报错诊断信息',
  errorCodeLabel: '错误码',
  errorTimeLabel: '发生时间',
  errorCategoryLabel: '类型',
  errorCharNameRequired: '角色名称不能为空',
  stagePageBtn: 'Nightcord 主题展示页',
  stageGuideTitle: '主题展示页操作说明',
  stageGuideStep1Title: '切换配色样式（点击大图标）',
  stageGuideStep1Desc:
    '点击左侧上方的深紫 Nightcord 大图标，可在 colors（奏 & 真冬）与 colorslist2（绘名 & 瑞希）两套还原配色之间切换。',
  stageGuideStep2Title: '回到主界面（点击顶部 NIGHTCORD 标志）',
  stageGuideStep2Desc:
    '点击顶部黑色横条左上角发亮的紫色「NIGHTCORD」标志，即可返回主聊天界面。',
  stageGuideDismissBtn: '知道了',
  stageLogoBackAria: 'NIGHTCORD（返回主界面）',
  stageToggleThemeAria: '切换 Nightcord 主题配色',
  stageMenuAria: '侧边菜单栏（仅交互演示）',
  stageSearchAria: '搜索栏（可选中）',
  charApplyGlobalLabel: '同步加减/修改到全部会话',
  toastCharSavedGlobal: (name) => `已将角色「${name}」同步到全部会话`,
  removeCharGlobalBtn: '从全部会话中删除',
  toastCharRemovedGlobal: (name, count) => `已从 ${count} 个会话移除角色「${name}」`,
  aiScopedConvHint: (title) => `当前会话：「${title}」`,
  aiGlobalCopyAllBtn: '应用到全局',
  toastAiGlobalCopiedAll: (count) => `已将当前设置应用到全部 ${count} 个 AI 会话`,
  editCharMenuBtn: '编辑成员资料',
  addMemberSidebarBtn: '添加成员',
  charEditorCreateTitle: '添加成员',
  charEditorEditTitle: '编辑成员',
  charEditorScopedHint: (title) => `默认仅作用于「${title}」，勾选下方可同步到全部会话`,
  downloadsPageBtn: '下载软件',
  downloadsPageTitle: 'Nightcord 客户端下载中心',
  downloadsPageSubtitle: '主线路从 download.esahhk.xyz 下载已同步客户端安装包，支持随时切换 GitHub Releases 备用源。',
  downloadsDetectedDevice: (platformLabel) => `当前识别平台：${platformLabel}`,
  downloadsDetectedBadge: '当前设备适配',
  downloadsApkPriorityNote: '按 Android APK 优先排列，其后依次为 Windows、macOS、Linux、iOS。',
  downloadsLatestLabel: '最新',
  downloadsMinVersionLabel: (ver) => `最低支持 v${ver}`,
  downloadsSyncedAtLabel: '同步时间',
  downloadsPublishedAtLabel: '发布时间',
  downloadsVersionSelectLabel: '选择版本',
  downloadsChangelogTitle: '更新说明',
  downloadsChangelogEmpty: '该版本暂无额外更新说明。',
  downloadsBtnLabel: '直接下载',
  downloadsSha256Label: 'SHA-256',
  downloadsCopySha256Btn: '复制校验码',
  downloadsCopiedSha256Toast: '已复制 SHA-256 校验码',
  downloadsNoAssetForPlatform: (platformLabel) => `当前所选版本暂未提供 ${platformLabel} 安装包。`,
  downloadsManifestLinkLabel: '查看 /app/version.json',
  downloadsLoadingLabel: '正在读取已同步的版本清单...',
  downloadsLoadErrorTitle: '下载列表加载失败',
  downloadsRetryBtn: '重新加载',
  downloadsPlatformAndroid: 'Android (APK)',
  downloadsPlatformWindows: 'Windows',
  downloadsPlatformMacos: 'macOS',
  downloadsPlatformLinux: 'Linux',
  downloadsPlatformIos: 'iOS',
  downloadsPlatformUnknown: '未识别设备',
  downloadsSourceLabel: '下载线路',
  downloadsSourcePrimaryBtn: '主线路 (download.esahhk.xyz)',
  downloadsSourceGithubBtn: '备用 (GitHub Releases)',
  downloadsSwitchToGithubBtn: '主下载失败？切换到 GitHub Releases 备用',
  downloadsSwitchToPrimaryBtn: '切回主线路 (download.esahhk.xyz)',
  downloadsBackupLinkLabel: 'GitHub 备用',
  downloadsPrimaryLinkLabel: '主线路',
  privacyLinkLabel: '隐私协议',
  privacyGuideHint: '查看隐私协议',
  privacyModalTitle: '隐私协议',
  privacyModalSubtitle: '按现在代码里的真实实现，直接把哪些数据留本地、哪些会联网说清楚。',
  privacySections: [
    {
      title: '不获取任何用户个人信息',
      dotColor: '#45DDFD',
      body: '这里没有账号体系，不用注册或登录，也不会采集你的姓名、手机号、邮箱、设备信息，没有广告 SDK，也没有用于跟踪用户的 Cookie。',
    },
    {
      title: '所有内容和媒体都保存在本地',
      dotColor: '#FFDD57',
      body: '你的对话、消息、角色设定、状态时间线、界面语言，以及 AI 模式下的 API Key、接口地址和用量统计，都只保存在当前浏览器的 localStorage / sessionStorage 里；图片、视频、音频、录音和自定义头像只保存在浏览器的 IndexedDB（nightcord_local_media_v1）里。站方服务器不存这些内容，你可以随时点「导出」备份，或点「一键清空本地缓存」全部删掉。',
    },
    {
      title: '只保留每次访问数据',
      dotColor: '#FE55A8',
      body: '在线打开主页面时（后台页和离线打包客户端除外），页面只会给 /api/hit 发一次轻量请求，让数据库里的总访问数加 1（为了统计来访数量嘛！这样很好玩儿）。除了这个累计数字外，不建用户档案，也不知道具体是谁在访问。',
    },
    {
      title: 'AI 对话模式的接口直连',
      dotColor: '#45DDFD',
      body: '平时只用普通编辑、沉浸或自动播放模式时，不会向任何 AI 接口发请求。只有你自己切到「AI 对话模式」并填写了 API Key，聊天内容或可选的生图 / 生曲 / 视频 / 文本文件生成提示词才会从你的浏览器直接发给你选的服务商；如果开启「允许联网搜索」，搜索也由你选的模型服务商执行。本站后端不中转、不读取也不保存你的 Key 和内容。',
    },
    {
      title: '软件下载、报错面板与外部链接',
      dotColor: '#9A96E4',
      body: '「下载软件」仅读取静态版本清单，并直接从 download.esahhk.xyz 或 GitHub Releases 获取安装包。报错诊断面板展示信息前会自动给 API Key 和令牌打码，且不会自动上传任何日志，只有你自己复制或截图发邮件反馈时才会发出去。页面上的 B站、YouTube、GitHub、个人主页与在线字体按各自服务规则处理。',
    },
  ],
  copyMessageBtn: '复制',
  toastMessageCopied: '已复制消息内容',
  aiUsagePurposeMediaGen: '生图/生曲/视频',
  aiUsagePurposeTextFile: 'TXT 文件生成',
  aiFileFreqLabel: 'AI 主动发文件频率',
  aiFileFreqHint: '调节成员在对话中主动附带音频小样、草图、视频片段或歌词文本的几率。',
  aiFileFreqOff: '关闭',
  aiFileFreqLow: '偏低',
  aiFileFreqNormal: '适中',
  aiFileFreqHigh: '偏高',
  aiFileFreqFrequent: '高频',
  aiReplyLengthCadenceHint: '无论是简短还是详细模式，连聊几句后都会自然穿插一两条长句或短回应，避免说话太机械。',
  aiGlobalTabMedia: '媒体与文件',
  aiMediaIntro: '按需开启图片、音乐或视频生成接口后，成员发送对应文件时会自动调接口生成真实文件并存在本地；仅允许安全协议地址，拦截危险脚本内容。',
  aiMediaEnableToggle: '启用该接口',
  aiMediaReuseChatToggle: '未单独填写时，尝试复用聊天 API 的地址与 Key',
  aiMediaPresetLabel: '接口预设',
  aiMediaModelPlaceholder: '输入模型名称',
  aiMediaVoiceLabel: '音色 (Voice)',
  aiMediaImageSectionTitle: '生图 API 接口',
  aiMediaImageSectionDesc: '成员发 .png / .jpg 时调用生图接口并在聊天里展示真实图片。',
  aiMediaMusicSectionTitle: '生成音乐 / 音频 API 接口',
  aiMediaMusicSectionDesc: '成员发 .mp3 / .wav 等音频时调用生曲或语音接口，点卡片即可试听。',
  aiMediaVideoSectionTitle: '生成视频 API 接口',
  aiMediaVideoSectionDesc: '成员发 .mp4 等视频时调用视频接口，点卡片即可播放与下载。',
  aiTextFileSectionTitle: '文本文件 (.txt / .md) 生成选项',
  aiTextFileSectionDesc: '成员发送歌词草稿、备忘等纯文本文件时，决定由哪个接口写出具体正文。',
  aiTextFileModeChatApi: '直接调用聊天 API',
  aiTextFileModeChatApiSub: '跟随当前成员或全局聊天 API 自动写出文件正文',
  aiTextFileModeCustom: '单独设置文本生成 API',
  aiTextFileModeCustomSub: '为 .txt / .md 指定独立协议、地址、模型与 Key',
  aiMediaTestBtn: '测试接口',
  aiMediaTestingBtn: '测试中...',
  aiMediaTestOk: (latencyMs, detail) => `接口可用（${latencyMs}ms · ${detail}）`,
  aiMediaTestFail: (detail) => `测试失败：${detail}`,
  aiTextFileEnableToggle: '启用文本生成',
  aiImageDisplayModeLabel: '显示方式',
  aiImageDisplayModeImage: '显示图片',
  aiImageDisplayModeCard: '仅显示文件名卡片',
  aiShellFileStatusNotGenerated: '未生成实际文件',
  aiShellFilePromptLabel: '生成提示词',
  aiShellFileNoDataHint: '这条消息目前只有文件占位卡片，没有实际文件数据。前往「设置 → 媒体与文件」开启对应的生成接口（或检查 API 连接）后，下次发送即可生成可打开的真实文件。',
  aiShellFileActionHint: '你可以复制上面的提示词手动使用。',
  aiAudioPlayLabel: '播放',
  aiAudioPauseLabel: '暂停',
  playbackExportVideoBtn: '导出视频',
  videoExportTitle: '导出成果视频',
  videoExportSubtitle: '直接渲染真实的 Nightcord 界面组件与自动播放时间线，无需手动录屏。',
  videoExportLayoutLabel: '画面样式',
  videoExportDesktopLabel: '电脑样式 (16:9)',
  videoExportDesktopSub: '完整保留侧边栏、顶栏、聊天区、成员与输入区',
  videoExportMobileLabel: '手机样式 (9:16)',
  videoExportMobileSub: '完整还原手机端竖屏导航、布局与间距',
  videoExportResolutionLabel: '分辨率',
  videoExportFpsLabel: '帧率',
  videoExportFormatLabel: '视频格式 / 编码',
  videoExportAudioLabel: '保留音频',
  videoExportAudioSub: '将本地语音与音频附件按时间线同步混入视频',
  videoExportInheritedTitle: '沿用的自动播放设置',
  videoExportInheritedSummary: (steps, durationText, pacingText) =>
    `${pacingText} · 共 ${steps} 步 · 预计片长约 ${durationText}`,
  videoExportStartBtn: '开始导出',
  videoExportCancelBtn: '取消导出',
  videoExportDownloadBtn: '保存视频文件',
  videoExportRetryBtn: '重新导出',
  videoExportCloseBtn: '关闭',
  videoExportPreparingLabel: '正在准备独立渲染环境与本地素材...',
  videoExportProgressLabel: (percent) => `正在导出 ${percent}%`,
  videoExportEtaLabel: (eta) => `预计剩余 ${eta}`,
  videoExportDoneLabel: (filename, sizeText) => `导出完成：${filename}（${sizeText}）`,
  videoExportCancelledLabel: '已取消导出',
  videoExportUnsupportedHint: '当前浏览器环境缺少视频编码能力（MediaRecorder / captureStream）或没有可用的视频编码器。',
  videoExportCompatibilityNote: '仅列出当前浏览器真实支持的封装格式与编码器，不会通过改后缀伪装格式。',
  videoExportNoFormatsError: '未检测到当前浏览器支持的视频编码格式。',
  videoExportFailedPrefix: '导出失败',
  videoExportNoContentError: '当前没有可导出的消息或状态事件。',
  videoExportPacingTimelineExact: '完全实时间流速',
  videoExportPacingTimelineScale: (scale) => `等比例流速 (${scale}×)`,
  videoExportPacingEven: (sec) => `固定间隔 (${sec}s)`,
  videoExportAudioCountNote: (count) => `将同步合成 ${count} 条本地音频`,
  videoExportAudioNoneNote: '当前对话暂无可合成的本地音频',
  videoExportRealDurationNote: '实际导出耗时取决于视频片长、分辨率与设备编码性能。',
};

const EN_TEXT: UiText = {
  guideTitle: 'nightcord Guide',
  stepBadges: ['Step 1 / 6', 'Step 2 / 6', 'Step 3 / 6', 'Step 4 / 6', 'Step 5 / 6', 'Step 6 / 6'],
  step1Title: 'Choose Guide & UI Language',
  step1Desc: 'Pick the language for this guide and editing controls.',
  step1Note:
    'Starts in Edit Mode by default. Character names and the Immersive chat screen stay in authentic Japanese.',
  step2Title: 'Chats, AI Mode & UI Template',
  step2Desc:
    'Open "25時、ナイトコードで。▾" (top-left) to switch/create chats, enter AI Chat Mode, view the open-source UI Template, export/import local JSON backups (including media & AI data), clear cache, or reopen this guide.',
  step3Title: 'Edit Mode (Default · Cyan Dot)',
  step3Desc:
    'Use the Studio bar below to switch/add roles, attach images (card or raw), MP4, MP3 & files, toggle Aa bold, and set custom timestamps. Use ··· on any message to edit/delete, or ··· on sidebar members to set status & timed switches.',
  step3Label: 'Edit Mode · Compose & Edit',
  step4Title: 'Immersive Mode (Yellow Button / Dot)',
  step4Desc:
    'Click the bright yellow "Immersive Mode" button on the right (or the 2nd yellow dot) to hide all authoring controls for a clean read-only view.',
  step4Label: 'Immersive · Clean View',
  step5Title: 'Auto-Playback Mode (Red Dot)',
  step5Desc:
    'Click the 3rd red dot (top-right) to replay messages and scheduled sidebar status changes step by step using Timestamp Flow (Real-Time / Proportional) or Fixed Interval (0.5s – 60s), Today Anchor or dynamic midnight rollover, and any start message.',
  step5Label: 'Auto-Playback Mode',
  step6Title: 'AI Chat Mode',
  step6Desc:
    'Enter "AI Chat Mode" from the top-left menu to chat directly in the clean Nightcord screen—complete with Web Search, Deep Thinking, presence sync, 5-tier AI timing, reply language switch, API usage monitor, yellow-dot group chat, and copy-to-main.',
  step6Label: 'AI Chat Mode',
  skip: 'Skip',
  back: 'Back',
  next: 'Next',
  start: 'Get Started',
  convListTitle: 'Conversations',
  templateBadge: 'Template',
  createConvTitle: 'New Chat',
  createConvPlaceholder: 'Chat name (e.g. Casual)',
  copyTemplateLabel: 'Copy template messages',
  createConvBtn: '+ Add Conversation',
  langLabel: 'UI Language',
  editChar: 'Edit',
  addChar: '+ Add Role',
  sendImage: 'Image',
  recordVoice: 'Voice',
  audioFile: 'Audio',
  recording: 'Recording',
  send: 'Send',
  stopCancel: 'Cancel',
  charNamePlaceholder: 'Character name',
  chooseImage: 'Choose Image',
  cancel: 'Cancel',
  save: 'Save',
  add: 'Add',
  imageModalTitle: 'Image Send Options',
  imageModeLabel: 'Display Style',
  imageModeCard: 'File Card Only',
  imageModeCardSub: 'Matches Nightcord card style with editable filename',
  imageModeFull: 'Send Raw Image',
  imageModeFullSub: 'Shows image preview directly in chat (tap to zoom)',
  imageFilenameLabel: 'Filename (Editable)',
  imageFilenamePlaceholder: 'e.g. rough_01.jpg',
  emptyConvTitle: (title) => `Start chatting in "${title}"`,
  emptyConvSub: 'Click the top-right cyan dot to switch to Role-Switch Mode.',
  emptyConvSubStudio: 'Pick a speaker below to compose messages or media, or click "Immersive Mode" on the right to preview.',
  switchImmersiveBtn: 'Immersive Mode',
  studioSpeakerLabel: 'Speaker',
  studioGestureHint: 'Message ··· to edit/delete · Member ··· for status',
  studioInputPlaceholder: (name) => `Message as ${name}`,
  toastStudioMode: 'Switched to Role-Switch Mode',
  toastConvCreated: (title) => `Created conversation "${title}"`,
  toastConvDeleted: 'Conversation deleted',
  toastCharSaved: (name) => `Saved character "${name}"`,
  toastImageSaved: 'Image saved locally and sent',
  toastAudioSaved: 'Audio saved locally and sent',
  toastVoiceSaved: 'Voice saved locally and sent',
  toastMicUnsupported: 'Microphone unavailable; pick a local audio file instead',
  toastMicDenied: 'Microphone permission denied; pick a local audio file instead',
  toastBoldOn: 'Bold text enabled',
  toastBoldOff: 'Bold text disabled',
  toastMuted: (name) => `Muted ${name}`,
  toastUnmuted: (name) => `Unmuted ${name}`,
  toastProfile: (name) => `${name}'s profile`,
  toastDownloading: (filename, sizeLabel) => `Downloading ${filename} (${sizeLabel})...`,
  dataSectionTitle: 'Local Data',
  exportDataBtn: 'Export',
  importDataBtn: 'Import',
  clearCacheBtn: 'Clear Local Cache',
  clearModalTitle: 'Clear Local Cache',
  clearStep1Badge: 'Confirm 1 / 2',
  clearStep2Badge: 'Confirm 2 / 2',
  clearStep1Heading: 'Clear all local cache data?',
  clearStep1Desc:
    'All created conversations, messages, custom characters, and saved media will be removed and reset to default.',
  clearStep1Next: 'Continue',
  clearStep2Heading: 'Are you sure you want to delete everything?',
  clearStep2Desc: 'This cannot be undone.',
  clearStep2Confirm: 'Confirm & Clear',
  toastExportSuccess: 'Exported chats, settings & all files as ZIP',
  toastImportSuccess: (count, aiCount = 0) =>
    aiCount > 0
      ? `Imported backup (${count} chats, ${aiCount} AI chats)`
      : `Imported local backup (${count} conversations)`,
  toastImportInvalid: 'Import failed: invalid backup file',
  toastCacheCleared: 'Local cache cleared and template restored',
  timeBtnLabel: 'Time',
  timeCustomToggle: 'Custom Send Time',
  timeMinHint: (minTs) => `Cannot be earlier than previous (${minTs})`,
  timeAnyHint: 'Set any date & time freely',
  timeEarlierError: (minTs) => `Time cannot be earlier than previous message (${minTs})`,
  timeResetNow: 'Sync Now',
  playbackModalTitle: 'Auto-Playback Setup',
  playbackModalSub: '',
  playbackPacingLabel: 'Pacing Mode',
  playbackTimelineTitle: 'Follow Message Timestamps',
  playbackTimelineSub: 'Replay at exact real-time gaps or proportional speed',
  playbackEvenTitle: 'Fixed Time Interval',
  playbackEvenSub: 'Fixed interval per message (0.5s – 60s)',
  playbackIntervalLabel: (sec) => `Fixed interval: ${sec}s`,
  playbackStartLabel: 'Starting Position',
  playbackStartEmpty: 'Start from empty (replay all messages)',
  playbackStartFromMsg: (index, username, timestamp, preview) =>
    `Start from #${index} (${username} · ${timestamp}) ${preview}`,
  playbackNoMessages: 'No messages in this conversation. Add messages in Role-Switch Mode first.',
  playbackStartBtn: 'Start',
  playbackCapNote: 'Minimum interval 0.5s; click the red dot again while playing to adjust or stop.',
  toastPlaybackDone: 'Auto-playback finished',
  playbackAnchorLabel: 'Date Reference',
  playbackAnchorTodayTitle: 'Anchor to Today',
  playbackAnchorTodaySub: 'Same month shows "13日 23:13"; other month/year shows "2021年6月17日 15:30"',
  playbackAnchorFlowTitle: 'Dynamic (Follow Playback)',
  playbackAnchorFlowSub: 'Treats current playing message as "今日"; crossing midnight shifts older ones to "昨日"',
  linksSectionTitle: 'Links & Contact',
  reportIssueLabel: 'Report',
  setOfflineBtn: 'Set Offline',
  setOnlineBtn: 'Set Online',
  toastMemberOnline: (name) => `${name} is now Online`,
  toastMemberOffline: (name) => `${name} is now Offline`,
  mentionTargetBtn: (name) => `@${name}`,
  mentionPickerTitle: 'Mention a Character',
  deleteMessageBtn: 'Delete Message',
  toastMessageDeleted: 'Message deleted',
  sendMp4: 'MP4',
  sendMp3: 'MP3',
  sendFile: 'File',
  fileModalTitle: 'File Send Settings',
  toastFileSaved: 'File saved locally and sent',
  yearUnit: 'Y',
  monthUnit: 'M',
  dayUnit: 'D',
  statusOnlineBtn: 'Online',
  statusVoiceBtn: 'Voice Chat',
  statusOfflineBtn: 'Offline',
  toastMemberVoice: (name) => `${name} moved to Voice Chat`,
  removeCharBtn: 'Remove Character',
  toastCharRemoved: (name) => `Removed character "${name}"`,
  toastCannotRemoveLastChar: 'At least one character must remain',
  homepageLabel: 'Home',
  tutorialLabel: 'Guide',
  githubLabel: 'GitHub',
  bilibiliLabel: 'Bilibili',
  playbackTimelineModeLabel: 'Timeline Flow Mode',
  playbackTimelineExact: 'Exact Real-Time Flow',
  playbackTimelineExactSub: 'Wait the exact minute difference between messages (min 0.5s)',
  playbackTimelineProp: 'Proportional Speed',
  playbackTimelinePropSub: 'Scale message gaps proportionally (0.5s – 60s)',
  playbackSpeedLabel: (scale) => `Speed scale: ${scale}×`,
  videoTutorialSectionLabel: 'Video Tutorials',
  videoTutorialTitle: 'Bilibili',
  youtubeTutorialTitle: 'YouTube',
  videoTutorialBtn: 'Watch',
  templatePageBtn: 'UI Template',
  templatePageTitle: 'Nightcord Core UI Open-Source Template',
  templatePageSubtitle:
    'A clean, standalone UI template extracted from this Nightcord app (window chrome, sidebar member list, chat stream, file cards, and composer bar) ready for reuse in open-source projects.',
  templateBackBtn: 'Back to App',
  templatePreviewTitle: 'Live Core UI Preview',
  templatePreviewDesktop: 'Desktop',
  templatePreviewMobile: 'Mobile Width',
  templatePaletteTitle: 'Color Tokens (Click to Copy)',
  templateCodeTitle: 'Ready-to-Use Template Source',
  templateCopyCodeBtn: 'Copy Code',
  templateCopiedBtn: 'Copied',
  templateDownloadBtn: 'Download File',
  templateArchitectureTitle: 'Structure & Reuse Guide',
  templateArchitectureDesc:
    'The core UI consists of four clean layers: top 3-dot bar (#3E365B, divider #29203B), sidebar with channel & voice/offline lists (#3E365B / active #51476A), message stream with file cards (#51476A / card #6B6483), and bottom input bar (#3E365B). Grab either the React + Tailwind TSX component or the zero-dependency single-file HTML template below.',
  templateLicenseNote:
    'Original code & UI template licensed under CC BY-NC-SA 4.0; characters & Nightcord IP belong to SEGA.',
  templateCopiedColor: (hex) => `Copied color ${hex}`,
  templateSkillEntryTitle: 'Nightcord Style Skill (SKILL.md)',
  templateSkillEntryDesc:
    'Detailed Markdown spec covering palette tokens, proportions, SVG paths, component snippets, and anti-patterns for AI coding tools or manual reuse.',
  templateSkillJumpBtn: 'View / Copy SKILL.md',
  templateSkillDownloadBtn: 'Download SKILL.md',
  templateSkillTab: 'Style Skill (SKILL.md)',
  statusAddTimeToggle: 'Add time to status switch',
  statusAddTimeHint: 'Hidden from view; replays in sync with chat messages during auto-playback.',
  statusTimeInvalid: 'Enter a valid time (HH:MM)',
  statusTimeSyncBtn: 'Sync Time',
  statusScheduledListLabel: (count) => `Scheduled switches (${count})`,
  toastStatusEventAdded: (name, statusLabel, timeLabel) =>
    `Scheduled ${name} -> "${statusLabel}" at ${timeLabel} (plays during auto-playback)`,
  toastStatusEventRemoved: 'Removed scheduled status switch',
  toastStatusEventsCleared: 'Cleared all scheduled status switches for this chat',
  playbackStatusSyncLabel: 'Sidebar Member Status Sync',
  playbackStatusSyncOnTitle: 'Play Member Status Switches',
  playbackStatusSyncOnSub: (count) =>
    count > 0
      ? `Replay ${count} recorded sidebar switch(es) alongside chat messages`
      : 'Sync Online / Voice / Offline switches scheduled on sidebar members',
  playbackStatusSyncOffTitle: 'Messages Only',
  playbackStatusSyncOffSub: 'Keep sidebar member statuses fixed while replaying chat messages',
  playbackStatusEventsManage: (count) => `Manage scheduled switches (${count})`,
  playbackClearStatusEventsBtn: 'Clear All',
  aiModeBtn: 'AI Chat Mode',
  aiModeBackBtn: 'Back to Main Page',
  aiModeActiveBadge: 'Active',
  aiCharSettingsBtn: 'AI Settings',
  aiReadyBadge: 'Ready',
  aiUnconfiguredBadge: 'No Key',
  aiCharModalTitle: (name) => `${name} · Settings`,
  aiProviderPresetLabel: 'Official Provider Preset',
  aiProviderPresetCustom: 'Custom URL',
  aiProtocolLabel: 'Protocol',
  aiProtocolOpenai: 'OpenAI Compatible',
  aiProtocolDeepseek: 'DeepSeek Official (api.deepseek.com)',
  aiProtocolGemini: 'Google Gemini API',
  aiProtocolAnthropic: 'Anthropic Claude API',
  aiBaseUrlLabel: 'Base URL',
  aiBaseUrlHint: 'Called directly from the browser; use an official or CORS-enabled endpoint.',
  aiResetDefaultUrl: 'Default',
  aiApiKeyLabel: 'API Key',
  aiApiKeyPlaceholder: 'Paste your API Key',
  aiLocalOnlyNote: 'Saved in this browser only.',
  aiUsingGlobalKeyBadge: 'Using shared key',
  aiModelLabel: 'Model',
  aiFetchModelsBtn: 'Fetch List',
  aiFetchingModels: 'Loading...',
  aiFetchModelsOk: (count) => `Loaded ${count} models`,
  aiFetchModelsFail: 'Could not load list; pick a preset or enter a model ID',
  aiCustomModelPlaceholder: 'Model ID (e.g. deepseek-chat / gpt-4o-mini)',
  aiPromptLabel: 'Character Notes & Tone',
  aiPromptPlaceholder: 'Personality, quirks, tone, and how they talk with you...',
  toastAiCharSaved: (name) => `Saved settings for "${name}"`,
  aiGlobalModalTitle: 'Settings',
  aiGlobalModalSub: 'Applies to this chat by default; click Apply to All below to sync across all AI chats.',
  aiGlobalTabProfile: 'Profile & World',
  aiGlobalTabChat: 'Chat & Timing',
  aiGlobalTabApi: 'API & Members',
  aiGlobalApiToggle: 'Use a shared API Key',
  aiGlobalApiDesc: 'Used by members without their own key in this chat',
  aiFollowUpToggle: 'Let another member chime in occasionally',
  aiFollowUpDesc: 'Chance for another online member to add one reply',
  aiFollowUpProbLabel: (prob) => `Chime-in chance: ${prob}%`,
  aiUserIdentityTitle: 'Your Profile',
  aiUserNamePlaceholder: 'Display name (default: あなた)',
  aiUserAvatarLabel: 'Your Avatar',
  aiUploadAvatarBtn: 'Upload Avatar',
  aiResetAvatarBtn: 'Reset Default',
  aiUserPersonaLabel: 'About You',
  aiUserPersonaPlaceholder: 'Who you are in this group, how you write or work together...',
  aiWorldviewTitle: 'Shared Setting & Context',
  aiWorldviewPlaceholder: 'Shared background, late-night session context, or story notes...',
  aiTimeModeTitle: 'Message Timestamps',
  aiTimeModeRealtime: 'Device Clock',
  aiTimeModeRealtimeSub: 'Uses live local clock',
  aiTimeModeInferred: 'AI Picks Fitting Times',
  aiTimeModeInferredSub: 'Advances naturally with chat flow',
  aiCharPromptSectionTitle: 'Per-Member Setup',
  aiCharPromptSectionDesc: '',
  aiConfiguredCharsCount: (ready, total) => `${ready} / ${total} ready`,
  toastAiGlobalSaved: 'Saved settings for this chat',
  aiEmptyTitle: (title) => `${title}`,
  aiEmptySub: 'Type below to chat. Cyan dot opens Settings; yellow dot opens auto-chat; manage members in the sidebar.',
  aiEmptyReadySummary: (ready, total) => `Online & ready: ${ready} / ${total}`,
  aiOpenGlobalQuickBtn: 'Open Settings',
  aiOpenGuideBtn: 'Beginner Guide',
  aiHeaderGuideBtn: 'Guide',
  aiOwnKeyBadge: 'Own key',
  aiNoKeyStatusBadge: 'No key',
  aiOfflineStatusBadge: 'Offline',
  aiGeneratingStatus: (name) => `${name} is typing...`,
  aiToastBusy: 'Waiting for current reply',
  aiToastNoConfiguredChar: 'No online member has an API Key configured',
  aiToastAllOffline: 'All configured members are currently offline',
  aiToastCharOffline: (name) => `${name} is offline right now`,
  aiToastTargetMissingKey: (name) => `${name} needs an API Key first`,
  aiToastRequestFailed: (name, reason) => `${name} could not reply (${reason})`,
  aiGuideTitle: 'AI Beginner Guide',
  aiGuideBadges: ['1 / 5', '2 / 5', '3 / 5', '4 / 5', '5 / 5'],
  aiGuideStep1Title: 'Clean View & Left Menu',
  aiGuideStep1Desc:
    'The interface stays clean while letting you type right away (supports Aa bold & @mention). Click the cyan dot for Settings; open "25時、ナイトコードで。▾" for settings, usage monitor, copy-to-main, and this guide, and manage per-chat members in the left sidebar.',
  aiGuideStep1Note: '',
  aiGuideStep2Title: 'API Setup & Member Management',
  aiGuideStep2Desc:
    'Use "+ Add Member" or any member’s "···" menu (long-press / right-click) to add, edit, or remove members per chat, load Nightcord presets, or assign OpenAI-compatible, DeepSeek, Gemini, or Claude keys.',
  aiGuideStep3Title: 'Presence, Timing & Reply Controls',
  aiGuideStep3Desc:
    'Voice, online, muted, and offline states sync directly to the AI. With AI Timing + 5 frequency tiers, timestamps write directly to message metadata without cluttering chat text. Supports Web Search, Deep Thinking, reply length/char cap, and separate reply language.',
  aiGuideStep4Title: 'File Cards & Yellow-Dot Auto Chat',
  aiGuideStep4Desc:
    'Members naturally @mention others or share contextual file cards. Click the yellow dot to start Continuous Chat or Companion Mode (5s–30m random intervals, optional status changes), and click it again anytime to stop.',
  aiGuideStep5Title: 'Usage Monitor, Message Actions & Copy to Main',
  aiGuideStep5Desc:
    'Open "API Usage Monitor" in "25時▾" to track reported tokens. Long-press any message to edit, regenerate, or delete, export .txt logs, or copy the chat back to a new main conversation. Reopen this guide anytime from "25時、ナイトコードで。▾" → AI Guide.',
  aiGuideOpenConfigBtn: 'Open Settings',
  editMessageBtn: 'Edit',
  regenerateMessageBtn: 'Regenerate',
  saveEditBtn: 'Save',
  toastMessageUpdated: 'Message updated',
  aiHeaderContinueBtn: 'Continue',
  aiHeaderStopBtn: 'Stop',
  aiHeaderSettingsBtn: 'Settings',
  aiDropdownSettingsBtn: 'Settings',
  aiDropdownContinueBtn: 'Continue',
  aiDropdownAutoChatBtn: 'Auto Chat',
  aiUserAvatarPresetLabel: 'Quick Avatar',
  aiReplyLengthLabel: 'Reply Length',
  aiReplyLengthShort: 'Short',
  aiReplyLengthNormal: 'Normal',
  aiReplyLengthDetailed: 'Detailed',
  aiDetailedMaxCharsLabel: (max) => `Detailed max length: ${max} chars`,
  aiDetailedMaxCharsDesc: 'Favors longer expressive replies with occasional short lines, strictly capped at this limit.',
  aiTemperatureLabel: (temp) => `Temperature: ${temp.toFixed(2)}`,
  aiCharTempUseGlobalBtn: 'Use Chat Default',
  aiFillPresetBtn: 'Use Nightcord Preset',
  aiToastPresetFilled: (name) => `Loaded preset for ${name}`,
  aiTestConnBtn: 'Test Connection',
  aiTestingConnBtn: 'Testing...',
  aiTestConnOk: (latencyMs, model) => `Connected (${latencyMs}ms · ${model})`,
  aiTestConnFail: (detail) => `Failed: ${detail}`,
  aiExportTranscriptBtn: 'Export Chat (.txt)',
  aiToastTranscriptExported: 'Saved chat transcript',
  aiToastAborted: 'Stopped reply',
  aiToastPartialOffline: (names) => `Skipped offline: ${names}`,
  aiToastPartialMissingKey: (names) => `Skipped unconfigured: ${names}`,
  aiWebSearchToggle: 'Allow Web Search',
  aiWebSearchDesc: 'Enable web lookup for current events or references',
  aiThinkingToggle: 'Deep Thinking Mode (if supported)',
  aiThinkingDesc: 'Enables reasoning on compatible models without showing thought text',
  aiGuideMenuBtn: 'AI Guide',
  aiCopyToMainBtn: 'Copy Chat to Main',
  copyAiToMainModalTitle: 'Copy to Main Page',
  copyAiToMainModalSub: '',
  copyAiToMainLabel: 'Conversation Name',
  copyAiToMainPlaceholder: 'e.g. Late Night Session',
  copyAiToMainSummary: (count) => `${count} message(s) will be copied`,
  copyAiToMainConfirm: 'Create & Copy',
  toastCopiedAiToMain: (title) => `Saved copy to "${title}"`,
  aiAutoChatModalTitle: 'Group Auto-Chat',
  aiAutoChatModalSub: '',
  aiAutoChatModeLabel: 'Chat Pacing Mode',
  aiAutoChatModeStandard: 'Standard Continuous',
  aiAutoChatModeStandardSub: 'Steady replies every few seconds',
  aiAutoChatModeCompanion: 'Companion Mode',
  aiAutoChatModeCompanionSub: 'Random intervals from 5s to 30m',
  aiAutoChatRandomPresenceToggle: 'Vary online, voice & mute status',
  aiAutoChatRandomPresenceDesc: 'Switches member voice, online, mute, and offline states between turns',
  aiAutoChatIntervalLabel: (sec) => `Pace: ${sec}s`,
  aiAutoChatCompanionMinLabel: (sec) =>
    sec >= 60 ? `Min wait: ${Math.round(sec / 60)}m (${sec}s)` : `Min wait: ${sec}s`,
  aiAutoChatCompanionMaxLabel: (sec) =>
    sec >= 60 ? `Max wait: ${Math.round(sec / 60)}m (${sec}s)` : `Max wait: ${sec}s`,
  aiAutoChatCompanionTimeNote:
    'Under AI Timing, message timestamps advance by each waited delay',
  aiAutoChatStartBtn: 'Start',
  aiAutoChatToastStarted: 'Group auto-chat started (click yellow dot to stop)',
  aiAutoChatToastStopped: 'Stopped group auto-chat',
  aiAutoChatHeaderStopBtn: 'Stop Auto',
  aiTimeFrequencyLabel: 'Chat Frequency',
  aiTimeFreqHigh: 'High',
  aiTimeFreqHighDesc: 'Mostly quick replies within minutes',
  aiTimeFreqSomewhatHigh: 'Moderately High',
  aiTimeFreqSomewhatHighDesc: 'Mostly short gaps with occasional breaks',
  aiTimeFreqBalanced: 'Balanced',
  aiTimeFreqBalancedDesc: 'Natural mix of quick turns and longer pauses',
  aiTimeFreqSomewhatLow: 'Moderately Low',
  aiTimeFreqSomewhatLowDesc: 'Mostly longer pauses with brief exchanges',
  aiTimeFreqLow: 'Low',
  aiTimeFreqLowDesc: 'Sparse check-ins, often hours apart',
  aiOutputLanguageLabel: 'Reply Language',
  aiOutputLanguageHint: '',
  aiOutputLangAuto: 'Auto',
  aiOutputLangZhCn: '简体中文',
  aiOutputLangZhTw: '繁體中文',
  aiOutputLangEn: 'English',
  aiOutputLangJa: '日本語',
  aiUsageBtn: 'API Usage Monitor',
  aiUsageModalTitle: 'API Usage Monitor',
  aiUsageModalSub: 'Logs token counts returned by API responses.',
  aiUsageSessionTitle: 'This Session',
  aiUsageHistoryTitle: 'All-Time Saved',
  aiUsageResetSessionBtn: 'Reset Session',
  closeModal: 'Close',
  aiUsageToastSessionReset: 'Cleared session counts (saved history kept)',
  aiUsageRequestsLabel: 'Requests',
  aiUsageKnownRequestsLabel: 'Reported',
  aiUsageUnknownRequestsLabel: 'No data',
  aiUsageInputLabel: 'Input',
  aiUsageOutputLabel: 'Output',
  aiUsageTotalLabel: 'Total',
  aiUsageThinkingLabel: 'Thinking',
  aiUsageCachedLabel: 'Cached',
  aiUsageExtraLabel: 'Other',
  aiUsageUnknown: 'Unknown',
  aiUsagePartialUnknownNote: (unknownCount) => `+${unknownCount} without data`,
  aiUsageCostNotice: 'Raw API token counts only (separate from billing); omitted fields show "Unknown".',
  aiUsageBreakdownTitle: 'Request Log',
  aiUsageFilterSession: 'Session',
  aiUsageFilterHistory: 'All History',
  aiUsageNoRecords: 'No API requests recorded yet.',
  aiUsageStatusOk: 'OK',
  aiUsageStatusError: 'Error',
  aiUsagePurposeChat: 'Reply',
  aiUsagePurposeFollowUp: 'Follow-up',
  aiUsagePurposeAutoChat: 'Auto Chat',
  aiUsagePurposeContinue: 'Continue',
  aiUsagePurposeRegenerate: 'Regenerate',
  aiUsagePurposeTimeAnalysis: 'Time Check',
  aiUsagePurposeTest: 'Test',
  errorDetailsBtn: 'Details',
  errorModalTitle: 'Error Diagnostics',
  errorScreenshotHint:
    'Screenshot this view when sharing an issue with the developer (API keys and tokens are masked).',
  errorSummaryHeading: 'Cause & Analysis',
  errorWhatHappenedHeading: 'Incident',
  errorContextHeading: 'Request & App Snapshot',
  errorRecentActionsHeading: 'Action Timeline',
  errorSuggestionsHeading: 'Checks & Fixes',
  errorTechnicalHeading: 'Raw Payload, Headers & Stack',
  errorDeviceHeading: 'Device, Viewport, Network & Storage',
  errorCopyReportBtn: 'Copy Diagnostics',
  errorCopiedReportToast: 'Copied diagnostic report',
  errorCodeLabel: 'Code',
  errorTimeLabel: 'Occurred At',
  errorCategoryLabel: 'Category',
  errorCharNameRequired: 'Character name cannot be empty',
  stagePageBtn: 'Nightcord Stage View',
  stageGuideTitle: 'Stage Navigation',
  stageGuideStep1Title: 'Switch Color Theme (Large Icon)',
  stageGuideStep1Desc:
    'Click the large indigo Nightcord emblem on the top-left to switch between colors (Kanade & Mafuyu) and colorslist2 (Ena & Mizuki).',
  stageGuideStep2Title: 'Return to Workspace (Top NIGHTCORD Logo)',
  stageGuideStep2Desc:
    'Click the glowing violet "NIGHTCORD" logo in the top-left corner of the dark header bar to go back to the main workspace.',
  stageGuideDismissBtn: 'Got It',
  stageLogoBackAria: 'NIGHTCORD (Return to main workspace)',
  stageToggleThemeAria: 'Toggle Nightcord theme',
  stageMenuAria: 'Menu toggle (UI preview)',
  stageSearchAria: 'Search input (selectable)',
  charApplyGlobalLabel: 'Apply across all conversations',
  toastCharSavedGlobal: (name) => `Saved role "${name}" across all conversations`,
  removeCharGlobalBtn: 'Remove from all conversations',
  toastCharRemovedGlobal: (name, count) => `Removed "${name}" from ${count} conversations`,
  aiScopedConvHint: (title) => `Chat: "${title}"`,
  aiGlobalCopyAllBtn: 'Apply to All AI Chats',
  toastAiGlobalCopiedAll: (count) => `Applied settings to all ${count} AI chats`,
  editCharMenuBtn: 'Edit Member',
  addMemberSidebarBtn: 'Add Member',
  charEditorCreateTitle: 'Add Member',
  charEditorEditTitle: 'Edit Member',
  charEditorScopedHint: (title) => `Applies to "${title}" by default; check below to sync all chats`,
  downloadsPageBtn: 'Download App',
  downloadsPageTitle: 'Nightcord Software Downloads',
  downloadsPageSubtitle: 'Served via download.esahhk.xyz with GitHub Releases available as a one-click backup mirror.',
  downloadsDetectedDevice: (platformLabel) => `Detected platform: ${platformLabel}`,
  downloadsDetectedBadge: 'Matches your device',
  downloadsApkPriorityNote: 'Listed with Android APK first, followed by Windows, macOS, Linux, and iOS.',
  downloadsLatestLabel: 'Latest',
  downloadsMinVersionLabel: (ver) => `Min v${ver}`,
  downloadsSyncedAtLabel: 'Last synced',
  downloadsPublishedAtLabel: 'Published',
  downloadsVersionSelectLabel: 'Release Version',
  downloadsChangelogTitle: 'Release Notes',
  downloadsChangelogEmpty: 'No release notes provided for this build.',
  downloadsBtnLabel: 'Download',
  downloadsSha256Label: 'SHA-256',
  downloadsCopySha256Btn: 'Copy SHA-256',
  downloadsCopiedSha256Toast: 'Copied SHA-256 checksum',
  downloadsNoAssetForPlatform: (platformLabel) => `No ${platformLabel} installer was published in this release.`,
  downloadsManifestLinkLabel: 'Inspect /app/version.json',
  downloadsLoadingLabel: 'Loading synced release catalog...',
  downloadsLoadErrorTitle: 'Could not load release catalog',
  downloadsRetryBtn: 'Retry',
  downloadsPlatformAndroid: 'Android (APK)',
  downloadsPlatformWindows: 'Windows',
  downloadsPlatformMacos: 'macOS',
  downloadsPlatformLinux: 'Linux',
  downloadsPlatformIos: 'iOS',
  downloadsPlatformUnknown: 'Unknown device',
  downloadsSourceLabel: 'Download Source',
  downloadsSourcePrimaryBtn: 'Primary (download.esahhk.xyz)',
  downloadsSourceGithubBtn: 'Backup (GitHub Releases)',
  downloadsSwitchToGithubBtn: 'Primary failing? Switch to GitHub backup',
  downloadsSwitchToPrimaryBtn: 'Switch back to download.esahhk.xyz',
  downloadsBackupLinkLabel: 'GitHub Backup',
  downloadsPrimaryLinkLabel: 'Primary Mirror',
  privacyLinkLabel: 'Privacy Policy',
  privacyGuideHint: 'Privacy Policy',
  privacyModalTitle: 'Privacy Policy',
  privacyModalSubtitle: 'A plain-spoken rundown of what stays on your device and what tiny requests are actually sent.',
  privacySections: [
    {
      title: 'No Personal Information Collected',
      dotColor: '#45DDFD',
      body: 'There are no user accounts, logins, emails, phone numbers, or device fingerprinting here, and no ad SDKs or cross-site tracking cookies.',
    },
    {
      title: 'Everything User-Created Stays Local',
      dotColor: '#FFDD57',
      body: 'Conversations, messages, characters, scheduled statuses, UI language, and any AI API keys, endpoints, or token logs live strictly in your browser localStorage / sessionStorage. Uploaded images, videos, audio, voice recordings, and custom avatars live in browser IndexedDB (nightcord_local_media_v1). Nothing is synced to our servers—you can export a JSON backup or wipe everything anytime via Clear Local Cache.',
    },
    {
      title: 'Total Visit Counter Only',
      dotColor: '#FE55A8',
      body: 'When opening the main page online (excluding /admin and offline app protocols), the site sends a tiny ping to /api/hit that simply increments a single aggregate counter in D1 (because counting total visits is fun!). No user profiles, cookies, or personal identifiers are stored.',
    },
    {
      title: 'Direct Browser Calls in AI Chat Mode',
      dotColor: '#45DDFD',
      body: 'Normal Edit, Immersive, and Playback modes send zero AI requests. Only when you enable AI Chat Mode with your own API key does your browser talk straight to the providers you configured (chat, optional image/music/video generation, or text-file generation). Optional Web Search also runs through that provider. This site never proxies, inspects, or stores your keys or chats.',
    },
    {
      title: 'App Downloads, Diagnostics & External Links',
      dotColor: '#9A96E4',
      body: 'The Download App page reads static release manifests and fetches installers from download.esahhk.xyz or GitHub Releases. Error Diagnostics automatically masks API keys locally and never uploads reports—info is shared only if you manually copy or screenshot it. External links (GitHub, Bilibili, YouTube, homepage) and web fonts follow their own services.',
    },
  ],
  copyMessageBtn: 'Copy',
  toastMessageCopied: 'Message copied',
  aiUsagePurposeMediaGen: 'Media Gen',
  aiUsagePurposeTextFile: 'Text File',
  aiFileFreqLabel: 'AI File Attachment Frequency',
  aiFileFreqHint: 'Controls how often AI members proactively attach demos, rough sketches, clips, or lyric notes.',
  aiFileFreqOff: 'Off',
  aiFileFreqLow: 'Low',
  aiFileFreqNormal: 'Normal',
  aiFileFreqHigh: 'High',
  aiFileFreqFrequent: 'Frequent',
  aiReplyLengthCadenceHint: 'Even in Short or Detailed mode, multi-turn chats naturally weave in an occasional longer or punchier reply.',
  aiGlobalTabMedia: 'Media & Files',
  aiMediaIntro: 'Enable Image, Music, or Video APIs here so when an AI member attaches media, real assets are generated and cached locally. Only safe HTTP(S) endpoints and safe media types are permitted.',
  aiMediaEnableToggle: 'Enable this API',
  aiMediaReuseChatToggle: 'Reuse chat API endpoint & key when blank',
  aiMediaPresetLabel: 'Provider Preset',
  aiMediaModelPlaceholder: 'Enter model ID',
  aiMediaVoiceLabel: 'Voice',
  aiMediaImageSectionTitle: 'Image Generation API',
  aiMediaImageSectionDesc: 'Generates real PNG/JPG previews when members share .png or .jpg sketches.',
  aiMediaMusicSectionTitle: 'Music & Audio Generation API',
  aiMediaMusicSectionDesc: 'Generates real playable audio when members share .mp3 or .wav demos.',
  aiMediaVideoSectionTitle: 'Video Generation API',
  aiMediaVideoSectionDesc: 'Generates playable clips when members share .mp4 previews.',
  aiTextFileSectionTitle: 'Text File (.txt / .md) Generation',
  aiTextFileSectionDesc: 'Choose which API writes the actual text content when members attach .txt or .md notes.',
  aiTextFileModeChatApi: 'Use Chat API Directly',
  aiTextFileModeChatApiSub: 'Uses the active member or shared chat API to write file content',
  aiTextFileModeCustom: 'Use Dedicated Text File API',
  aiTextFileModeCustomSub: 'Configure a separate protocol, endpoint, model, and key for .txt files',
  aiMediaTestBtn: 'Test Endpoint',
  aiMediaTestingBtn: 'Testing...',
  aiMediaTestOk: (latencyMs, detail) => `Reachable (${latencyMs}ms · ${detail})`,
  aiMediaTestFail: (detail) => `Test failed: ${detail}`,
  aiTextFileEnableToggle: 'Enable text files',
  aiImageDisplayModeLabel: 'Display mode',
  aiImageDisplayModeImage: 'Show image',
  aiImageDisplayModeCard: 'Filename card only',
  aiShellFileStatusNotGenerated: 'File not generated yet',
  aiShellFilePromptLabel: 'Generation prompt',
  aiShellFileNoDataHint: 'This attachment is currently a placeholder card with no local file data. Enable the matching generator API under Settings → Media & Files to generate real openable files.',
  aiShellFileActionHint: 'You can copy the prompt above to reuse it.',
  aiAudioPlayLabel: 'Play',
  aiAudioPauseLabel: 'Pause',
  playbackExportVideoBtn: 'Export Video',
  videoExportTitle: 'Export Playback Video',
  videoExportSubtitle: 'Renders the real Nightcord UI components and auto-playback timeline without screen recording.',
  videoExportLayoutLabel: 'Layout Style',
  videoExportDesktopLabel: 'Desktop (16:9)',
  videoExportDesktopSub: 'Full sidebar, header, chat stream, members, and composer',
  videoExportMobileLabel: 'Mobile (9:16)',
  videoExportMobileSub: 'Real portrait mobile header, spacing, and chat layout',
  videoExportResolutionLabel: 'Resolution',
  videoExportFpsLabel: 'Frame Rate',
  videoExportFormatLabel: 'Format / Codec',
  videoExportAudioLabel: 'Include Audio',
  videoExportAudioSub: 'Mixes local voice notes and audio attachments synced to timeline',
  videoExportInheritedTitle: 'Inherited Playback Settings',
  videoExportInheritedSummary: (steps, durationText, pacingText) =>
    `${pacingText} · ${steps} steps · est. length ${durationText}`,
  videoExportStartBtn: 'Start Export',
  videoExportCancelBtn: 'Cancel Export',
  videoExportDownloadBtn: 'Save Video File',
  videoExportRetryBtn: 'Export Again',
  videoExportCloseBtn: 'Close',
  videoExportPreparingLabel: 'Preparing isolated renderer and local assets...',
  videoExportProgressLabel: (percent) => `Exporting ${percent}%`,
  videoExportEtaLabel: (eta) => `ETA ${eta}`,
  videoExportDoneLabel: (filename, sizeText) => `Done: ${filename} (${sizeText})`,
  videoExportCancelledLabel: 'Export cancelled',
  videoExportUnsupportedHint: 'This browser lacks required encoding APIs (MediaRecorder / captureStream) or supported video codecs.',
  videoExportCompatibilityNote: 'Only container and codec combinations genuinely supported by this browser are listed.',
  videoExportNoFormatsError: 'No supported video encoding format was detected.',
  videoExportFailedPrefix: 'Export failed',
  videoExportNoContentError: 'There are no messages or status events to export.',
  videoExportPacingTimelineExact: 'Real-time pacing',
  videoExportPacingTimelineScale: (scale) => `Proportional (${scale}×)`,
  videoExportPacingEven: (sec) => `Fixed interval (${sec}s)`,
  videoExportAudioCountNote: (count) => `${count} local audio track(s) queued`,
  videoExportAudioNoneNote: 'No local audio tracks in this conversation',
  videoExportRealDurationNote: 'Actual export duration depends on playback length, resolution, and device encoder speed.',
};

export function getUiText(lang: UiLanguage): UiText {
  if (lang === 'zh') {
    return ZH_TEXT;
  }
  if (lang === 'en') {
    return EN_TEXT;
  }
  return JA_TEXT;
}
