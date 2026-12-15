const P: Record<string, string> = {
  calendar: "M5 6h14v14H5zM5 10.5h14M9 4v4M15 4v4",
  home: "M3 11.5 12 4l9 7.5M5.5 10v9.5h4.5v-5.5h4v5.5h4.5V10",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  plus: "M12 5v14M5 12h14",
  bank: "M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
  users: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.7a3.5 3.5 0 0 1 0 6.6",
  shield: "M12 3 5 6v5.5c0 4.2 2.8 7.4 7 9.5 4.2-2.1 7-5.3 7-9.5V6l-7-3ZM9 12l2.2 2.2L15.5 10",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
  alert: "M12 4 3 19.5h18L12 4ZM12 10v4.5M12 17.2h.01",
  check: "M5 12.5 10 17.5 19 7",
  arrowL: "M15 5 8 12l7 7",
  arrowR: "M9 5l7 7-7 7",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10 11v6M14 11v6",
  swap: "M7 7h12l-3-3M17 17H5l3 3",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5.5l3.5 2",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z",
  logout: "M10 5H5v14h5M15 8l4 4-4 4M19 12H9",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z",
  pencil: "M4 20l4-1 11-11-3-3L5 16l-1 4Z",
  chart: "M4 19V5M4 19h16M8 15v-4M12 15V8M16 15v-6",
  book: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4ZM5 17a3 3 0 0 1 3-3h10",
  bell: "M6 17v-6a6 6 0 1 1 12 0v6l1.5 2h-15L6 17ZM10 21h4",
  sliders: "M5 7h9M18 7h1M5 17h1M10 17h9M14 5v4M8 15v4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  chat: "M5 5h14v10H10l-4 4v-4H5V5Z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1",
};
export type IconName = keyof typeof P;
export function Icon({ name, size = 22, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={P[name]} />
    </svg>
  );
}
