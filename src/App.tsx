import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, MessageSquarePlus, PanelLeftOpen } from 'lucide-react';
import type {
  ActiveExamDraft,
  Attachment,
  ChatMessage,
  Conversation,
  EducationalImage,
  ExamResult,
  ExplanationStyle,
  HelperStoreState,
  SavedItem,
  StudentProfile,
  StudyMaterialItem,
  TestPaper,
  ViewId,
  WebSource,
} from './types';
import { deriveConversationTitle } from './utils/examMath';
import {
  exportStoreAsJson,
  INITIAL_STORE_STATE,
  loadStoreState,
  saveStoreState,
} from './utils/storage';
import { ChatView } from './components/ChatView';
import { ExamModeView } from './components/ExamModeView';
import { HelperLogo } from './components/HelperLogo';
import { PerformanceView } from './components/PerformanceView';
import { SavedItemsView } from './components/SavedItemsView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { StudyMaterialView } from './components/StudyMaterialView';
import { TestGeneratorView } from './components/TestGeneratorView';

const VALID_VIEWS = new Set<ViewId>([
  'chat',
  'study',
  'test-generator',
  'exam',
  'performance',
  'saved',
  'settings',
]);

function getInitialView(): ViewId {
  if (typeof window === 'undefined') return 'chat';
  const param = new URLSearchParams(window.location.search).get('view') as ViewId | null;
  if (param && VALID_VIEWS.has(param)) return param;
  return 'chat';
}

