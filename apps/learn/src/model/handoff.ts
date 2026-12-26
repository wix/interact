import type { InteractConfig } from '@wix/interact';
import { plainConfig } from './draft';

/** Where the playground is deployed relative to this app: `/interact/learn/` → `/interact/playground/`. */
export const PLAYGROUND = '../playground/';

/**
 * The longest link the handoff writes. Browsers take far longer URLs, but servers, chat apps
 * and history entries cut them; past this the config goes by the clipboard instead.
 */
export const MAX_LINK_LENGTH = 8000;

/** UTF-8, then base64url: `btoa` alone throws on any character past Latin-1. */
export function encodePayload(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePayload(payload: string): string | undefined {
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    );
  } catch {
    return undefined;
  }
}

export interface Handoff {
  /** The playground address that opens the scene with the config. */
  href: string;
  /** The exported config, as it is copied when the link would be too long. */
  json: string;
  /** Whether the config is in the link. When not, `href` opens the scene alone. */
  inLink: boolean;
}

/**
 * The playground link for a scene and its config: `#/edit/<id>?config=<payload>`. The config is
 * the plain one the preview runs and Copy exports, so the playground opens exactly that.
 */
export function playgroundHandoff(sceneId: string, config: InteractConfig): Handoff {
  const json = JSON.stringify(plainConfig(config), null, 2);
  const scene = `${PLAYGROUND}#/edit/${sceneId}`;
  const href = `${scene}?config=${encodePayload(JSON.stringify(plainConfig(config)))}`;
  const inLink = href.length <= MAX_LINK_LENGTH;
  return { href: inLink ? href : scene, json, inLink };
}
