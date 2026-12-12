export type Role = "owner" | "adult" | "teen" | "child" | "dependent";
export type SharingStyle = "shared" | "partly_shared" | "mostly_separate" | "shared_goals_private_accounts";
export type AccountKind = "cash" | "bank" | "card" | "deposit" | "loan" | "investment" | "asset" | "other";
export type Visibility = "private" | "totals_only" | "selected_details" | "shared_details";
export type AccessLevel = "none" | "totals" | "details" | "edit" | "owner";
export type TxKind = "income" | "expense" | "transfer" | "refund" | "lend" | "borrow" | "repay";
/** Where a value came from. Shown as a badge wherever the value appears. */
export type Provenance = "imported" | "user_entered" | "inferred" | "estimated";
export type Verification = "confirmed" | "unconfirmed";
export type Scope = "shared" | "personal";

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", adult: "Adult", teen: "Teenager", child: "Child", dependent: "Dependent" };
export const KIND_LABEL: Record<AccountKind, string> = {
  cash: "Cash", bank: "Bank account", card: "Credit card", deposit: "Deposit", loan: "Loan", investment: "Investment", asset: "Other asset", other: "Other",
};
export const VISIBILITY_LABEL: Record<Visibility, { title: string; help: string }> = {
  private: { title: "Only me", help: "Nobody else in the household can see this account or include it in their totals." },
  totals_only: { title: "Totals only", help: "Others see this account's balance and amounts only as part of household totals. No names, no transactions." },
  selected_details: { title: "Selected people", help: "Only the people you pick see the details. Everyone else sees totals only." },
  shared_details: { title: "Whole household", help: "Every member allowed by their role sees the account and its transactions." },
};
export const PROVENANCE_LABEL: Record<Provenance, string> = {
  imported: "Imported", user_entered: "Entered by you", inferred: "Worked out from your data", estimated: "Estimate",
};
export const LIABILITY_KINDS: AccountKind[] = ["card", "loan"];
