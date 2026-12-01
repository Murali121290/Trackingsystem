import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface DashboardStats {
  total_tickets: number;
  new_tickets: number;
  unassigned_tickets: number;
  pending_tickets: number;
  in_progress_tickets: number;
  resolved_tickets: number;
  replied_tickets: number;
  assigned_to_me_tickets?: number;
}

export interface TicketItem {
  id: number;
  ticket_id: string;
  sender_name?: string;
  sender_email: string;
  subject: string;
  department?: string;
  priority: string;
  status: string;
  mailbox: string;
  assigned_to_id?: number;
  assigned_to_name?: string;
  created_at: string;
  updated_at: string;
  replied_at?: string;
}

export interface DeveloperItem {
  id: number;
  username: string;
  full_name: string;
  email?: string;
  role?: string;
  team?: string;
  active_ticket_count: number;
}

export interface MessageItem {
  id: number;
  direction: 'inbound' | 'outbound';
  sender_email?: string;
  recipient_email?: string;
  subject?: string;
  body_text?: string;
  body_html?: string;
  sent_at: string;
  is_internal_note: boolean;
  sent_by_name?: string;
}

export interface AttachmentItem {
  id: number;
  filename: string;
  content_type?: string;
  file_size?: number;
  file_path?: string;
}

export interface CommentItem {
  id: number;
  author_id: number;
  author_name?: string;
  comment: string;
  created_at: string;
}

export interface AssignmentItem {
  id: number;
  developer_id: number;
  developer_name?: string;
  assigned_by_name?: string;
  assigned_at: string;
  seen_at?: string;
  notes?: string;
  is_active: boolean;
}

export interface StatusHistoryItem {
  id: number;
  from_status?: string;
  to_status: string;
  changed_by_name?: string;
  changed_at: string;
  note?: string;
}

export interface TicketDetail {
  id: number;
  ticket_id: string;
  message_id?: string;
  sender_name?: string;
  sender_email: string;
  employee_id?: number;
  employee_full_name?: string;
  employee_role?: string;
  employee_team?: string;
  subject: string;
  body_text?: string;
  body_html?: string;
  department?: string;
  priority: string;
  status: string;
  mailbox: string;
  assigned_to_id?: number;
  assigned_to_name?: string;
  assigned_by_name?: string;
  assigned_at?: string;
  assignment_notes?: string;
  created_at: string;
  updated_at: string;
  replied_at?: string;
  resolved_at?: string;
  messages: MessageItem[];
  attachments: AttachmentItem[];
  comments: CommentItem[];
  assignments: AssignmentItem[];
  status_history: StatusHistoryItem[];
}

export const fetchDashboardStats = async (params?: {
  user_email?: string;
  user_role?: string;
  user_id?: number;
}): Promise<DashboardStats> => {
  const res = await api.get('/tickets/stats', { params });
  return res.data;
};

export const fetchTickets = async (params: {
  search?: string;
  status?: string;
  priority?: string;
  department?: string;
  assigned_to_id?: number;
  mailbox?: string;
  scope?: string;
  user_email?: string;
  user_role?: string;
  user_id?: number;
  page?: number;
  page_size?: number;
}) => {
  const res = await api.get('/tickets', { params });
  return res.data;
};

export const createTicket = async (data: {
  sender_name?: string;
  sender_email: string;
  subject: string;
  body_text: string;
  mailbox?: string;
  priority?: string;
  department?: string;
  attachments?: { filename: string; content_base64: string; content_type?: string }[];
}) => {
  const res = await api.post('/webhook/incoming-email', data);
  return res.data;
};

export const fetchTicketDetail = async (ticketId: string, viewerId?: number): Promise<TicketDetail> => {
  const res = await api.get(`/tickets/${ticketId}`, {
    params: viewerId ? { viewer_id: viewerId } : undefined,
  });
  return res.data;
};

export const fetchDevelopers = async (): Promise<DeveloperItem[]> => {
  const res = await api.get('/developers');
  return res.data;
};

export const assignTicket = async (ticketId: string, data: { developer_id: number; notes?: string }) => {
  const res = await api.post(`/tickets/${ticketId}/assign`, data);
  return res.data;
};

export const updateTicketStatus = async (ticketId: string, data: { status: string; reason?: string }) => {
  const res = await api.patch(`/tickets/${ticketId}/status`, data);
  return res.data;
};

export const addInternalComment = async (ticketId: string, data: { author_id: number; comment: string }) => {
  const res = await api.post(`/tickets/${ticketId}/comments`, data);
  return res.data;
};

export const sendTicketReply = async (ticketId: string, data: { body_text: string; body_html?: string }) => {
  const res = await api.post(`/tickets/${ticketId}/reply`, data);
  return res.data;
};

export const triggerMailboxPoll = async (mailbox: string = 'all') => {
  const res = await api.post(`/poll?mailbox=${mailbox}`);
  return res.data;
};

export const deleteTicket = async (
  ticketId: string,
  params: { user_role?: string; user_email?: string }
) => {
  const res = await api.delete(`/tickets/${ticketId}`, { params });
  return res.data;
};
