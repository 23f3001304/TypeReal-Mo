import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { validateRequest } from '../lib/auth.js';
import { BUILT_IN_THEMES, type ThemeTokens } from '../lib/builtin-themes.js';
import { sendCachedJson, sendNotModifiedIfFresh, weakEtag } from '../lib/http-cache.js';

// Hex color or rgb()/rgba() - keep flexible for future palettes.
const colorSchema = z.string().min(3).max(64);

const tokensSchema = z.object({
  bg:           colorSchema,
  surface:      colorSchema,
  surface2:     colorSchema,
  surface3:     colorSchema,
  fg:           colorSchema,
  fgMuted:      colorSchema,
  fgDim:        colorSchema,
  border:       colorSchema,
  borderStrong: colorSchema,
  accent:       colorSchema,
  success:      colorSchema,
  error:        colorSchema,
  warning:      colorSchema,
  opponent:     colorSchema,
  // `ghost` was added after launch. Older saved themes don't carry it,
  // so accept missing/empty and fill in the default-theme purple. The
  // POST handler injects the fallback before persisting.
  ghost:        colorSchema.optional(),
});

const GHOST_TOKEN_FALLBACK = '#a96bff';

const saveSchema = z.object({
  id:   z.string().cuid().optional(),
  name: z.string().min(1).max(64).trim(),
  tokens: tokensSchema,
  isPublic: z.boolean().optional(),
});

const importSchema = z.object({
  name: z.string().min(1).max(64).trim(),
});

const BUILT_IN_THEMES_RESPONSE = { themes: BUILT_IN_THEMES };
const BUILT_IN_THEMES_ETAG = weakEtag(BUILT_IN_THEMES_RESPONSE);

interface DbTheme {
  id: string;
  userId: string | null;
  name: string;
  slug: string | null;
  isPublic: boolean;
  isBuiltIn: boolean;
  tokens: string;
  createdAt: Date;
  updatedAt: Date;
}

