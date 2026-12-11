export interface PostMeta {
  wordCount: number;
  readingTime: number;
  excerpt: string;
}

export function extractPostMeta(body: string | undefined, description?: string): PostMeta {
  const raw = body ?? "";

  // Strip fenced code blocks before counting/excerpting
  const noCode = raw.replace(/```[\s\S]*?```/g, " ");
  const plainForCount = noCode
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_`~]/g, " ");

  const words = plainForCount.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 220));

  const curatedExcerpt = description?.trim();
  if (curatedExcerpt) {
    return { wordCount, readingTime, excerpt: curatedExcerpt };
  }

  // Extract first meaningful prose paragraph (skip images, short Source captions, headings, blockquotes)
  const blocks = noCode
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  let excerpt = "";
  for (const block of blocks) {
    if (
      block.startsWith("!") ||
      block.startsWith("#") ||
      block.startsWith(">") ||
      block.startsWith("<") ||
      block.startsWith("|") ||
      /^(?:source|image|figure(?:\s+\d+)?|disclaimer)\s*:/i.test(block) ||
      /^(?:photo|image|illustration)\s+(?:by|from)\b/i.test(block) ||
      /^\[[^\]]+\]\(\S+\)$/.test(block)
    ) {
      continue;
    }

    const cleaned = block
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (cleaned.length >= 48) {
      excerpt = cleaned;
      break;
    }
  }

  if (excerpt.length > 185) {
    excerpt = excerpt.slice(0, 182).replace(/\s+\S*$/, "") + "…";
  }

  return { wordCount, readingTime, excerpt };
}
