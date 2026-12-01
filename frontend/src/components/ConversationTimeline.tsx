import React from 'react';
import { Mail, Send, Lock, ArrowRight, Paperclip, Clock } from 'lucide-react';
import { MessageItem, CommentItem, AssignmentItem, StatusHistoryItem, AttachmentItem } from '../api/client';

interface Props {
  messages: MessageItem[];
  comments: CommentItem[];
  assignments: AssignmentItem[];
  statusHistory: StatusHistoryItem[];
  attachments?: AttachmentItem[];
  showInternalEvents?: boolean;
}

type TimelineEvent = {
  id: string;
  type: 'inbound_email' | 'outbound_email' | 'internal_comment' | 'assignment' | 'status_change';
  timestamp: string;
  data: any;
};

export const ConversationTimeline: React.FC<Props> = ({
  messages,
  comments,
  assignments,
  statusHistory,
  attachments = [],
  showInternalEvents = true,
}) => {
  // Aggregate all events chronologically
  const events: TimelineEvent[] = [];

  messages.forEach((m) => {
    if (!showInternalEvents && m.is_internal_note) return;
    events.push({
      id: `msg-${m.id}`,
      type: m.direction === 'inbound' ? 'inbound_email' : 'outbound_email',
      timestamp: m.sent_at,
      data: m,
    });
  });

  if (showInternalEvents) {
    comments.forEach((c) => {
      events.push({
        id: `cmt-${c.id}`,
        type: 'internal_comment',
        timestamp: c.created_at,
        data: c,
      });
    });

    assignments.forEach((a) => {
      events.push({
        id: `asg-${a.id}`,
        type: 'assignment',
        timestamp: a.assigned_at,
        data: a,
      });
    });

    statusHistory.forEach((s) => {
      events.push({
        id: `sth-${s.id}`,
        type: 'status_change',
        timestamp: s.changed_at,
        data: s,
      });
    });
  }

  events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const formatDateTime = (ts: string) => {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-4">
      {events.map((evt) => {
        if (evt.type === 'inbound_email') {
          const m = evt.data as MessageItem;
          return (
            <div key={evt.id} className="p-4 rounded-xl border border-blue-200 bg-blue-50/30 shadow-xs overflow-hidden">
              <div className="flex items-center justify-between text-xs text-blue-900 border-b border-blue-100 pb-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded bg-blue-100 text-blue-700">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-semibold">Incoming Employee Email</span>
                  <span className="text-slate-400">•</span>
                  <span className="font-mono text-[11px] text-slate-600">{m.sender_email}</span>
                </div>
                <span className="text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDateTime(m.sent_at)}
                </span>
              </div>
              <h5 className="text-xs font-semibold text-slate-800 mb-2">{m.subject}</h5>
              {m.body_html ? (
                <div
                  className="text-xs text-slate-700 leading-relaxed prose prose-xs max-w-none overflow-x-auto break-words [&_p]:my-1 [&_div]:my-0.5 [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_img]:border [&_img]:border-slate-200 [&_img]:my-2 [&_table]:max-w-full"
                  dangerouslySetInnerHTML={{
                    __html: m.body_html
                      .replace(/_x000D_/g, '')
                      .replace(/<script[\s\S]*?<\/script>/gi, '')
                      .replace(/<img[^>]+src=["'](?:file:|cid:)[^"']*["'][^>]*>/gi, ''),
                  }}
                />
              ) : (
                <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {(m.body_text || '(No text content)').replace(/_x000D_/g, '\n').trim()}
                </div>
              )}

              {m.id === 1 && attachments.length > 0 && (
                <div className="mt-3 pt-3 border-t border-blue-100 space-y-2">
                  {attachments.map((att) => (
                    <div key={att.id} className="inline-block max-w-sm rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                      {att.file_path && (att.content_type?.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(att.filename)) && (
                        <a href={att.file_path} target="_blank" rel="noreferrer" className="block">
                          <img
                            src={att.file_path}
                            alt={att.filename}
                            className="max-h-56 w-auto rounded border border-slate-100 object-contain"
                          />
                        </a>
                      )}
                      <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                        <span className="truncate font-medium text-slate-700 flex items-center gap-1">
                          <Paperclip className="w-3 h-3 text-slate-400 shrink-0" />
                          {att.filename}
                        </span>
                        {att.file_size ? (
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {Math.round(att.file_size / 1024)} KB
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (evt.type === 'outbound_email') {
          const m = evt.data as MessageItem;
          return (
            <div key={evt.id} className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 shadow-xs overflow-hidden">
              <div className="flex items-center justify-between text-xs text-emerald-900 border-b border-emerald-100 pb-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded bg-emerald-100 text-emerald-700">
                    <Send className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-semibold">Outgoing Support Team Email</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-emerald-700 text-[11px]">Sent to {m.recipient_email}</span>
                </div>
                <span className="text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDateTime(m.sent_at)}
                </span>
              </div>
              <h5 className="text-xs font-semibold text-slate-800 mb-2">{m.subject}</h5>
              {m.body_html ? (
                <div
                  className="text-xs text-slate-700 leading-relaxed prose prose-xs max-w-none overflow-x-auto break-words [&_p]:my-1 [&_div]:my-0.5 [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_img]:border [&_img]:border-slate-200 [&_img]:my-2 [&_table]:max-w-full"
                  dangerouslySetInnerHTML={{
                    __html: m.body_html
                      .replace(/_x000D_/g, '')
                      .replace(/<script[\s\S]*?<\/script>/gi, '')
                      .replace(/<img[^>]+src=["'](?:file:|cid:)[^"']*["'][^>]*>/gi, ''),
                  }}
                />
              ) : (
                <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {(m.body_text || '(No text content)').replace(/_x000D_/g, '\n').trim()}
                </div>
              )}

            </div>
          );
        }

        if (evt.type === 'internal_comment') {
          const c = evt.data as CommentItem;
          return (
            <div key={evt.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded bg-slate-200 text-slate-700">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-semibold text-slate-800">{c.author_name}</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200 text-slate-600 font-medium">
                    Private Note
                  </span>
                </div>
                <span className="text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDateTime(c.created_at)}
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed pl-6">{c.comment}</p>
            </div>
          );
        }

        if (evt.type === 'assignment') {
          const a = evt.data as AssignmentItem;
          return (
            <div key={evt.id} className="py-2 px-4 rounded-lg bg-purple-50/60 border border-purple-100 text-xs text-purple-900 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{a.assigned_by_name || 'Support'}</span>
                <span>assigned ticket to</span>
                <span className="font-semibold underline">{a.developer_name}</span>
                {a.notes && <span className="text-purple-600 italic">("{a.notes}")</span>}
              </div>
              <span className="text-purple-400 text-[11px]">{formatDateTime(a.assigned_at)}</span>
            </div>
          );
        }

        if (evt.type === 'status_change') {
          const s = evt.data as StatusHistoryItem;
          return (
            <div key={evt.id} className="py-1.5 px-3 rounded-md bg-slate-100/70 text-[11px] text-slate-500 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span>Status changed:</span>
                <span className="font-medium text-slate-700">{s.from_status || 'initial'}</span>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span className="font-semibold text-slate-900 uppercase">{s.to_status}</span>
                {s.note && <span className="text-slate-400">({s.note})</span>}
              </div>
              <span>{formatDateTime(s.changed_at)}</span>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
