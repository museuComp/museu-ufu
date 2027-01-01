import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { StorageReference } from 'firebase/storage';
import { firstValueFrom, switchMap, timeout } from 'rxjs';
import { KEY_HIDE_NOTIFICATION } from '@core/interceptors/global-http.interceptor';
import { SuggestionForm } from '@shared/models/suggestion.model';
import { SUGGESTIONS_CONFIG } from '@shared/suggestions.config';
import { SuggestionImageStorageService } from './suggestion-image-storage.service';

/** Identifica falhas do anexo antes que os dados sejam enviados ao Formspree. */
export class SuggestionUploadError extends Error {}

/** Coordena o envio da imagem ao Storage e dos dados do formulário ao Formspree. */
@Injectable({ providedIn: 'root' })
export class SuggestionsService {
  private readonly http = inject(HttpClient);
  private readonly images = inject(SuggestionImageStorageService);
  private readonly config = inject(SUGGESTIONS_CONFIG);
  private readonly endpoint = this.config.endpoint;
  readonly localPreview = this.config.localPreview;
  readonly configured = !!this.endpoint;

  /** Aguarda o link do anexo antes de enviar os campos de texto. */
  async send({ image, ...fields }: SuggestionForm): Promise<void> {
    if (!this.configured) throw new Error('Endpoint de sugestões não configurado.');

    let file: StorageReference | undefined;
    let imageUrl: string | undefined;
    if (image) {
      try {
        imageUrl = await firstValueFrom(this.images.upload(image).pipe(
          switchMap(uploaded => {
            file = uploaded;
            return this.images.getUrl(uploaded);
          }),
          timeout(60_000),
        ));
      } catch (cause) {
        if (file) void this.images.remove(file);
        throw new SuggestionUploadError('Falha no envio da imagem.', { cause });
      }
    }

    try {
      await firstValueFrom(this.http.post(this.endpoint, imageUrl ? { ...fields, imageUrl } : fields, {
        headers: { Accept: 'application/json' },
        params: { [KEY_HIDE_NOTIFICATION]: 'true' },
      }).pipe(timeout(30_000)));
    } catch (error) {
      // Sem resposta, o Formspree pode já ter recebido o link. Evita invalidá-lo nesse caso.
      const rejected = error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500;
      if (file && rejected) void this.images.remove(file);
      throw error;
    }
  }
}
