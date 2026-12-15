import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hearth", short_name: "Hearth", description: "Household money, planned together.",
    start_url: "/dashboard", scope: "/", display: "standalone", background_color: "#f6f4ff", theme_color: "#1b1b4b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Quick add", url: "/quick" }],
  };
}
