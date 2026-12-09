export type Role = "admin" | "tl" | "agent" | "manager" | "company_user";

export type UserRow = {
  id: number;
  username: string;
  email: string;
  role: Role;
  status: string;
  phone_number: string;
  team_lead: number | null;
  team_lead_username: string | null;
};

export type ClientStatus = "first_time" | "follow_up" | "existing_client";

export type ChatRow = {
  id: number;
  lead: {
    id: number;
    name: string;
    company_name: string;
    email: string;
    phone_number: string;
    client_status: ClientStatus;
    tags: { id: number; name: string }[];
    created_at: string;
  };
  assigned_user: number | null;
  assigned_user_username: string | null;
  status: string;
  last_message_at: string | null;
  last_message_body: string;
  has_unread: boolean;
  unread_count: number;
};

export type Message = {
  id: number;
  chat: number;
  direction: "in" | "out";
  body: string;
  media_url: string;
  delivery_status: string;
  sent_at: string;
};

export type ChatDetail = ChatRow & { messages: Message[] };

export type WhatsAppGroup = {
  id: number;
  whatsapp_number: number;
  whatsapp_number_name: string;
  wa_group_id: string | null;
  subject: string;
  description: string;
  invite_link: string;
  join_approval_mode: "auto_approve" | "approval_required";
  created_by: number | null;
  created_by_username: string | null;
  is_active: boolean;
  created_at: string;
};

export type GroupMessage = {
  id: number;
  group: number;
  sender: number | null;
  sender_username: string | null;
  body: string;
  media_url: string;
  wa_message_id: string;
  delivery_status: string;
  sent_at: string;
};

export type Violation = {
  id: number;
  user: number;
  username: string;
  action: "copy" | "right_click";
  path: string;
  created_at: string;
};
