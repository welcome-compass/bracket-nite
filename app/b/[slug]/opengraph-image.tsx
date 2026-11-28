import { pictures, png, preview, previewEntries } from "@/lib/cards";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
export const alt = "A Bracket Nite scorecard";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture chat apps show when a bracket link is pasted. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const row = await store().find((await params).slug);
  const t = row && row.data.status !== "draft" ? row.data : null;
  if (!t) return png(preview({ title: "Bracket Nite", mode: "group", watch: false, status: "draft", entries: [], order: [], matches: [] }), size.width, size.height);
  return png(preview(t, await pictures(t, previewEntries(t))), size.width, size.height);
}
