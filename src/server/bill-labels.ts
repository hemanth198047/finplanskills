export type BillKind = "bill" | "emi" | "subscription" | "rent" | "other";
export const BILL_KIND_LABEL: Record<BillKind, string> = { bill: "Bill", emi: "EMI or loan payment", subscription: "Subscription", rent: "Rent", other: "Other" };
