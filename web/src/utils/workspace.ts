/**
 * Picks the active workspace from the ones the user belongs to.
 * Order of preference: the locally stored id, the id saved on the user row, the first
 * workspace (personal first). Ids that are no longer in the list (deleted workspace,
 * removed membership) are skipped.
 */
export function resolveActiveWorkspaceId(
  workspaceIds: string[],
  storedId: string | null,
  profileId: string | null | undefined,
): string | null {
  if (storedId && workspaceIds.includes(storedId)) return storedId;
  if (profileId && workspaceIds.includes(profileId)) return profileId;
  return workspaceIds[0] ?? null;
}

export const DEFAULT_HOME_CURRENCY = 'IDR';

/** Currencies offered for a workspace's home currency (same list as mobile). */
export const HOME_CURRENCIES = ['IDR', 'USD', 'EUR', 'SGD', 'MYR', 'JPY', 'AUD', 'GBP'] as const;

export interface CurrencyOption {
  value: string;
  label: string;
}

function currencyLabel(code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'currency' }).of(code);
    return name && name !== code ? `${code} - ${name}` : code;
  } catch {
    return code;
  }
}

/**
 * Options for the home-currency select. A workspace whose current currency is not in the
 * standard list keeps that currency as the first option so editing never silently changes it.
 */
export function getHomeCurrencyOptions(current?: string | null, locale = 'en'): CurrencyOption[] {
  const codes: string[] = [...HOME_CURRENCIES];
  if (current && !codes.includes(current)) codes.unshift(current);
  return codes.map((code) => ({ value: code, label: currencyLabel(code, locale) }));
}

/**
 * Where to go after leaving or deleting `removedId`: the personal workspace, else any other.
 * Null when nothing is left.
 */
export function pickFallbackWorkspaceId(
  workspaces: readonly { id: string; is_personal: boolean }[],
  removedId: string,
): string | null {
  const rest = workspaces.filter((workspace) => workspace.id !== removedId);
  return (rest.find((workspace) => workspace.is_personal) ?? rest[0])?.id ?? null;
}
