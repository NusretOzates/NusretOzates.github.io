import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import sharp from "sharp";
import { thumbnailInfo } from "../../utils/thumbnails";

export async function getStaticPaths() {
  const sources = new Set([
    ...(await getCollection("talks")).map(({ data }) => `/${data.image}`),
    ...(await getCollection("posts")).flatMap(({ id, data }) =>
      data.image ? [`/posts/${id}/${data.image}`] : []),
  ]);
  const images = await Promise.all(Array.from(sources, thumbnailInfo));
  return images.flatMap(({ path, variants }) =>
    variants.map(({ size, name }) => ({
      params: { image: name },
      props: { path, size },
    })),
  );
}

export const GET: APIRoute = async ({ props }) => {
  const data = await sharp(props.path).autoOrient().resize(props.size).webp({ quality: 80 }).toBuffer();
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/webp" } });
};
