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
  id: number;
  dns_id: number | null;
  mac_address: string;
  username: string;
  password: string;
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
      app_users: {
        Row: AppUser;
        Insert: Omit<AppUser, "id" | "created_at" | "parental_pin" | "is_activated" | "expires_at"> & {
          parental_pin?: string;
          is_activated?: boolean;
          expires_at?: string | null;
        };
        Update: Partial<Omit<AppUser, "id" | "created_at">>;
        Relationships: [
          {
            foreignKeyName: "app_users_dns_id_fkey";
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
