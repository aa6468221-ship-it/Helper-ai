import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Paperclip,
  Pencil,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import type {
  Attachment,
  ChatMessage,
  Conversation,
  ExplanationStyle,
  StudentProfile,
} from '../types';
import { EXPLANATION_STYLES, STARTER_PROMPTS } from '../data/catalog';
import { formatFileSize, processUploadedFile } from '../utils/fileReader';
import { sanitizeExternalUrl } from '../utils/examMath';
import { HelperLogo } from './HelperLogo';
import { ImageGallery } from './ImageGallery';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatViewProps {
  conversation: Conversation | null;
  profile: StudentProfile;
  isStreaming: boolean;
  streamingText: string;
  streamingSources: Array<{ url: string; title: string; domain?: string }>;
  streamingImages: NonNullable<ChatMessage['images']>;
  streamingStatusNote: string;
  savedContentSet: Set<string>;
  onSendMessage: (payload: {
    text: string;
    attachments: Attachment[];
    enableWebSearch: boolean;
    enableImageSearch: boolean;
    explanationStyle: ExplanationStyle;
  }) => void;
  onStopStreaming: () => void;
  onRegenerate: () => void;
  onEditAndResend: (messageId: string, newText: string) => void;
  onSaveAnswer: (message: ChatMessage) => void;
}

export function ChatView({
  conversation,
  profile,
  isStreaming,
  streamingText,
  streamingSources,
  streamingImages,
  streamingStatusNote,
  savedContentSet,
  onSendMessage,
  onStopStreaming,
  onRegenerate,
  onEditAndResend,
  onSaveAnswer,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [enableWebSearch, setEnableWebSearch] = useState(false);
  const [enableImageSearch, setEnableImageSearch] = useState(false);
  const [explanationStyle, setExplanationStyle] = useState<ExplanationStyle>(
    profile.defaultExplanationStyle
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setExplanationStyle(profile.defaultExplanationStyle);
  }, [profile.defaultExplanationStyle]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [conversation?.messages.length, streamingText, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const messages = conversation?.messages ?? [];
  const isEmpty = messages.length === 0 && !isStreaming;

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadError('');
    setIsUploading(true);
    try {
      const processed: Attachment[] = [];
      for (const file of files.slice(0, 6)) {
        processed.push(await processUploadedFile(file));
      }
      setAttachments((prev) => [...prev, ...processed].slice(0, 6));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = () => {
    if (isStreaming || isUploading) return;
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;

    onSendMessage({
      text: trimmed,
      attachments,
      enableWebSearch,
      enableImageSearch,
      explanationStyle,
    });
    setInput('');
    setAttachments([]);
    setUploadError('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const submitEdit = (messageId: string) => {
    const trimmed = editingDraft.trim();
    if (!trimmed) return;
    setEditingMsgId(null);
    onEditAndResend(messageId, trimmed);
  };

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  return (
    <div className="flex h-full flex-col">
      {/* Scrollable conversation feed */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {isEmpty ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-5 py-10">
            <div className="mb-5 flex h-12 w-12 items-center justify-center">
              <HelperLogo size={44} />
            </div>
            <h1 className="font-display text-center text-[clamp(1.85rem,3.5vw,2.6rem)] font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Hello! I&apos;m HELPER.
            </h1>
            <p className="mt-2.5 max-w-lg text-center text-[15.5px] leading-relaxed text-slate-600 dark:text-slate-300">
              Your personal AI study assistant. What would you like to learn today?
            </p>
            <p className="mt-1.5 text-[12.5px] text-slate-500 dark:text-slate-400">
              Learn Anything · Understand Everything
              {profile.academicLevel ? ` · ${profile.academicLevel}` : ''}
            </p>

            {/* Starter Suggestions Grid */}
            <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    if (item.webSearch) setEnableWebSearch(true);
                    if (item.imageSearch) setEnableImageSearch(true);
                    onSendMessage({
                      text: item.prompt,
                      attachments: [],
                      enableWebSearch: Boolean(item.webSearch),
                      enableImageSearch: Boolean(item.imageSearch),
                      explanationStyle,
                    });
                  }}
                  className="flex flex-col items-start rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#161922] px-4 py-3.5 text-left hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-[#1B1F2B] transition-colors cursor-pointer"
                >
                  <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </span>
                  <span className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                    {item.subtitle}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSaved = savedContentSet.has(msg.content.slice(0, 120));

              if (isUser) {
                return (
                  <div key={msg.id} className="group flex flex-col items-end gap-1.5">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
                        {msg.attachments.map((att) =>
                          att.kind === 'image' && att.previewDataUrl ? (
                            <img
                              key={att.id}
                              src={att.previewDataUrl}
                              alt={att.name}
                              className="h-24 w-24 rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
                            />
                          ) : (
                            <div
                              key={att.id}
                              className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#181C26] px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                              <span className="max-w-[180px] truncate">{att.name}</span>
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {editingMsgId === msg.id ? (
                      <div className="w-full max-w-xl rounded-xl border border-blue-600 bg-white dark:bg-[#161922] p-3">
                        <textarea
                          value={editingDraft}
                          onChange={(e) => setEditingDraft(e.target.value)}
                          rows={3}
                          aria-label="Edit message"
                          className="w-full resize-none bg-transparent text-[15px] text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                        <div className="mt-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => submitEdit(msg.id)}
                            className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer"
                          >
                            Save &amp; resend
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 max-w-[88%] sm:max-w-[80%]">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingDraft(msg.content);
                          }}
                          className="mt-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity cursor-pointer"
                          aria-label="Edit and resend message"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <div className="rounded-2xl rounded-tr-sm bg-[#EEF2F7] dark:bg-[#1E2330] px-4 py-3 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <article key={msg.id} className="flex items-start gap-3.5">
                  <div className="mt-0.5 shrink-0">
                    <HelperLogo size={26} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2.5">
                    {msg.isError ? (
                      <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-[14px] text-red-800 dark:text-red-200">
                        <p className="font-semibold">Unable to complete response</p>
                        <p className="mt-1">{msg.content}</p>
                      </div>
                    ) : (
                      <>
                        {msg.images && msg.images.length > 0 && (
                          <ImageGallery images={msg.images} />
                        )}

                        <MarkdownRenderer content={msg.content} />

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800">
                            <p className="mb-1.5 text-[12px] font-semibold text-slate-600 dark:text-slate-400">
                              Sources
                            </p>
                            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {msg.sources.map((src) => {
                                const safeUrl = sanitizeExternalUrl(src.url);
                                if (!safeUrl) return null;
                                return (
                                  <li key={safeUrl}>
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#161922] px-3 py-2 text-[12.5px] hover:border-blue-600/50 transition-colors"
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                                          {src.title}
                                        </p>
                                        <p className="truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                                          {src.domain}
                                        </p>
                                      </div>
                                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                                    </a>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}
                      </>
                    )}

                    {/* Message Action Bar */}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5 text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        aria-label="Copy answer"
                      >
                        {copiedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      {!msg.isError && (
                        <button
                          type="button"
                          onClick={() => onSaveAnswer(msg)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          aria-label={isSaved ? 'Answer saved' : 'Save answer'}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5" />
                          )}
                          <span>{isSaved ? 'Saved' : 'Save'}</span>
                        </button>
                      )}

                      {msg.id === lastAssistantId && !isStreaming && (
                        <button
                          type="button"
                          onClick={onRegenerate}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          aria-label="Regenerate answer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}

            {/* Live streaming turn */}
            {isStreaming && (
              <article className="flex items-start gap-3.5">
                <div className="mt-0.5 shrink-0">
                  <HelperLogo size={26} />
                </div>
                <div className="min-w-0 flex-1 space-y-2.5">
                  {streamingImages.length > 0 && <ImageGallery images={streamingImages} />}
                  {streamingText ? (
                    <div>
                      <MarkdownRenderer content={streamingText} />
                      <span className="stream-cursor text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 py-1 text-[14px] text-slate-500 dark:text-slate-400">
                      <span className="stream-cursor text-blue-700 dark:text-blue-400" aria-hidden="true" />
                      <span>{streamingStatusNote || 'Thinking...'}</span>
                    </div>
                  )}
                  {streamingSources.length > 0 && (
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                      {streamingSources.length} web source{streamingSources.length === 1 ? '' : 's'} attached
                    </p>
                  )}
                </div>
              </article>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Bottom Text Composer */}
      <div className="no-print shrink-0 bg-white dark:bg-[#111318] px-3 pt-2 pb-3 sm:px-6 sm:pb-4">
        <div className="mx-auto w-full max-w-3xl">
          {uploadError && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError('')}
                aria-label="Dismiss upload error"
                className="cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-slate-50/70 dark:bg-[#171A23] shadow-xs focus-within:border-blue-600/70 focus-within:ring-2 focus-within:ring-blue-600/15 transition-all">
            {/* Attached files preview row */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 px-3.5 pt-3">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1F2430] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                  >
                    {att.kind === 'image' && att.previewDataUrl ? (
                      <img
                        src={att.previewDataUrl}
                        alt={att.name}
                        className="h-6 w-6 rounded object-cover"
                      />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    )}
                    <span className="max-w-[140px] truncate">{att.name}</span>
                    <span className="text-slate-400">{formatFileSize(att.size)}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      aria-label={`Remove ${att.name}`}
                      className="text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything about your studies, paste a question, or attach notes..."
              aria-label="Message HELPER"
              rows={1}
              className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none max-h-[180px]"
            />

            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.md,.csv,.json,.py,.js,.ts,.java,.c,.cpp,.tex"
              className="hidden"
              onChange={handleFilesSelected}
            />
            <input
              ref={imageInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={handleFilesSelected}
            />

            {/* Action toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                  aria-label="Upload document or PDF"
                  title="Attach PDF, Word, PowerPoint, or text file"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={isUploading}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                  aria-label="Upload image"
                  title="Attach image or handwritten note"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>

                <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setEnableWebSearch((v) => !v)}
                  aria-pressed={enableWebSearch}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    enableWebSearch
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Web Search</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEnableImageSearch((v) => !v)}
                  aria-pressed={enableImageSearch}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    enableImageSearch
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Image Search</span>
                </button>

                <select
                  value={explanationStyle}
                  onChange={(e) => setExplanationStyle(e.target.value as ExplanationStyle)}
                  aria-label="Explanation style"
                  className="ml-0.5 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 focus:outline-none cursor-pointer"
                >
                  {EXPLANATION_STYLES.map((st) => (
                    <option key={st.value} value={st.value} className="bg-white dark:bg-[#171A23] text-slate-900 dark:text-slate-100">
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 px-3 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Stop generating"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={(!input.trim() && attachments.length === 0) || isUploading}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4.5 h-4.5" />
                </button>
              )}
            </div>
          </div>

          <p className="mt-2 text-center text-[11.5px] text-slate-500 dark:text-slate-400">
            HELPER verifies steps carefully, but always double-check critical exam formulas and official syllabuses.
          </p>
        </div>
      </div>
    </div>
  );
}
