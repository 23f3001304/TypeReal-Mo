import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

interface CacheOptions {
  etag?: string;
  cacheControl?: string;
  vary?: string;
}

const PRIVATE_REVALIDATE = 'private, no-cache';

export function weakEtag(value: unknown) {
  const body = JSON.stringify(value);
  const hash = createHash('sha256').update(body).digest('base64url');
  return `W/"${hash}"`;
}

function requestHasEtag(req: FastifyRequest, etag: string) {
  const raw = req.headers['if-none-match'];
  if (!raw) return false;
  const header = Array.isArray(raw) ? raw.join(',') : raw;
  if (header.trim() === '*') return true;
  return header.split(',').some((candidate) => candidate.trim() === etag);
}

function setCacheHeaders(reply: FastifyReply, options: CacheOptions) {
  reply.header('ETag', options.etag);
  reply.header('Cache-Control', options.cacheControl ?? PRIVATE_REVALIDATE);
  if (options.vary) reply.header('Vary', options.vary);
}

export function sendCachedJson(
  req: FastifyRequest,
  reply: FastifyReply,
  payload: unknown,
  options: CacheOptions = {},
) {
  const etag = options.etag ?? weakEtag(payload);
  setCacheHeaders(reply, { ...options, etag });

  if (requestHasEtag(req, etag)) {
    return reply.code(304).send();
  }

  return reply.send(payload);
}

export function sendNotModifiedIfFresh(
  req: FastifyRequest,
  reply: FastifyReply,
  etag: string,
  options: Omit<CacheOptions, 'etag'> = {},
) {
  setCacheHeaders(reply, { ...options, etag });

  if (!requestHasEtag(req, etag)) return false;

  reply.code(304).send();
  return true;
}
