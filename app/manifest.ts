import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Life Sprint · 刻意精进",
    short_name: "Life Sprint",
    description: "把每日经历转化为个人经验、模式与原则。",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f6f2",
    theme_color: "#176b52",
    orientation: "portrait",
  };
}
