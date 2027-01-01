import { inject, Injectable } from "@angular/core";
import { TranslocoService } from "@jsverse/transloco";
import { SUGGESTIONS_CONFIG } from '@shared/suggestions.config';

@Injectable({
  providedIn: 'root'
})
export class NavigationService {
    private readonly transloco = inject(TranslocoService);
    readonly showSuggestions = inject(SUGGESTIONS_CONFIG).visible;

    route(path:string) : string {
        const lang = this.transloco.getActiveLang();
        return `/${lang}/${path}`;
    }
}
