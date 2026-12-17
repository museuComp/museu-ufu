import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, FormGroupDirective, NgForm, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { map } from 'rxjs';
import {
  SUGGESTION_LIMITS,
  SUGGESTION_PAGE_LABELS,
  SUGGESTION_PAGES,
  isSuggestionPage,
  SuggestionPage,
} from '@shared/models/suggestion.model';
import { SuggestionsService, SuggestionUploadError } from './suggestions.service';

/** Etapas do envio usadas para alternar entre formulário, carregamento e agradecimento. */
type SubmitStatus = 'idle' | 'submitting' | 'success' | 'preview' | 'error' | 'uploadError';

/** Erro de validação da imagem anexada, traduzido pela chave suggestions.<erro>. */
type ImageError = 'imageType' | 'imageSize' | null;

/** Aceita apenas páginas escolhidas na lista, e não um texto qualquer digitado no campo. */
function suggestionPageValidator(control: AbstractControl): ValidationErrors | null {
  return isSuggestionPage(control.value) ? null : { invalidPage: true };
}

/**
 * Aceita números, espaços, parênteses, hífen, ponto e o + do DDI, com a quantidade de dígitos dos limites.
 * O telefone é opcional, então o campo vazio é aceito.
 */
function phoneValidator(control: AbstractControl): ValidationErrors | null {
  const value: string = control.value ?? '';
  if (!value) return null;
  const digits = value.replace(/\D/g, '').length;
  const validChars = /^\+?[\d\s().-]+$/.test(value);
  const validLength = digits >= SUGGESTION_LIMITS.phoneMinDigits && digits <= SUGGESTION_LIMITS.phoneMaxDigits;
  return validChars && validLength ? null : { invalidPhone: true };
}

/**
 * Define quando o campo fica vermelho: o campo vazio só depois de uma tentativa de envio,
 * para não marcar quem apenas passou por ele; erros de formato logo ao sair do campo.
 */
class SuggestionErrorStateMatcher implements ErrorStateMatcher {
  isErrorState(control: AbstractControl | null, form: FormGroupDirective | NgForm | null): boolean {
    if (!control?.invalid) return false;
    if (form?.submitted) return true;
    return control.touched && !control.hasError('required');
  }
}