function serialiseTheme(t: DbTheme) {
  let tokens: ThemeTokens | null = null;
  try {
    const parsed = JSON.parse(t.tokens) as Partial<ThemeTokens>;
    // Backfill `ghost` for themes saved before the token was introduced,
    // otherwise the editor renders an empty swatch and the next save 400s.
    tokens = { ...parsed, ghost: parsed.ghost ?? GHOST_TOKEN_FALLBACK } as ThemeTokens;
  } catch { /* ignore */ }
  return {
    id:        t.id,
    name:      t.name,
    slug:      t.slug,
    isPublic:  t.isPublic,
    isBuiltIn: t.isBuiltIn,
    tokens,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

function parseStoredTokens(tokens: string): ThemeTokens | null {
  try {
    const parsed = tokensSchema.safeParse(JSON.parse(tokens));
    if (!parsed.success) return null;
    return {
      ...parsed.data,
      ghost: parsed.data.ghost ?? GHOST_TOKEN_FALLBACK,
    } as ThemeTokens;
  } catch {
    return null;
  }
}

async function findThemeNameClash(userId: string, name: string, excludeId?: string) {
  return (prisma as any).theme.findFirst({
    where: {
      userId,
      name: { equals: name, mode: 'insensitive' },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
  });
}

function duplicateNameError(name: string) {
  return {
    error: `You already have a theme called "${name}". Pick a different name.`,
  };
}

export async function themesRoutes(app: FastifyInstance) {
  // --------------------------------------- GET /api/themes/builtin
  // Public catalog of the six house themes. No DB read.
  app.get('/builtin', async (req, reply) => sendCachedJson(
    req,
    reply,
    BUILT_IN_THEMES_RESPONSE,
    {
      etag: BUILT_IN_THEMES_ETAG,
      cacheControl: 'public, max-age=300, stale-while-revalidate=3600',
    },
  ));

  // --------------------------------------- GET /api/themes/me
  app.get('/me', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const where = { userId: user.id };
    const [count, latest] = await (prisma as any).$transaction([
      (prisma as any).theme.count({ where }),
      (prisma as any).theme.findFirst({
        where,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, updatedAt: true },
      }),
    ]);
    const etag = weakEtag([
      'themes/me',
      user.id,
      count,
      latest?.id ?? null,
      latest?.updatedAt?.toISOString() ?? null,
    ]);
    if (sendNotModifiedIfFresh(req, reply, etag, { vary: 'Cookie' })) {
      return reply;
    }

    const rows = await (prisma as any).theme.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });
    return sendCachedJson(
      req,
      reply,
      { themes: rows.map(serialiseTheme) },
      { etag, vary: 'Cookie' },
    );
  });

  // --------------------------------------- GET /api/themes/public/:id
  // Public read endpoint for shared theme URLs.
  app.get('/public/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const theme = await (prisma as any).theme.findFirst({
      where: { id, isPublic: true },
    });
    if (!theme) return reply.code(404).send({ error: 'Theme not found' });

    const etag = weakEtag(['themes/public', theme.id, theme.updatedAt.toISOString()]);
    return sendCachedJson(
      req,
      reply,
      { theme: serialiseTheme(theme) },
      {
        etag,
        cacheControl: 'no-store',
      },
    );
  });

  // --------------------------------------- POST /api/themes
  // Create or update one of the current user's themes. Pass `id` to update.
  app.post('/', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const parsed = saveSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid theme', issues: parsed.error.flatten() });
    }
    const { id, name, isPublic } = parsed.data;
    // Inject the ghost fallback so legacy clients that haven't been
    // updated yet still produce a complete tokens record on disk.
    const tokens: ThemeTokens = {
      ...parsed.data.tokens,
      ghost: parsed.data.tokens.ghost ?? GHOST_TOKEN_FALLBACK,
    };

    // Per-user name uniqueness. Case-insensitive compare so "Solar Dusk"
    // and "solar dusk" collide. When updating, the current row is excluded.
    const nameClash = await findThemeNameClash(user.id, name, id);
    if (nameClash) {
      return reply.code(409).send(duplicateNameError(name));
    }

    if (id) {
      const existing = await (prisma as any).theme.findUnique({ where: { id } });
      if (!existing || existing.userId !== user.id) {
        return reply.code(404).send({ error: 'Theme not found' });
      }
      const data: { name: string; tokens: string; isPublic?: boolean } = {
        name,
        tokens: JSON.stringify(tokens),
      };
      if (typeof isPublic === 'boolean') data.isPublic = isPublic;
      const updated = await (prisma as any).theme.update({
        where: { id },
        data,
      });
      return { theme: serialiseTheme(updated) };
    }

    const created = await (prisma as any).theme.create({
      data: {
        userId:    user.id,
        name,
        tokens:    JSON.stringify(tokens),
        isPublic:  isPublic ?? false,
        isBuiltIn: false,
      },
    });
    return { theme: serialiseTheme(created) };
  });

  // --------------------------------------- POST /api/themes/:id/import
  // Copy a public theme into the current user's private theme collection.
  app.post('/:id/import', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const { id } = req.params as { id: string };
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid theme name', issues: parsed.error.flatten() });
    }
    const { name } = parsed.data;

    const source = await (prisma as any).theme.findFirst({
      where: { id, isPublic: true },
    });
    if (!source) return reply.code(404).send({ error: 'Theme not found' });

    const nameClash = await findThemeNameClash(user.id, name);
    if (nameClash) {
      return reply.code(409).send(duplicateNameError(name));
    }

    const tokens = parseStoredTokens(source.tokens);
    if (!tokens) {
      return reply.code(500).send({ error: 'Theme data is unavailable' });
    }

    const created = await (prisma as any).theme.create({
      data: {
        userId:    user.id,
        name,
        tokens:    JSON.stringify(tokens),
        isPublic:  false,
        isBuiltIn: false,
      },
    });

    return { theme: serialiseTheme(created), imported: true };
  });

  // --------------------------------------- DELETE /api/themes/:id
  app.delete('/:id', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).theme.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return reply.code(404).send({ error: 'Theme not found' });
    }
    await (prisma as any).theme.delete({ where: { id } });
    return { ok: true };
  });
}