export default function App() {
  const [store, setStore] = useState<HelperStoreState>(() => loadStoreState());
  const [activeView, setActiveView] = useState<ViewId>(getInitialView);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    const initial = loadStoreState();
    return initial.conversations[0]?.id ?? null;
  });
  const [selectedExamPaperId, setSelectedExamPaperId] = useState<string | null>(() => {
    const initial = loadStoreState();
    return initial.activeExamDraft?.paperId ?? initial.testPapers[0]?.id ?? null;
  });
  const [viewingResult, setViewingResult] = useState<ExamResult | null>(null);
  const [weakTopicPrefill, setWeakTopicPrefill] = useState<{ subject: string; chapters: string } | null>(null);

  // Navigation UI state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);

  // Streaming chat state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingSources, setStreamingSources] = useState<WebSource[]>([]);
  const [streamingImages, setStreamingImages] = useState<EducationalImage[]>([]);
  const [streamingStatusNote, setStreamingStatusNote] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const abortControllerRef = useRef<AbortController | null>(null);

  // Sync Tailwind v4 class-based dark mode
  useEffect(() => {
    const root = document.documentElement;
    if (store.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [store.theme]);

  // Persist to localStorage
  useEffect(() => {
    saveStoreState(store);
  }, [store]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 2400);
  }, []);

  const activeConversation = useMemo(
    () => store.conversations.find((c) => c.id === activeConversationId) ?? null,
    [store.conversations, activeConversationId]
  );

  const selectedExamPaper = useMemo(
    () => store.testPapers.find((p) => p.id === selectedExamPaperId) ?? store.testPapers[0] ?? null,
    [store.testPapers, selectedExamPaperId]
  );

  const savedContentSet = useMemo(
    () => new Set(store.savedItems.map((i) => i.content.slice(0, 120))),
    [store.savedItems]
  );

  const savedStudyRefIds = useMemo(
    () =>
      new Set(
        store.savedItems
          .filter((i) => i.kind === 'study-material' && i.refId)
          .map((i) => i.refId!)
      ),
    [store.savedItems]
  );

  const toggleTheme = useCallback(() => {
    setStore((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  const streamAssistantReply = useCallback(
    async (
      convoId: string,
      historyMessages: ChatMessage[],
      latestAttachments: Attachment[],
      options: {
        enableWebSearch: boolean;
        enableImageSearch: boolean;
        explanationStyle: ExplanationStyle;
      }
    ) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsStreaming(true);
      setStreamingText('');
      setStreamingSources([]);
      setStreamingImages([]);
      setStreamingStatusNote(
        options.enableWebSearch
          ? 'Searching reliable sources...'
          : options.enableImageSearch
          ? 'Finding educational diagrams...'
          : 'Thinking...'
      );

      let accumulatedText = '';
      let accumulatedSources: WebSource[] = [];
      let accumulatedImages: EducationalImage[] = [];
      let errorText = '';
      let usedModel = store.profile.preferredModel;

      try {
        const apiMessages = historyMessages.map((m, idx) => {
          const isLastUser = idx === historyMessages.length - 1 && m.role === 'user';
          return {
            role: m.role,
            content: m.content,
            attachments: isLastUser
              ? latestAttachments.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  kind: a.kind,
                  base64: a.base64,
                  extractedText: a.extractedText,
                }))
              : m.attachments?.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  kind: a.kind,
                  extractedText: a.extractedText,
                })),
          };
        });

        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: apiMessages,
            profile: store.profile,
            explanationStyle: options.explanationStyle,
            enableWebSearch: options.enableWebSearch,
            enableImageSearch: options.enableImageSearch,
            model: store.profile.preferredModel,
          }),
        });

        if (!resp.ok || !resp.body) {
          const text = await resp.text().catch(() => '');
          throw new Error(text || `Server returned HTTP ${resp.status}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';

          for (const chunk of parts) {
            const lines = chunk.split('\n');
            let eventType = 'message';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventType = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;

            try {
              const payload = JSON.parse(dataLine) as Record<string, unknown>;
              if (eventType === 'meta' && typeof payload.model === 'string') {
                usedModel = payload.model as StudentProfile['preferredModel'];
              } else if (eventType === 'images' && Array.isArray(payload.images)) {
                accumulatedImages = payload.images as EducationalImage[];
                setStreamingImages(accumulatedImages);
              } else if (eventType === 'delta' && typeof payload.text === 'string') {
                accumulatedText += payload.text;
                setStreamingText(accumulatedText);
              } else if (eventType === 'sources' && Array.isArray(payload.sources)) {
                accumulatedSources = payload.sources as WebSource[];
                setStreamingSources(accumulatedSources);
              } else if (eventType === 'error' && typeof payload.message === 'string') {
                errorText = payload.message;
              }
            } catch {
              // Ignore malformed partial SSE frame
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          errorText = err instanceof Error ? err.message : 'Connection failed while streaming response.';
        }
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);
        setStreamingStatusNote('');

        const finalContent =
          accumulatedText.trim() ||
          errorText ||
          (accumulatedImages.length > 0 ? 'Here are relevant educational visuals for your question.' : '');

        if (finalContent) {
          const assistantMsg: ChatMessage = {
            id: `msg_${Date.now()}_a`,
            role: 'assistant',
            content: errorText && !accumulatedText.trim() ? errorText : finalContent,
            createdAt: new Date().toISOString(),
            sources: accumulatedSources.length > 0 ? accumulatedSources : undefined,
            images: accumulatedImages.length > 0 ? accumulatedImages : undefined,
            usedWebSearch: options.enableWebSearch,
            usedImageSearch: options.enableImageSearch,
            isError: Boolean(errorText && !accumulatedText.trim()),
            model: usedModel,
          };

          setStore((prev) => ({
            ...prev,
            conversations: prev.conversations.map((c) =>
              c.id === convoId
                ? {
                    ...c,
                    updatedAt: new Date().toISOString(),
                    messages: [...c.messages, assistantMsg],
                  }
                : c
            ),
          }));
        }

        setStreamingText('');
        setStreamingSources([]);
        setStreamingImages([]);
      }
    },
    [store.profile]
  );

  const handleSendMessage = useCallback(
    (payload: {
      text: string;
      attachments: Attachment[];
      enableWebSearch: boolean;
      enableImageSearch: boolean;
      explanationStyle: ExplanationStyle;
    }) => {
      const userText =
        payload.text ||
        (payload.attachments.length > 0
          ? `Please analyze the attached file${payload.attachments.length === 1 ? '' : 's'}.`
          : '');
      if (!userText) return;

      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: userText,
        createdAt: new Date().toISOString(),
        attachments: payload.attachments.map(({ base64: _b, ...rest }) => rest),
      };

      const now = new Date().toISOString();
      let targetConvoId = activeConversationId;
      let nextHistory: ChatMessage[] = [];

      if (!targetConvoId || !store.conversations.some((c) => c.id === targetConvoId)) {
        targetConvoId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        nextHistory = [userMsg];
        const newConvo: Conversation = {
          id: targetConvoId,
          title: deriveConversationTitle(userText),
          pinned: false,
          createdAt: now,
          updatedAt: now,
          messages: nextHistory,
        };
        setStore((prev) => ({
          ...prev,
          conversations: [newConvo, ...prev.conversations],
        }));
        setActiveConversationId(targetConvoId);
      } else {
        const existing = store.conversations.find((c) => c.id === targetConvoId)!;
        nextHistory = [...existing.messages, userMsg];
        setStore((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === targetConvoId
              ? {
                  ...c,
                  updatedAt: now,
                  messages: nextHistory,
                }
              : c
          ),
        }));
      }

      setActiveView('chat');
      void streamAssistantReply(targetConvoId, nextHistory, payload.attachments, {
        enableWebSearch: payload.enableWebSearch,
        enableImageSearch: payload.enableImageSearch,
        explanationStyle: payload.explanationStyle,
      });
    },
    [activeConversationId, store.conversations, streamAssistantReply]
  );

  const handleRegenerate = useCallback(() => {
    if (!activeConversation || isStreaming) return;
    const msgs = [...activeConversation.messages];
    if (msgs.length === 0) return;
    if (msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;

    setStore((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === activeConversation.id
          ? { ...c, updatedAt: new Date().toISOString(), messages: msgs }
          : c
      ),
    }));

    void streamAssistantReply(activeConversation.id, msgs, [], {
      enableWebSearch: false,
      enableImageSearch: false,
      explanationStyle: store.profile.defaultExplanationStyle,
    });
  }, [activeConversation, isStreaming, store.profile.defaultExplanationStyle, streamAssistantReply]);

  const handleEditAndResend = useCallback(
    (messageId: string, newText: string) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const trimmedHistory = activeConversation.messages.slice(0, idx + 1).map((m, i) =>
        i === idx ? { ...m, content: newText } : m
      );

      setStore((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                title: idx === 0 ? deriveConversationTitle(newText) : c.title,
                updatedAt: new Date().toISOString(),
                messages: trimmedHistory,
              }
            : c
        ),
      }));

      void streamAssistantReply(activeConversation.id, trimmedHistory, [], {
        enableWebSearch: false,
        enableImageSearch: false,
        explanationStyle: store.profile.defaultExplanationStyle,
      });
    },
    [activeConversation, isStreaming, store.profile.defaultExplanationStyle, streamAssistantReply]
  );

  const handleNewChat = useCallback(() => {
    handleStopStreaming();
    setActiveConversationId(null);
    setActiveView('chat');
  }, [handleStopStreaming]);

  const handleSaveAnswer = useCallback(
    (msg: ChatMessage) => {
      const key = msg.content.slice(0, 120);
      if (savedContentSet.has(key)) {
        showToast('Already in Saved Items');
        return;
      }
      const item: SavedItem = {
        id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'answer',
        title: activeConversation?.title || deriveConversationTitle(msg.content),
        subject: activeConversation?.subject || store.profile.subjects[0] || 'General Study',
        content: msg.content,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({ ...prev, savedItems: [item, ...prev.savedItems] }));
      showToast('Saved to Saved Items');
    },
    [activeConversation, savedContentSet, showToast, store.profile.subjects]
  );

  const handleSaveStudyMaterial = useCallback(
    (mat: StudyMaterialItem) => {
      if (savedStudyRefIds.has(mat.id)) {
        showToast('Already in Saved Items');
        return;
      }
      const item: SavedItem = {
        id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'study-material',
        title: mat.title,
        subject: mat.subject,
        content: mat.content,
        refId: mat.id,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({ ...prev, savedItems: [item, ...prev.savedItems] }));
      showToast('Study material saved');
    },
    [savedStudyRefIds, showToast]
  );

  const handleStartExam = useCallback((paper: TestPaper) => {
    setSelectedExamPaperId(paper.id);
    setViewingResult(null);
    setActiveView('exam');
  }, []);

  const handleSaveDraft = useCallback((draft: ActiveExamDraft | null) => {
    setStore((prev) => ({ ...prev, activeExamDraft: draft }));
  }, []);

  const handleExamCompleted = useCallback(
    (result: ExamResult) => {
      setStore((prev) => ({
        ...prev,
        examResults: [result, ...prev.examResults],
        activeExamDraft: null,
      }));
      setViewingResult(result);
      showToast(`Exam graded: ${result.percentage}%`);
    },
    [showToast]
  );

  const handlePracticeWeakTopics = useCallback((subject: string, topics: string[]) => {
    setWeakTopicPrefill({ subject, chapters: topics.join(', ') });
    setActiveView('test-generator');
  }, []);

  const viewTitleMap: Record<ViewId, string> = {
    chat: activeConversation?.title || 'HELPER',
    study: 'Study Material',
    'test-generator': 'Test Generator',
    exam: 'Exam Mode',
    performance: 'Performance',
    saved: 'Saved Items',
    settings: 'Settings',
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white dark:bg-[#111318] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeView={activeView}
        onNavigate={(v) => {
          setActiveView(v);
          if (v !== 'exam') setViewingResult(null);
        }}
        onNewChat={handleNewChat}
        conversations={store.conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          handleStopStreaming();
          setActiveConversationId(id);
          setActiveView('chat');
        }}
        onRenameConversation={(id, title) =>
          setStore((prev) => ({
            ...prev,
            conversations: prev.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
          }))
        }
        onTogglePinConversation={(id) =>
          setStore((prev) => ({
            ...prev,
            conversations: prev.conversations.map((c) =>
              c.id === id ? { ...c, pinned: !c.pinned } : c
            ),
          }))
        }
        onDeleteConversation={(id) => {
          setStore((prev) => ({
            ...prev,
            conversations: prev.conversations.filter((c) => c.id !== id),
          }));
          if (activeConversationId === id) setActiveConversationId(null);
        }}
        theme={store.theme}
        onToggleTheme={toggleTheme}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isCollapsedDesktop={desktopSidebarCollapsed}
        onCollapseDesktop={() => setDesktopSidebarCollapsed(true)}
        hasActiveExamDraft={Boolean(store.activeExamDraft)}
      />

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col h-full relative">
        {/* Compact mobile top bar (single row, <= 52px) */}
        <header className="no-print flex lg:hidden h-13 shrink-0 items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-3 bg-white dark:bg-[#111318]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <HelperLogo size={20} />
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {viewTitleMap[activeView]}
            </span>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Start new chat"
          >
            <MessageSquarePlus className="w-4.5 h-4.5" />
          </button>
        </header>

        {/* Desktop expand sidebar button when collapsed */}
        {desktopSidebarCollapsed && (
          <button
            type="button"
            onClick={() => setDesktopSidebarCollapsed(false)}
            className="no-print hidden lg:inline-flex absolute top-3.5 left-3.5 z-20 h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#151821]/90 text-slate-600 dark:text-slate-300 shadow-xs hover:text-slate-900 dark:hover:text-white cursor-pointer"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        {/* Active View */}
        <div className="min-h-0 flex-1">
          {activeView === 'chat' && (
            <ChatView
              conversation={activeConversation}
              profile={store.profile}
              isStreaming={isStreaming}
              streamingText={streamingText}
              streamingSources={streamingSources}
              streamingImages={streamingImages}
              streamingStatusNote={streamingStatusNote}
              savedContentSet={savedContentSet}
              onSendMessage={handleSendMessage}
              onStopStreaming={handleStopStreaming}
              onRegenerate={handleRegenerate}
              onEditAndResend={handleEditAndResend}
              onSaveAnswer={handleSaveAnswer}
            />
          )}

          {activeView === 'test-generator' && (
            <TestGeneratorView
              profile={store.profile}
              papers={store.testPapers}
              prefillWeakTopic={weakTopicPrefill}
              onClearPrefill={() => setWeakTopicPrefill(null)}
              onPaperCreated={(paper) => {
                setStore((prev) => ({ ...prev, testPapers: [paper, ...prev.testPapers] }));
                setSelectedExamPaperId(paper.id);
                showToast('Test paper generated');
              }}
              onDeletePaper={(id) => {
                setStore((prev) => ({
                  ...prev,
                  testPapers: prev.testPapers.filter((p) => p.id !== id),
                  activeExamDraft: prev.activeExamDraft?.paperId === id ? null : prev.activeExamDraft,
                }));
              }}
              onStartExam={handleStartExam}
            />
          )}

          {activeView === 'exam' && (
            <ExamModeView
              profile={store.profile}
              papers={store.testPapers}
              selectedPaper={selectedExamPaper}
              activeDraft={store.activeExamDraft}
              latestResult={viewingResult}
              onSelectPaper={(paper) => setSelectedExamPaperId(paper.id)}
              onSaveDraft={handleSaveDraft}
              onExamCompleted={handleExamCompleted}
              onNavigateTestGenerator={() => setActiveView('test-generator')}
              onPracticeWeakTopics={handlePracticeWeakTopics}
              onClearResult={() => setViewingResult(null)}
            />
          )}

          {activeView === 'study' && (
            <StudyMaterialView
              profile={store.profile}
              items={store.studyMaterials}
              savedRefIds={savedStudyRefIds}
              onCreated={(item) => {
                setStore((prev) => ({ ...prev, studyMaterials: [item, ...prev.studyMaterials] }));
                showToast('Study material ready');
              }}
              onDelete={(id) =>
                setStore((prev) => ({
                  ...prev,
                  studyMaterials: prev.studyMaterials.filter((i) => i.id !== id),
                }))
              }
              onSaveItem={handleSaveStudyMaterial}
            />
          )}

          {activeView === 'performance' && (
            <PerformanceView
              profile={store.profile}
              results={store.examResults}
              studyMaterials={store.studyMaterials}
              savedCount={store.savedItems.length}
              onViewResult={(res) => {
                setViewingResult(res);
                setSelectedExamPaperId(res.paperId);
                setActiveView('exam');
              }}
              onDeleteResult={(id) => {
                setStore((prev) => ({
                  ...prev,
                  examResults: prev.examResults.filter((r) => r.id !== id),
                }));
                if (viewingResult?.id === id) setViewingResult(null);
                showToast('Exam attempt removed');
              }}
              onPracticeWeakTopic={(subject, topic) => handlePracticeWeakTopics(subject, [topic])}
              onStartTestGenerator={() => setActiveView('test-generator')}
            />
          )}

          {activeView === 'saved' && (
            <SavedItemsView
              items={store.savedItems}
              onDelete={(id) =>
                setStore((prev) => ({
                  ...prev,
                  savedItems: prev.savedItems.filter((i) => i.id !== id),
                }))
              }
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              profile={store.profile}
              theme={store.theme}
              onUpdateProfile={(next) => {
                setStore((prev) => ({ ...prev, profile: next }));
                showToast('Profile preferences saved');
              }}
              onToggleTheme={toggleTheme}
              onExportBackup={() => {
                exportStoreAsJson(store);
                showToast('Backup JSON downloaded');
              }}
              onClearAllData={() => {
                handleStopStreaming();
                setStore({ ...INITIAL_STORE_STATE, theme: store.theme });
                setActiveConversationId(null);
                setSelectedExamPaperId(null);
                setViewingResult(null);
                showToast('Local workspace cleared');
              }}
            />
          )}
        </div>

        {/* Transient status toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="no-print fixed bottom-5 right-5 z-50 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 shadow-lg"
          >
            {toastMessage}
          </div>
        )}
      </main>
    </div>
  );
}
