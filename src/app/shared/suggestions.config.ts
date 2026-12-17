import { DOCUMENT } from '@angular/common';
import { inject, InjectionToken } from '@angular/core';
import { env } from '../../../enviroment';

type SuggestionsSettings = Pick<typeof env, 'SUGGESTIONS_ENABLED' | 'SUGGESTIONS_FORMSPREE_ENDPOINT'>;

/** A prévia local nunca usa o endpoint, mesmo em um build configurado para produção. */
export function getSuggestionsConfig(hostname: string, settings: SuggestionsSettings = env) {
  const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const endpoint = settings.SUGGESTIONS_FORMSPREE_ENDPOINT.trim();
  const enabled = !localPreview && settings.SUGGESTIONS_ENABLED && /^https:\/\/formspree\.io\/f\/[a-zA-Z0-9_-]+$/.test(endpoint);
  return { localPreview, visible: localPreview || enabled, endpoint: enabled ? endpoint : null };
}

export const SUGGESTIONS_CONFIG = new InjectionToken<ReturnType<typeof getSuggestionsConfig>>('Sugestões', {
  providedIn: 'root',
  factory: () => getSuggestionsConfig(inject(DOCUMENT).location?.hostname ?? ''),
});
