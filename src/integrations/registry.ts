import { sandboxProvider } from "./sandbox.ts";
import type { ProviderAdapter, UnavailableProvider } from "./types.ts";

const ADAPTERS: Record<string, ProviderAdapter> = { [sandboxProvider.id]: sandboxProvider };
export const getAdapter = (id: string): ProviderAdapter | null => ADAPTERS[id] ?? null;
export const availableProviders = () => Object.values(ADAPTERS);

/**
 * Real providers are listed honestly as not available. No adapter exists for them: adding one needs a regulated partner,
 * provider credentials and approval, none of which this project has. See docs/01-provider-research.md.
 */
export const unavailableProviders: UnavailableProvider[] = [
  { id: "aa-india", label: "India Account Aggregator", reason: "Needs a regulated partner and provider approval. Not connected yet. Uploading a statement file works today." },
];
