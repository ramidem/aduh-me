import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const notes = defineCollection({
	loader: glob({ base: './src/content/notes', pattern: '**/*.md' }),
	schema: z.object({
		title: z.string(),
		date: z.coerce.date(),
		updated: z.coerce.date().optional(),
		description: z.string(),
		category: z.string().optional(),
		pinned: z.boolean().default(false),
		draft: z.boolean().default(false),
	}),
});

export const collections = { notes };
