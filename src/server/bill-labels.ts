export type BillKind = "bill" | "emi" | "subscription" | "rent" | "other";
export const kindText = (b: { direction: "out" | "in"; kind: BillKind }) => (b.direction === "in" ? "Money coming in" : BILL_KIND_LABEL[b.kind]);
export const BILL_KIND_LABEL: Record<BillKind, string> = { bill: "Bill", emi: "EMI or loan payment", subscription: "Subscription", rent: "Rent", other: "Other" };