/** Remove acentos e maiúsculas para o filtro encontrar "noticias" em "Notícias". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/**
 * Componente SuggestionsComponent exibe o formulário de sugestões de melhoria do site.
 * O visitante informa nome, e-mail, a página relacionada e o texto, e pode incluir telefone e imagem.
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
    MatAutocompleteModule,
    MatButtonModule,
    MatSnackBarModule,
  ],
  templateUrl: './suggestions.component.html',
  styleUrl: './suggestions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: ErrorStateMatcher, useClass: SuggestionErrorStateMatcher }],
})
export class SuggestionsComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly route = inject(ActivatedRoute);
  private readonly suggestions = inject(SuggestionsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Campo de arquivo nativo, limpo ao remover a imagem para permitir escolher a mesma de novo. */
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly feedback = viewChild<ElementRef<HTMLElement>>('feedback');

  readonly limits = SUGGESTION_LIMITS;
  readonly configured = this.suggestions.configured;
  readonly localPreview = this.suggestions.localPreview;
  readonly acceptedTypes = SUGGESTION_LIMITS.imageTypes.join(', ');

  readonly status = signal<SubmitStatus>('idle');
  /** Imagem escolhida, o endereço da pré-visualização e o erro de validação, se houver. */
  readonly image = signal<File | null>(null);
  readonly imagePreview = signal<string | null>(null);
  readonly imageError = signal<ImageError>(null);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(SUGGESTION_LIMITS.nameMax)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', phoneValidator],
    page: ['general' as SuggestionPage | string, [Validators.required, suggestionPageValidator]],
    message: ['', [
      Validators.required,
      Validators.minLength(SUGGESTION_LIMITS.messageMin),
      Validators.maxLength(SUGGESTION_LIMITS.messageMax),
    ]],
  });

  /** Quantidade de caracteres digitados, exibida no contador da sugestão. */
  readonly messageLength = toSignal(this.form.controls.message.valueChanges, { initialValue: '' });

  /** Páginas com o nome traduzido no idioma atual, na ordem definida no modelo. */
  private readonly pageOptions = toSignal(
    this.transloco.selectTranslate<string[]>(Object.values(SUGGESTION_PAGE_LABELS)).pipe(
      map(labels => SUGGESTION_PAGES.map((value, index) => ({ value, label: labels[index] }))),
    ),
    { initialValue: [] },
  );

  /** Texto do campo de página: a chave escolhida ou o que o visitante está digitando. */
  private readonly pageQuery = toSignal(this.form.controls.page.valueChanges, {
    initialValue: this.form.controls.page.value,
  });

  /** Indica se o campo contém uma página da lista, e não um filtro em digitação. */
  readonly hasSelectedPage = computed(() => isSuggestionPage(this.pageQuery()));

  /** Lista exibida no autocomplete; mostra tudo quando já há uma página escolhida. */
  readonly filteredPages = computed(() => {
    if (this.hasSelectedPage()) return this.pageOptions();
    const term = normalize(this.pageQuery() ?? '');
    return this.pageOptions().filter(option => normalize(option.label).includes(term));
  });

  /** Mostra no campo o nome traduzido da página, enquanto o formulário guarda a chave. */
  readonly displayPage = (value: string | null): string =>
    this.pageOptions().find(option => option.value === value)?.label ?? value ?? '';

  constructor() {
    // O formulário é mais alto que o agradecimento, que pode ficar fora da tela após o clique.
    effect(() => this.feedback()?.nativeElement.scrollIntoView({ block: 'nearest' }));

    // Libera a pré-visualização da memória quando o visitante sai da página.
    inject(DestroyRef).onDestroy(() => this.revokePreview());

    // Seleciona a página de origem enviada pelo botão de sugestão; valores desconhecidos viram "Geral".
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const page = params.get('page');
      this.form.controls.page.setValue(isSuggestionPage(page) ? page : 'general');
    });

    // Reescreve o valor quando as traduções mudam, para o campo exibir o nome no novo idioma.
    effect(() => {
      this.pageOptions();
      const control = this.form.controls.page;
      if (isSuggestionPage(control.value)) control.setValue(control.value, { emitEvent: false });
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
    if (this.status() === 'uploadError') this.status.set('idle');
    this.revokePreview();
    this.image.set(null);
    this.imagePreview.set(null);
    this.imageError.set(null);
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  /** Reenvia os dados sem anexo apenas quando o visitante escolhe essa opção. */
  sendWithoutImage(): Promise<void> {
    this.removeImage();
    return this.onSubmit();
  }

  async onSubmit(): Promise<void> {
    if (this.localPreview) {
      this.form.reset();
      this.removeImage();
      this.status.set('preview');
      return;
    }
    if (!this.configured || this.status() === 'submitting' || this.status() === 'success' || this.imageError()) return;
    if (this.form.invalid) {
      // Exibe os erros de todos os campos de uma vez, inclusive os que não foram tocados.
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      this.snackBar.open(this.transloco.translate('suggestions.invalidForm'), 'OK', { duration: 3000 });
      return;
    }

    this.status.set('submitting');
    this.form.disable({ emitEvent: false });
    try {
      // O validador da página garante que o valor é uma das chaves conhecidas.
      const values = this.form.getRawValue();
      await this.suggestions.send({ ...values, page: values.page as SuggestionPage, image: this.image() });
      this.removeImage();
      this.status.set('success');
    } catch (error) {
      this.status.set(error instanceof SuggestionUploadError ? 'uploadError' : 'error');
    } finally {
      this.form.enable({ emitEvent: false });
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
   * Leva o visitante ao primeiro campo com problema, seguindo a ordem do formulário,
   * para que ele saiba o que falta sem procurar; também orienta quem usa leitor de tela.
   */
  private focusFirstInvalid(): void {
    const name = Object.entries(this.form.controls).find(([, control]) => control.invalid)?.[0];
    const field = name && this.host.nativeElement.querySelector<HTMLElement>(`[formControlName="${name}"]`);
    if (!field) return;
    field.scrollIntoView({ block: 'center' });
    field.focus({ preventScroll: true });
  }

  private revokePreview(): void {
    const preview = this.imagePreview();
    if (preview) URL.revokeObjectURL(preview);
  }
}
