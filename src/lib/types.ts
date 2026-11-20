import type { PanelPlan } from "@/lib/plans";

export type { PanelPlan } from "@/lib/plans";

export type PanelRole = "admin" | "reseller";

export type PanelUserDns = {
  id: number;
  title: string;
  partner_code: string | null;
};

export type PanelUser = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  telegram: string | null;
  role: PanelRole;
  status: boolean;
  expires_at: string | null;
  created_at: string;
  plan: PanelPlan;
  active_devices?: number;
  dns_servers?: PanelUserDns[];
};

export type SessionUser = {
  id: number;
  role: PanelRole;
  email: string;
  name: string;
};

export type DnsServer = {
  id: number;
  title: string;
  dns_url: string;
  partner_code: string | null;
  status: boolean;
  expires_at: string | null;
  created_at: string;
  owner_id: number | null;
  limit_reached: boolean;
  panel_users?: Pick<PanelUser, "id" | "name" | "email" | "status" | "expires_at"> | null;
};

export type AppUser = {
  list_id: number | null;
  dns_id: number | null;
  mac_address: string;
  display_mac: string | null;
  device_key: string | null;
  username: string;
  password: string;
  playlist_name: string | null;
  playlist_type: string | null;
  m3u_url: string | null;
  epg_url: string | null;
  parental_pin: string;
  expires_at: string | null;
  is_activated: boolean;
  created_at: string;
};

export type AppUserWithDns = AppUser & {
  dns_servers: Pick<DnsServer, "id" | "title" | "partner_code" | "status" | "expires_at"> | null;
};

export type DnsSummary = {
  id: number;
  title: string;
  partner_code: string | null;
  status: boolean;
  effectiveActive: boolean;
  expires_at: string | null;
  ownerName: string | null;
  lists: number;
  devices: number;
};

export type DashboardStats = {
  devices: number;
  lists: number;
  dnsTotal: number;
  dnsActive: number;
  resellers: number;
  plan: PanelPlan | null;
  planActive: number;
  topDns: DnsSummary | null;
  dns: DnsSummary[];
  recent: AppUserWithDns[];
};

export type Database = {
  public: {
    Tables: {
      panel_users: {
        Row: PanelUser & { password_hash: string };
        Insert: Omit<PanelUser, "id" | "created_at" | "active_devices" | "dns_servers"> & {
          password_hash: string;
          role?: PanelRole;
          status?: boolean;
          plan?: PanelPlan;
        };
        Update: Partial<Omit<PanelUser, "id" | "created_at" | "active_devices" | "dns_servers">> & {
          password_hash?: string;
        };
        Relationships: [];
      };
      dns_servers: {
        Row: DnsServer;
        Insert: Omit<DnsServer, "id" | "partner_code" | "created_at" | "panel_users" | "limit_reached"> & {
          partner_code?: string;
          owner_id?: number | null;
          limit_reached?: boolean;
        };
        Update: Partial<Omit<DnsServer, "id" | "created_at" | "panel_users">>;
        Relationships: [
          {
            foreignKeyName: "dns_servers_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "panel_users";
            referencedColumns: ["id"];
          },
        ];
      };
      device_macs: {
        Row: {
          mac_address: string;
          parental_pin: string;
          expires_at: string | null;
          is_activated: boolean;
          created_at: string;
          device_key: string | null;
        };
        Insert: {
          mac_address: string;
          parental_pin?: string;
          expires_at?: string | null;
          is_activated?: boolean;
          device_key?: string | null;
        };
        Update: {
          mac_address?: string;
          parental_pin?: string;
          expires_at?: string | null;
          is_activated?: boolean;
          device_key?: string | null;
        };
        Relationships: [];
      };
      roku_devices: {
        Row: {
          storage_key: string;
          display_mac: string;
          created_at: string;
          device_model: string | null;
          app_version: string | null;
        };
        Insert: {
          storage_key: string;
          display_mac: string;
          device_model?: string | null;
          app_version?: string | null;
        };
        Update: {
          storage_key?: string;
          display_mac?: string;
          device_model?: string | null;
          app_version?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "roku_devices_storage_key_fkey";
            columns: ["storage_key"];
            isOneToOne: true;
            referencedRelation: "device_macs";
            referencedColumns: ["mac_address"];
          },
        ];
      };
      lists: {
        Row: {
          id: number;
          mac_address: string;
          dns_id: number | null;
          username: string;
          password: string;
          playlist_name: string | null;
          playlist_type: string | null;
          m3u_url: string | null;
          epg_url: string | null;
          protect_pin: string | null;
          created_at: string;
        };
        Insert: {
          mac_address: string;
          dns_id?: number | null;
          username?: string;
          password?: string;
          playlist_name?: string | null;
          playlist_type?: string | null;
          m3u_url?: string | null;
          epg_url?: string | null;
          protect_pin?: string | null;
        };
        Update: {
          mac_address?: string;
          dns_id?: number | null;
          username?: string;
          password?: string;
          playlist_name?: string | null;
          playlist_type?: string | null;
          m3u_url?: string | null;
          epg_url?: string | null;
          protect_pin?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "lists_mac_address_fkey";
            columns: ["mac_address"];
            isOneToOne: false;
            referencedRelation: "device_macs";
            referencedColumns: ["mac_address"];
          },
          {
            foreignKeyName: "lists_dns_id_fkey";
            columns: ["dns_id"];
            isOneToOne: false;
            referencedRelation: "dns_servers";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      partner_code_active_count: { Args: { p_code: string }; Returns: number };
      partner_code_limit_reached: { Args: { p_code: string }; Returns: boolean };
      partner_code_can_accept_device: { Args: { p_code: string; p_mac: string }; Returns: boolean };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

/** Resultado padrão das Server Actions consumidas pelos formulários do painel. */
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };
