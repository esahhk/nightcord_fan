import { forwardRef, useEffect } from 'react';
import type {
  CharacterProfile,
  ChatMessage,
  Conversation,
  CustomMessageTime,
  MemberStatusEvent,
  UiLanguage,
  VoiceMember,
} from '../types/nightcord';
import type { VideoExportLayout } from '../utils/videoExport';
import { ChatArea } from './ChatArea';
import { Sidebar } from './Sidebar';

interface VideoExportStageProps {
  layout: VideoExportLayout;
  viewportWidth: number;
  viewportHeight: number;
  lang: UiLanguage;
  conversations: Conversation[];
  activeConversationId: string;
  channelTitle: string;
  messages: ChatMessage[];
  animatedFromIndex: number | null;
  members: VoiceMember[];
  characters: CharacterProfile[];
  activeCharacter: CharacterProfile;
  voiceExpanded: boolean;
  offlineExpanded: boolean;
  activeStatusEvents: MemberStatusEvent[];
  suggestedStatusTime: { year: number; month: number; day: number; time: string };
}

const NOOP = () => {};
const EMPTY_CUSTOM_TIME: CustomMessageTime = {
  enabled: false,
  year: 2026,
  month: 1,
  day: 1,
  time: '00:00',
};

export const VideoExportStage = forwardRef<HTMLDivElement, VideoExportStageProps>(
  function VideoExportStage(
    {
      layout,
      viewportWidth,
      viewportHeight,
      lang,
      conversations,
      activeConversationId,
      channelTitle,
      messages,
      animatedFromIndex,
      members,
      characters,
      activeCharacter,
      voiceExpanded,
      offlineExpanded,
      activeStatusEvents,
      suggestedStatusTime,
    },
    ref
  ) {
    // Keep the offscreen stage scrolled to the newest message just like live auto-playback
    useEffect(() => {
      if (!ref || typeof ref === 'function' || !ref.current) {
        return;
      }
      const stream = ref.current.querySelector('.nc-scroll') as HTMLElement | null;
      if (stream) {
        stream.scrollTop = stream.scrollHeight;
      }
    }, [messages.length, ref]);

    return (
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-14000px',
          top: '0px',
          width: `${viewportWidth}px`,
          height: `${viewportHeight}px`,
          overflow: 'hidden',
          pointerEvents: 'none',
          visibility: 'visible',
          zIndex: -1,
        }}
      >
        <div
          ref={ref}
          data-testid={`video-export-stage-${layout}`}
          style={{
            width: `${viewportWidth}px`,
            height: `${viewportHeight}px`,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#3E365B',
            color: '#EFEBF5',
          }}
        >
          {/* Real Nightcord window bar */}
          <div className="flex h-[28px] min-h-[28px] w-full shrink-0 select-none items-center justify-end border-b border-[#29203B] bg-[#3E365B] px-3.5">
            <div className="flex items-center gap-2">
              <span className="h-[11px] w-[11px] rounded-full bg-[#45DDFD]" />
              <span className="h-[11px] w-[11px] rounded-full bg-[#FFDD57]" />
              <span className="h-[11px] w-[11px] rounded-full bg-[#FE55A8] ring-2 ring-[#FE55A8]/55" />
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1">
            {layout === 'desktop' && (
              <Sidebar
                lang={lang}
                mode="immersive"
                aiMode={false}
                conversations={conversations}
                activeConversationId={activeConversationId}
                activeChannelTitle={channelTitle}
                voiceExpanded={voiceExpanded}
                offlineExpanded={offlineExpanded}
                members={members}
                mobileOpen={false}
                serverMenuOpen={false}
                suggestedStatusTime={suggestedStatusTime}
                activeStatusEvents={activeStatusEvents}
                onSelectLanguage={NOOP}
                onCloseMobile={NOOP}
                onToggleServerMenu={NOOP}
                onCloseServerMenu={NOOP}
                onSelectConversation={NOOP}
                onCreateConversation={NOOP}
                onDeleteConversation={NOOP}
                onChannelSelect={NOOP}
                onVoiceToggle={NOOP}
                onOfflineToggle={NOOP}
                onMicToggle={NOOP}
                onSetMemberStatus={NOOP}
                onScheduleMemberStatus={NOOP}
                onDeleteStatusEvent={NOOP}
                canRemoveCharacter={false}
                onRemoveCharacter={NOOP}
                onExportData={NOOP}
                onTriggerImportData={NOOP}
                onRequestClearCache={NOOP}
                onOpenTutorial={NOOP}
                onOpenTemplatePage={NOOP}
              />
            )}

            <ChatArea
              lang={lang}
              channelTitle={channelTitle}
              mode="immersive"
              messages={messages}
              characters={characters}
              activeCharacter={activeCharacter}
              inputValue=""
              formatActive={false}
              isPlaying={true}
              animatedFromIndex={animatedFromIndex}
              onOpenSidebar={NOOP}
              onInputChange={NOOP}
              onSubmitMessage={(e) => e.preventDefault()}
              onChatHeaderClick={NOOP}
              onMessageClick={NOOP}
              onDeleteMessage={NOOP}
              onAvatarClick={NOOP}
              onFileDownload={NOOP}
              onMentionCharacter={NOOP}
              onFormatClick={NOOP}
              onEmojiClick={NOOP}
              onAttachClick={NOOP}
              onSelectCharacter={NOOP}
              onSaveCharacter={NOOP}
              onTriggerImageUpload={NOOP}
              onTriggerVideoUpload={NOOP}
              onTriggerAudioUpload={NOOP}
              customTime={EMPTY_CUSTOM_TIME}
              lastMessageDateTime={null}
              onChangeCustomTime={NOOP}
              onSyncCustomTimeNow={NOOP}
            />
          </div>
        </div>
      </div>
    );
  }
);
