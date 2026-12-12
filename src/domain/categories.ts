export type Tier = "essential" | "important" | "optional" | "future" | "income";
export interface DefaultCategory { key: string; name: string; emoji: string; tier: Tier }

export const TIER_LABEL: Record<Tier, string> = {
  essential: "Essential", important: "Important", optional: "Nice to have", future: "For the future", income: "Income",
};

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { key: "groceries", name: "Groceries", emoji: "🛒", tier: "essential" },
  { key: "rent", name: "Rent or home loan", emoji: "🏠", tier: "essential" },
  { key: "utilities", name: "Utilities", emoji: "💡", tier: "essential" },
  { key: "transport", name: "Transport", emoji: "🚌", tier: "essential" },
  { key: "health", name: "Health", emoji: "🩺", tier: "essential" },
  { key: "school", name: "School and learning", emoji: "📚", tier: "important" },
  { key: "insurance", name: "Insurance", emoji: "🛡️", tier: "important" },
  { key: "phone", name: "Phone and internet", emoji: "📶", tier: "important" },
  { key: "dining", name: "Eating out", emoji: "🍜", tier: "optional" },
  { key: "fun", name: "Fun and hobbies", emoji: "🎈", tier: "optional" },
  { key: "shopping", name: "Shopping", emoji: "🛍️", tier: "optional" },
  { key: "travel", name: "Travel", emoji: "🧳", tier: "optional" },
  { key: "gifts", name: "Gifts and giving", emoji: "🎁", tier: "optional" },
  { key: "savings", name: "Saving for goals", emoji: "🌱", tier: "future" },
  { key: "salary", name: "Salary", emoji: "💼", tier: "income" },
  { key: "business", name: "Business or freelance", emoji: "🧰", tier: "income" },
  { key: "interest", name: "Interest and dividends", emoji: "🏦", tier: "income" },
  { key: "otherincome", name: "Other income", emoji: "✨", tier: "income" },
];
