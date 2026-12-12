import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const categoryEnum = z.enum(["academy", "general", "gnn", "llm", "ml", "mlops", "software"]);

const posts = defineCollection({
  loader: glob({ base: "./src/content/posts", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    categories: z.array(categoryEnum).default(["ml"]),
    image: z.string().optional(),
    mediumUrl: z.string().url().optional(),
  }),
});

const notes = defineCollection({
  loader: glob({ base: "./src/content/notes", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    categories: z.array(categoryEnum).default(["ml"]),
  }),
});

const talks = defineCollection({
  loader: glob({ base: "./src/content/talks", pattern: "**/*.{yaml,yml,json}" }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    venue: z.string(),
    description: z.string(),
    image: z.string(),
    href: z.string().url(),
  }),
});

const videos = defineCollection({
  loader: glob({ base: "./src/content/videos", pattern: "**/*.{yaml,yml,json}" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    kind: z.enum(["playlist", "video"]).default("playlist"),
    playlistId: z.string().optional(),
    videoId: z.string().optional(),
    href: z.string().url(),
    thumbnail: z.string().url(),
  }),
});

const games = defineCollection({
  loader: glob({ base: "./src/content/games", pattern: "**/*.yaml" }),
  schema: z.object({
    title: z.string(),
    released: z.coerce.date(),
    engine: z.string(),
    platform: z.string(),
    description: z.string(),
    href: z.string().url(),
    playLabel: z.string(),
    screenshots: z.array(z.object({
      image: z.string(),
      alt: z.string(),
    })).default([]),
  }),
});

const publications = defineCollection({
  loader: glob({ base: "./src/content/publications", pattern: "**/*.{yaml,yml,json}" }),
  schema: z.object({
    title: z.string(),
    authors: z.array(z.object({
      given: z.string(),
      family: z.string(),
      highlight: z.boolean().optional(),
    })).min(1),
    year: z.number().int(),
    key: z.string(),
    doi: z.string(),
    pages: z.string(),
    summary: z.string(),
  }).and(z.discriminatedUnion("type", [
    z.object({
      type: z.literal("article"),
      journal: z.string(),
      volume: z.number().int(),
      issue: z.number().int(),
    }),
    z.object({
      type: z.literal("inproceedings"),
      booktitle: z.string(),
      publisher: z.string(),
      location: z.string(),
    }),
  ])),
});

export const collections = { posts, notes, talks, videos, publications, games };
