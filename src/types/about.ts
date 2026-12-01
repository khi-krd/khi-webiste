import { z } from "zod";
import { lenientArray } from "@/types/lenient";

export const AboutContentSchema = z.object({
	title: z.string().nullish(),
	subtitle: z.string().nullish(),
	metaDescription: z.string().nullish(),
	body: z.string().nullish(),
	/** About page designer document — shown instead of the old sections while `richPublished`. */
	richBody: z.string().nullish(),
});

export const AboutStatSchema = z.object({
	labelCkb: z.string().nullish(),
	labelKmr: z.string().nullish(),
	value: z.string().nullish(),
});

export const AboutSchema = z.object({
	id: z.number(),
	slugCkb: z.string().nullish(),
	slugKmr: z.string().nullish(),
	ckbContent: AboutContentSchema.nullish(),
	kmrContent: AboutContentSchema.nullish(),
	founderNameCkb: z.string().nullish(),
	founderNameKmr: z.string().nullish(),
	founderBioCkb: z.string().nullish(),
	founderBioKmr: z.string().nullish(),
	founderImageUrl: z.string().nullish(),
	heroVideoUrl: z.string().nullish(),
	heroPosterUrl: z.string().nullish(),
	active: z.boolean().optional(),
	// Leads /about — not the homepage hero. `featureImageUrl` becomes the About
	// hero image, the only picture that section has ever had a source for.
	featured: z.boolean().optional(),
	featuredOrder: z.number().nullish(),
	featureImageUrl: z.string().nullish(),
	stats: lenientArray(AboutStatSchema, "about stat"),
	richPublished: z.boolean().nullish(),
	createdAt: z.string().nullish(),
	updatedAt: z.string().nullish(),
});

export const AboutListSchema = lenientArray(AboutSchema, "about page");

export const AboutPageSchema = z.object({
	content: lenientArray(AboutSchema, "about page"),
	totalElements: z.number(),
	totalPages: z.number(),
	number: z.number().optional(),
	size: z.number().optional(),
	empty: z.boolean().optional(),
});

export type About = z.infer<typeof AboutSchema>;
export type AboutPage = z.infer<typeof AboutPageSchema>;
export type AboutContent = z.infer<typeof AboutContentSchema>;
export type AboutStat = z.infer<typeof AboutStatSchema>;
