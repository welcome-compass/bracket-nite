import { png, preview } from "@/lib/cards";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
export const alt = "A Bracket Nite scorecard";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture chat apps show when a bracket link is pasted. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const row = await store().find((await params).slug);
  const t = row && row.data.status !== "draft" ? row.data : null;
  return png(preview(t ?? { title: "Bracket Nite", mode: "group", watch: false, status: "draft", entries: [], order: [], matches: [] }), size.width, size.height);
}
