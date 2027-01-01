import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { CommonModule } from '@angular/common';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { FirestoreNewsService, NewsPost } from '../../../../core/services/firestore-news.service';
import { MarkdownModule } from 'ngx-markdown';
import { NavigationService } from '@app/services/navigation.service';
import {
  measureNewsDocument, NewsDocumentSize, exceedsNewsSafeLimit,
  NEWS_DOCUMENT_SAFE_LIMIT, NEWS_DOCUMENT_WARNING_LIMIT
} from './news-document-size';
import { optimizeJpeg, ImageOptimizationResult } from './news-image-optimization';

interface ContentItem {
  id: string;
  type: 'title' | 'text' | 'image';
  content: string;
  fileName?: string;
  error?: string;
  optimizationNotice?: string;
  imageSource?: string;     // Novo campo para o texto da fonte
  imageSourceLink?: string; // Novo campo para o link da fonte
}

@Component({
  selector: 'app-news-form',
  templateUrl: './news-form.component.html',
  styleUrls: ['./news-form.component.css'],
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSelectModule,
    MatIconModule,
    DragDropModule,
    MarkdownModule
  ]
})
export class NewsFormComponent implements OnInit, OnDestroy {
  newsForm: FormGroup;
  isEditMode = false;
  newsId: string | null = null;
  fullContent: ContentItem[] = [];
  mainImageFileName: string | null = null;
  // Controle do fluxo de persistência da notícia.
  isSaving = false;
  saveCompleted = false;
  saveError: string | null = null;
  
  // Variáveis para validação de imagem
  readonly MAX_IMAGE_SIZE = 1 * 1024 * 1024; // 1MB em bytes
  mainImageError: string | null = null;
  optimizePhotos = false;
  mainImageOptimizationNotice: string | null = null;

  // Uma leitura vigente por destino; a identidade do leitor invalida callbacks antigos.
  private readonly imageReads = new Map<'main' | ContentItem, FileReader>();

  get isProcessingImages(): boolean {
    return this.imageReads.size > 0;
  }

  isImageProcessing(target: 'main' | ContentItem): boolean {
    return this.imageReads.has(target);
  }

  get hasImageValidationErrors(): boolean {
    return !!this.mainImageError || this.fullContent.some(item =>
      item.type === 'image' && (!!item.error || !item.content.trim())
    );
  }

  readonly documentSafeLimit = NEWS_DOCUMENT_SAFE_LIMIT;
  readonly documentWarningLimit = NEWS_DOCUMENT_WARNING_LIMIT;

  private documentSizeCache: {
    key: Array<string | null>;
    size: NewsDocumentSize;
  } | null = null;

  private buildNewsData(): NewsPost {
    const formValue = this.newsForm.value;
    return {
      summary: {
        title: formValue.summaryTitle ?? '',
        description: formValue.summaryDescription ?? '',
        category: formValue.category ?? '',
        mainImage: formValue.mainImage ?? '',
        writer: formValue.writer ?? '',
      },
      fullContent: this.fullContent.map(item => ({
        type: item.type,
        content: item.content ?? '',
        imageSource: item.imageSource || '',
        imageSourceLink: item.imageSourceLink || ''
      }))
    };
  }

  // Compara valores sem serializar ou recodificar Base64 em cada ciclo do Angular.
  private measurePayload(news: NewsPost): NewsDocumentSize {
    const { summary, fullContent } = news;
    const documentId = this.isEditMode ? this.newsId : null;
    const key = [documentId, summary.title, summary.description, summary.category,
      summary.mainImage, summary.writer, ...fullContent.flatMap(item => [
        item.type, item.content, item.imageSource || '', item.imageSourceLink || ''
      ])];
    const cached = this.documentSizeCache;
    if (cached && cached.key.length === key.length &&
        key.every((value, index) => value === cached.key[index])) {
      return cached.size;
    }
    const size = measureNewsDocument(news, documentId ?? undefined);
    this.documentSizeCache = { key, size };
    return size;
  }

  get documentSize(): NewsDocumentSize {
    return this.measurePayload(this.buildNewsData());
  }

  get hasDocumentCapacityError(): boolean {
    return exceedsNewsSafeLimit(this.documentSize);
  }

  // O template usa as mesmas condições verificadas na persistência.
  get canSubmit(): boolean {
    return this.newsForm.valid && !this.isSaving && !this.saveCompleted &&
      !this.isProcessingImages && !this.hasImageValidationErrors &&
      !this.hasDocumentCapacityError;
  }

  categories = [
    'Eventos',
    'Exposições',
    'Notícias',
    'Educação',
    'Pesquisa',
    'Personalidades'
  ];

