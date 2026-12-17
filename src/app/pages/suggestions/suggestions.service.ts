import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { KEY_HIDE_NOTIFICATION } from '@core/interceptors/global-http.interceptor';
import { SuggestionForm } from '@shared/models/suggestion.model';
import { SUGGESTIONS_CONFIG } from '@shared/suggestions.config';
import { SuggestionImageStorage } from './suggestion-image-storage.service';

@Injectable({ providedIn: 'root' })
export class SuggestionsService {
  private readonly http = inject(HttpClient);
  private readonly images = inject(SuggestionImageStorage);
  private readonly config = inject(SUGGESTIONS_CONFIG);
  private readonly endpoint = this.config.endpoint;
  readonly localPreview = this.config.localPreview;
  readonly configured = !!this.endpoint;

  async send({ image, ...fields }: SuggestionForm): Promise<void> {
    if (!this.configured) throw new Error('Endpoint de sugestões não configurado.');

    const file = image ? await this.images.upload(image) : null;
    let imageUrl: string | undefined;
    try {
      if (file) imageUrl = await this.images.getUrl(file);
      await firstValueFrom(this.http.post(this.endpoint, imageUrl ? { ...fields, imageUrl } : fields, {
        headers: { Accept: 'application/json' },
        params: { [KEY_HIDE_NOTIFICATION]: 'true' },
      }).pipe(timeout(30000)));
    } catch (error) {
      // Sem resposta, o Formspree pode já ter recebido o link. Evita invalidá-lo nesse caso.
      const rejected = error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500;
      if (file && (!imageUrl || rejected)) await this.images.remove(file);
      throw error;
    }
  }
}
