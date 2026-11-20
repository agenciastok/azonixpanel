"use server";

import { revalidatePath } from "next/cache";

import { getSession, isAdmin } from "@/lib/auth";
import { resolvePanelMac } from "@/lib/roku-store";
import { supabaseAdmin } from "@/lib/supabase";
import type { ActionResult } from "@/lib/types";
import { appUserSchema, firstIssue } from "@/lib/validation";

const DUPLICATE = "23505";

async function guard(): Promise<ActionResult | null> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Sessão expirada. Faça login novamente." };
  if (!isAdmin(session)) return { ok: false, error: "Somente o administrador pode alterar dispositivos." };
  return null;
}

function describe(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === DUPLICATE) {
    return "Este endereço MAC já está cadastrado.";
  }
  return `${fallback}: ${error.message}`;
}

async function ensureMac(
  mac: string,
  fields: {
    parental_pin: string;
    expires_at: string | null;
    is_activated: boolean;
    device_key: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = supabaseAdmin();
  const existing = await supabase.from("device_macs").select("mac_address").eq("mac_address", mac).maybeSingle();
  if (existing.error) {
    return { ok: false, error: describe(existing.error, "Não foi possível registrar o MAC") };
  }

  const payload = {
    mac_address: mac,
    parental_pin: fields.parental_pin,
    expires_at: fields.expires_at,
    is_activated: fields.is_activated,
    device_key: fields.device_key,
  };

  if (!existing.data) {
    const inserted = await supabase.from("device_macs").insert(payload);
    if (inserted.error && inserted.error.code !== DUPLICATE) {
      return { ok: false, error: describe(inserted.error, "Não foi possível registrar o MAC") };
    }
    return { ok: true };
  }

  const updated = await supabase.from("device_macs").update(payload).eq("mac_address", mac);
  if (updated.error) {
    return { ok: false, error: describe(updated.error, "Não foi possível atualizar o MAC") };
  }
  return { ok: true };
}

function listPayload(data: {
  mac_address: string;
  dns_id: number | null;
  username: string;
  password: string;
  playlist_name: string | null;
  playlist_type: string | null;
  m3u_url: string | null;
  epg_url: string | null;
}) {
  return {
    mac_address: data.mac_address,
    dns_id: data.dns_id,
    username: data.username,
    password: data.password,
    playlist_name: data.playlist_name,
    playlist_type: data.playlist_type,
    m3u_url: data.m3u_url,
    epg_url: data.epg_url,
  };
}

export async function createAppUser(input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const parsed = appUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const data = { ...parsed.data, mac_address: await resolvePanelMac(parsed.data.mac_address) };
  const mac = await ensureMac(data.mac_address, data);
  if (!mac.ok) return mac;

  const list = await supabaseAdmin().from("lists").insert(listPayload(data));
  if (list.error) {
    if (list.error.code === DUPLICATE) {
      return { ok: false, error: "Esta lista já está cadastrada neste MAC." };
    }
    return { ok: false, error: describe(list.error, "Não foi possível cadastrar a lista") };
  }

  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function updateAppUser(
  macAddress: string,
  input: unknown,
  listId: number | null,
): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const parsed = appUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const data = { ...parsed.data, mac_address: await resolvePanelMac(parsed.data.mac_address) };
  const supabase = supabaseAdmin();
  const updated = await supabase
    .from("device_macs")
    .update({
      mac_address: data.mac_address,
      parental_pin: data.parental_pin,
      expires_at: data.expires_at,
      is_activated: data.is_activated,
      device_key: data.device_key,
    })
    .eq("mac_address", macAddress)
    .select("mac_address");
  if (updated.error) {
    return { ok: false, error: describe(updated.error, "Não foi possível atualizar o usuário") };
  }
  if ((updated.data ?? []).length === 0) {
    return { ok: false, error: "Dispositivo não encontrado." };
  }

  if (listId != null) {
    const list = await supabase.from("lists").update(listPayload(data)).eq("id", listId);
    if (list.error) {
      if (list.error.code === DUPLICATE) {
        return { ok: false, error: "Esta lista já está cadastrada neste MAC." };
      }
      return { ok: false, error: describe(list.error, "Não foi possível atualizar a lista") };
    }
  } else {
    const list = await supabase.from("lists").insert(listPayload(data));
    if (list.error) {
      if (list.error.code === DUPLICATE) {
        return { ok: false, error: "Esta lista já está cadastrada neste MAC." };
      }
      return { ok: false, error: describe(list.error, "Não foi possível cadastrar a lista") };
    }
  }

  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function deleteAppUser(macAddress: string, listId: number | null): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const supabase = supabaseAdmin();
  if (listId != null) {
    const { error } = await supabase.from("lists").delete().eq("id", listId).eq("mac_address", macAddress);
    if (error) return { ok: false, error: `Não foi possível deletar a lista: ${error.message}` };
  } else {
    const { error } = await supabase.from("device_macs").delete().eq("mac_address", macAddress);
    if (error) return { ok: false, error: `Não foi possível deletar o usuário: ${error.message}` };
  }

  revalidatePath("/dashboard/users");
  return { ok: true };
}