  private firestoreNewsService = inject(FirestoreNewsService);
  readonly nav = inject(NavigationService);

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    this.newsForm = this.fb.group({
      summaryTitle: ['', [Validators.required, Validators.minLength(3)]],
      summaryDescription: ['', [Validators.required, Validators.minLength(10)]],
      category: ['', Validators.required],
      mainImage: ['', Validators.required],
      writer: ['', Validators.required], // Novo campo obrigatório para o redator
    });
  }

  ngOnInit(): void {
    this.newsId = this.route.snapshot.paramMap.get('id');
    if (this.newsId) {
      this.isEditMode = true;
      this.firestoreNewsService.getNewsById(this.newsId).subscribe(newsData => {
        if (newsData) {
          this.newsForm.patchValue({
            summaryTitle: newsData.summary.title,
            summaryDescription: newsData.summary.description,
            category: newsData.summary.category,
            mainImage: newsData.summary.mainImage,
            writer: newsData.summary.writer || '' // Atribui o redator salvo (usando any temporariamente até ajustarmos o service)
          });
          
          this.fullContent = (newsData.fullContent && Array.isArray(newsData.fullContent))
            ? newsData.fullContent.map((item, index) => ({
              id: `item-${Date.now()}-${index}`,
              type: item.type,
              content: item.content,
              imageSource: item.imageSource || '',
              imageSourceLink: item.imageSourceLink || ''
            }))
            : [];
          this.mainImageFileName = newsData.summary.mainImage ? 'Imagem Carregada' : null;
        } else {
          console.error('Notícia para edição não encontrada');
          this.router.navigate([this.nav.route('news')]);
        }
      });
    }
  }

  async onSubmit(): Promise<void> {
    // Impede envios simultâneos ou repetição de uma gravação concluída.
    if (this.isSaving || this.saveCompleted) {
      return;
    }

    this.saveError = null;

    if (this.isProcessingImages) {
      this.saveError = 'Aguarde a conclusão do processamento das imagens.';
      return;
    }

    if (this.hasImageValidationErrors) {
      this.saveError = 'Corrija os erros de imagem ou remova os blocos de imagem vazios.';
      this.newsForm.markAllAsTouched();
      return;
    }

    if (this.newsForm.invalid) {
      this.newsForm.markAllAsTouched();
      return;
    }

    // Uma edição sem identificador não deve criar outra notícia.
    if (this.isEditMode && !this.newsId) {
      this.saveError =
        'Não foi possível identificar a notícia para atualização.';
      return;
    }

    try {
      const newsData = this.buildNewsData();
      // Valida o mesmo objeto que será enviado; não depende do botão desabilitado.
      if (exceedsNewsSafeLimit(this.measurePayload(newsData))) {
        this.newsForm.markAllAsTouched();
        return;
      }

      this.isSaving = true;
      // Aguarda a confirmação da persistência.
      if (this.isEditMode && this.newsId) {
        await this.firestoreNewsService.updateNews(
          this.newsId,
          newsData
        );
      } else {
        await this.firestoreNewsService.addNews(newsData);
      }

      this.saveCompleted = true;

      // A navegação é tratada separadamente da gravação.
      try {
        const navigated = await this.router.navigate([
          this.nav.route('dashboard')
        ]);

        if (navigated === false) {
          this.saveError =
            'A notícia foi salva, mas não foi possível retornar ao painel.';
        }
      } catch (error) {
        console.error('Erro ao retornar ao painel:', error);

        this.saveError =
          'A notícia foi salva, mas não foi possível retornar ao painel.';
      }

    } catch (error) {
      console.error(
        this.isEditMode
          ? 'Erro ao atualizar notícia:'
          : 'Erro ao criar notícia:',
        error
      );

      this.saveError =
        'Não foi possível confirmar o salvamento da notícia. ' +
        'Seu conteúdo permanece no formulário. ' +
        'Verifique a situação antes de tentar novamente.';

    } finally {
      this.isSaving = false;
    }
  }

  // Retira o leitor do mapa antes de abortar: eventos tardios não têm efeito.
  private invalidateImageRead(target: 'main' | ContentItem): void {
    const reader = this.imageReads.get(target);
    if (!reader) return;

    this.imageReads.delete(target);
    if (reader.readyState === FileReader.LOADING) {
      reader.abort();
    }
  }

  private readImage(
    target: 'main' | ContentItem,
    file: File,
    onSuccess: (result: string) => void,
    onFailure: (message: string) => void
  ): void {
    const reader = new FileReader();
    const shouldOptimize = this.optimizePhotos && file.type === 'image/jpeg';
    this.imageReads.set(target, reader);

    const settle = (action: () => void): void => {
      if (this.imageReads.get(target) !== reader) return;
      this.imageReads.delete(target);
      if (target !== 'main' && !this.fullContent.includes(target)) return;
      action();
    };

    reader.onload = () => {
      if (this.imageReads.get(target) !== reader) return;
      const result = reader.result;
      if (typeof result !== 'string' || !result.startsWith('data:image/')) {
        settle(() => onFailure('Não foi possível ler uma imagem válida.'));
        return;
      }
      if (!shouldOptimize) {
        settle(() => onSuccess(result));
        return;
      }
      // A leitura permanece pendente até a otimização terminar. O mesmo token
      // impede que a conclusão sobrescreva uma seleção mais recente.
      void this.optimizeSelectedImage(result).then(optimized => settle(() => {
        const notice = optimized.optimized
          ? `Fotografia otimizada: redução de ${Math.round(100 * (1 - optimized.optimizedBytes / optimized.originalBytes))}%. Confira a pré-visualização.`
          : 'Imagem original mantida (sem redução relevante ou otimização indisponível).';
        if (target === 'main') this.mainImageOptimizationNotice = notice;
        else target.optimizationNotice = notice;
        onSuccess(optimized.dataUrl);
      }), () => settle(() => {
        const notice = 'Não foi possível otimizar; imagem original mantida.';
        if (target === 'main') this.mainImageOptimizationNotice = notice;
        else target.optimizationNotice = notice;
        onSuccess(result);
      }));
    };
    reader.onerror = () => settle(() =>
      onFailure('Não foi possível ler a imagem selecionada.'));
    reader.onabort = () => settle(() =>
      onFailure('A leitura da imagem foi interrompida.'));

    try {
      reader.readAsDataURL(file);
    } catch {
      settle(() => onFailure('Não foi possível iniciar a leitura da imagem.'));
    }
  }

  private optimizeSelectedImage(dataUrl: string): Promise<ImageOptimizationResult> {
    return optimizeJpeg(dataUrl);
  }

  ngOnDestroy(): void {
    for (const target of this.imageReads.keys()) {
      this.invalidateImageRead(target);
    }
  }

  onMainImageChange(event: Event): void {
    if (this.isSaving || this.saveCompleted) return;

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    // Cancelar o seletor não equivale a selecionar outro arquivo.
    if (!file) return;

    this.invalidateImageRead('main');
    this.mainImageOptimizationNotice = null;
    this.mainImageError = null;
    const control = this.newsForm.get('mainImage');

    const fail = (message: string, errorKey: string): void => {
      this.mainImageError = message;
      input.value = '';
      if (control) control.setErrors({ ...control.errors, [errorKey]: true });
    };

    if (file.size > this.MAX_IMAGE_SIZE) {
      fail('A imagem excede o tamanho máximo permitido de 1MB.', 'maxSize');
      return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      fail('Tipo de arquivo não permitido. Use PNG, JPEG ou WEBP.', 'invalidType');
      return;
    }

    // Permite selecionar o mesmo arquivo novamente, inclusive sem otimização.
    input.value = '';
    this.readImage('main', file, result => {
      this.newsForm.patchValue({ mainImage: result });
      this.mainImageFileName = file.name;
      this.mainImageError = null;
    }, message => fail(message, 'imageRead'));
  }

  addContent(type: 'title' | 'text' | 'image'): void {
    const newItem: ContentItem = {
      id: `new-item-${Date.now()}-${this.fullContent.length}`,
      type,
      content: ''
    };
    this.fullContent.push(newItem);
  }

  removeContent(index: number): void {
    const item = this.fullContent[index];
    if (item) this.invalidateImageRead(item);
    this.fullContent.splice(index, 1);
  }

  onContentDrop(event: CdkDragDrop<ContentItem[]>): void {
    moveItemInArray(this.fullContent, event.previousIndex, event.currentIndex);
  }

  onContentChange(item: ContentItem, event: Event): void {
    const input = event.target as HTMLInputElement;
    item.content = input.value;
  }

  onImageUpload(item: ContentItem, event: Event): void {
    if (this.isSaving || this.saveCompleted ||
        item.type !== 'image' || !this.fullContent.includes(item)) return;

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    this.invalidateImageRead(item);
    item.optimizationNotice = undefined;
    item.error = undefined;

    const fail = (message: string): void => {
      item.error = message;
      input.value = '';
    };

    if (file.size > this.MAX_IMAGE_SIZE) {
      fail('A imagem excede o tamanho máximo permitido de 1MB.');
      return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      fail('Tipo de arquivo não permitido. Use PNG, JPEG ou WEBP.');
      return;
    }

    input.value = '';
    this.readImage(item, file, result => {
      item.content = result;
      item.fileName = file.name;
      item.error = undefined;
    }, fail);
  }

  cancel(): void {
    if (this.isSaving) {
      return;
    }

    this.router.navigate([this.nav.route('dashboard')]);
  }
}