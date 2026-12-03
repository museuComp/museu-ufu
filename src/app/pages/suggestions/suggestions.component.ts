import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  SUGGESTION_LIMITS,
  SUGGESTION_PAGE_LABELS,
  SUGGESTION_PAGES,
  isSuggestionPage,
  SuggestionForm,
  SuggestionPage,
} from '@shared/models/suggestion.model';

/** Etapas do envio usadas para alternar entre formulário, carregamento e agradecimento. */
type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

/** Erro de validação da imagem anexada, traduzido pela chave suggestions.<erro>. */
type ImageError = 'imageType' | 'imageSize' | null;

/**
 * Componente SuggestionsComponent exibe o formulário de sugestões de melhoria do site.
 * O visitante informa nome, e-mail, a página relacionada, o texto e uma imagem opcional.
 * @standalone
 */
@Component({
  selector: 'app-suggestions',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoDirective,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatSnackBarModule,
  ],
  templateUrl: './suggestions.component.html',
  styleUrl: './suggestions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuggestionsComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly route = inject(ActivatedRoute);
  /** Campo de arquivo nativo, limpo ao remover a imagem para permitir escolher a mesma de novo. */
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly limits = SUGGESTION_LIMITS;
  readonly pages = SUGGESTION_PAGES;
  readonly pageLabels = SUGGESTION_PAGE_LABELS;
  readonly acceptedTypes = SUGGESTION_LIMITS.imageTypes.join(', ');

  readonly status = signal<SubmitStatus>('idle');
  /** Imagem escolhida, o endereço da pré-visualização e o erro de validação, se houver. */
  readonly image = signal<File | null>(null);
  readonly imagePreview = signal<string | null>(null);
  readonly imageError = signal<ImageError>(null);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(SUGGESTION_LIMITS.nameMax)]],
    email: ['', [Validators.required, Validators.email]],
    page: ['general' as SuggestionPage, Validators.required],
    message: ['', [
      Validators.required,
      Validators.minLength(SUGGESTION_LIMITS.messageMin),
      Validators.maxLength(SUGGESTION_LIMITS.messageMax),
    ]],
  });

  /** Quantidade de caracteres digitados, exibida no contador da sugestão. */
  readonly messageLength = toSignal(this.form.controls.message.valueChanges, { initialValue: '' });

  constructor() {
    // Libera a pré-visualização da memória quando o visitante sai da página.
    inject(DestroyRef).onDestroy(() => this.revokePreview());

    // Seleciona a página de origem enviada pelo botão de sugestão; valores desconhecidos viram "Geral".
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const page = params.get('page');
      this.form.controls.page.setValue(isSuggestionPage(page) ? page : 'general');
    });
  }

  /** Valida o arquivo escolhido e gera a pré-visualização quando ele é aceito. */
  onImageChange(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const typeAllowed = (SUGGESTION_LIMITS.imageTypes as readonly string[]).includes(file.type);
    const sizeAllowed = file.size <= SUGGESTION_LIMITS.imageMaxMb * 1024 * 1024;
    if (!typeAllowed || !sizeAllowed) {
      this.removeImage();
      this.imageError.set(typeAllowed ? 'imageSize' : 'imageType');
      return;
    }

    this.revokePreview();
    this.image.set(file);
    this.imagePreview.set(URL.createObjectURL(file));
    this.imageError.set(null);
  }

  /** Descarta a imagem anexada e limpa o campo de arquivo. */
  removeImage(): void {
    this.revokePreview();
    this.image.set(null);
    this.imagePreview.set(null);
    this.imageError.set(null);
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid) {
      // Exibe os erros de todos os campos de uma vez, inclusive os que não foram tocados.
      this.form.markAllAsTouched();
      this.snackBar.open(this.transloco.translate('suggestions.invalidForm'), 'OK', { duration: 3000 });
      return;
    }

    this.status.set('submitting');
    try {
      await this.send({ ...this.form.getRawValue(), image: this.image() });
      this.status.set('success');
    } catch {
      this.status.set('error');
    }
  }

  /** Volta ao formulário vazio, mantendo a página selecionada para facilitar outro envio. */
  newSuggestion(): void {
    const page = this.form.controls.page.value;
    this.form.reset({ page });
    this.removeImage();
    this.status.set('idle');
  }

  /**
   * Ponto de integração com o backend de sugestões.
   * TODO: enviar para o Firestore + Storage ou para o Formspree, quando a equipe decidir.
   */
  private send(data: SuggestionForm): Promise<void> {
    return Promise.resolve();
  }

  private revokePreview(): void {
    const preview = this.imagePreview();
    if (preview) URL.revokeObjectURL(preview);
  }
}
