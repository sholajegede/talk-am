import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

const place = {
  country: v.optional(v.string()),
  region: v.optional(v.string()),
  city: v.optional(v.string()),
  device: v.optional(v.string()),
  browser: v.optional(v.string()),
  os: v.optional(v.string()),
};

export default defineSchema({
  visitors: defineTable({
    visitorId: v.string(),
    firstSeen: v.number(),
    lastSeen: v.number(),
    sessions: v.number(),
    firstReferrer: v.optional(v.string()),
    ...place,
  }).index('by_visitorId', ['visitorId']),

  sessions: defineTable({
    sessionId: v.string(),
    visitorId: v.string(),
    startedAt: v.number(),
    lastAt: v.number(),
    entryPath: v.string(),
    exitPath: v.string(),
    referrer: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    language: v.optional(v.string()),
    screen: v.optional(v.string()),
    returning: v.boolean(),
    pageviews: v.number(),
    clicks: v.number(),
    ...place,
  })
    .index('by_sessionId', ['sessionId'])
    .index('by_startedAt', ['startedAt'])
    .index('by_lastAt', ['lastAt']),

  events: defineTable({
    sessionId: v.string(),
    visitorId: v.string(),
    type: v.string(),
    path: v.string(),
    label: v.optional(v.string()),
    href: v.optional(v.string()),
    value: v.optional(v.number()),
    at: v.number(),
  })
    .index('by_at', ['at'])
    .index('by_session', ['sessionId', 'at']),

  /** Every download that went through the site, recorded before sending the person to the file. */
  downloads: defineTable({
    platform: v.string(),
    at: v.number(),
    referrer: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    ...place,
  }).index('by_at', ['at']),

  /** Every try of the free demo, recorded by the server, with what was said and what came back. */
  demoUses: defineTable({
    at: v.number(),
    visitorId: v.optional(v.string()),
    sessionId: v.optional(v.string()),
    writeIn: v.string(),
    /** written, nothing-heard, too-long, limited or failed. */
    outcome: v.string(),
    languages: v.optional(v.array(v.string())),
    heard: v.optional(v.string()),
    text: v.optional(v.string()),
    seconds: v.optional(v.number()),
    tookMs: v.optional(v.number()),
    error: v.optional(v.string()),
    ...place,
  }).index('by_at', ['at']),
});
