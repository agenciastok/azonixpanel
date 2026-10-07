export type DnsServer = {
  id: number;
  title: string;
  dns_url: string;
  partner_code: string | null;
  status: boolean;
  expires_at: string | null;
  created_at: string;
};

export type AppUser = {
  list_id: number | null;
  dns_id: number | null;
  mac_address: string;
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

export type Database = {
  public: {
    Tables: {
      dns_servers: {
        Row: DnsServer;
        Insert: Omit<DnsServer, "id" | "partner_code" | "created_at"> & {
          partner_code?: string;
        };
        Update: Partial<Omit<DnsServer, "id" | "created_at">>;
        Relationships: [];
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
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

/** Resultado padrão das Server Actions consumidas pelos formulários do painel. */
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };
