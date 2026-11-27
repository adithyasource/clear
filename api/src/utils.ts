export type envBindings = {
  AUTH_TOKEN: string;
  RUNNING_ENV: "development" | "production";
};

const API = "https://www.steamgriddb.com/api/v2";

type RawAsset = {
  thumb?: unknown;
  url?: unknown;
};

type AssetsResponse = {
  data?: RawAsset[];
};

export async function apiFetch<T>(path: string, token?: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : undefined,
  });

  if (!res.ok) {
    throw new Error(`request failed: ${res.status}`);
  }

  return (await res.json()) as T;
}

const ASSET_HOSTS = ["cdn.steamgriddb.com", "cdn2.steamgriddb.com"];

export function safeUrl(value: unknown) {
  if (typeof value !== "string") return undefined;

  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:") return undefined;
    if (!ASSET_HOSTS.includes(parsed.hostname)) return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

type Asset = {
  thumb?: string;
  url: string;
};

export async function getAssets(
  id: string,
  type: "grids" | "heroes" | "logos" | "icons",
  token?: string,
): Promise<Asset[]> {
  const data = await apiFetch<AssetsResponse>(`/${type}/game/${encodeURIComponent(id)}`, token);

  return (data.data ?? []).flatMap((item) => {
    const url = safeUrl(item?.url);
    return url ? [{ thumb: safeUrl(item?.thumb), url }] : [];
  });
}
