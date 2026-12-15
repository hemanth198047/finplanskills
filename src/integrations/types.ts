/** The one interface every data source implements. The rest of the app never knows which provider is behind it. */
export type DataType = "accounts" | "balances" | "transactions";

export interface ProviderAccount { externalId: string; name: string; kind: "bank" | "card"; currency: string; balanceMinor: number; balanceAsOf: string }
export interface ProviderTxn {
  externalId: string; accountExternalId: string; date: string; amountMinor: number; description: string; pending: boolean;
  /** Set when this posted record replaces an earlier pending one. */
  replacesExternalId?: string;
}
export interface Institution { id: string; name: string }

export interface ProviderAdapter {
  readonly id: string;
  readonly label: string;
  /** true = fake data, always labelled "simulated" in the UI */
  readonly simulated: boolean;
  capabilities(): { dataTypes: DataType[]; institutions: Institution[]; maxDurationDays: number };
  /** Starts a data-sharing agreement. Returns an opaque token (kept encrypted by the caller) and the accounts shared. */
  connect(input: { institutionId: string; durationDays: number; today: string }): Promise<{ token: string; accounts: ProviderAccount[] }>;
  listAccounts(token: string, today: string): Promise<ProviderAccount[]>;
  fetchTransactions(token: string, since: string, today: string): Promise<ProviderTxn[]>;
  /** Ends the agreement at the provider. */
  revoke(token: string): Promise<void>;
}

/** Listed in the UI but not connectable. Used for real providers that need credentials or a licence we do not have. */
export interface UnavailableProvider { id: string; label: string; reason: string }
