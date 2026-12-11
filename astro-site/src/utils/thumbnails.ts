import sharp from "sharp";
import { join } from "node:path";

// Keep the original public URLs for full-size illustrations in articles.
export async function thumbnailInfo(src: string) {
  const path = join(process.cwd(), "public", src);
  const { width, height } = await sharp(path).metadata();
  const widths = [400, 800, 1200].filter((size) => size < width);
  widths.push(Math.min(width, 1200));
  const variants = widths.map((size) => ({
    size,
    name: `${src.slice(1)}-${size}`,
  }));
  return { path, width, height, variants };
}
