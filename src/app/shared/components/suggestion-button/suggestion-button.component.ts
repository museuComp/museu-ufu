import { ViewportScroller } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { filter, map, startWith } from 'rxjs';
import { NavigationService } from '@app/services/navigation.service';
import { pageFromUrl } from '@shared/models/suggestion.model';

/** Seções em que o botão fica oculto: o próprio formulário e as áreas de acesso restrito. */
const HIDDEN_SECTIONS = ['suggestions', 'login', 'dashboard'];

/**
 * Componente SuggestionButtonComponent exibe o botão flutuante de sugestões em todas as páginas.
 * Ao clicar, abre o formulário de sugestões no topo, com a página atual já selecionada.
 * @example
 * <app-suggestion-button></app-suggestion-button>
 * @standalone
 */
@Component({
  selector: 'app-suggestion-button',
  standalone: true,
  imports: [TranslocoDirective],
  templateUrl: './suggestion-button.component.html',
  styleUrl: './suggestion-button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuggestionButtonComponent {
  private readonly router = inject(Router);
  private readonly nav = inject(NavigationService);
  private readonly scroller = inject(ViewportScroller);

  /** Acompanha a navegação para esconder o botão nas seções em que ele não faz sentido. */
  readonly isVisible = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      startWith(null),
      map(() => {
        const section = this.router.url.split(/[?#]/)[0].split('/').filter(Boolean)[1];
        return this.nav.showSuggestions && !HIDDEN_SECTIONS.includes(section);
      }),
    ),
    { initialValue: false },
  );

  /**
   * Abre o formulário informando a página de origem pelo parâmetro page da URL.
   * O roteador mantém a rolagem da página anterior, então volta ao topo quando a navegação termina.
   */
  openSuggestions(): void {
    this.router
      .navigate([this.nav.route('suggestions')], {
        queryParams: { page: pageFromUrl(this.router.url) },
      })
      .then(navigated => {
        if (navigated) this.scroller.scrollToPosition([0, 0]);
      });
  }
}
