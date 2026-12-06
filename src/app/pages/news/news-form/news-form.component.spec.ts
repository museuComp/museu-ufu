
/// <reference types="jasmine" />

import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  flushMicrotasks
} from '@angular/core/testing';

import { FormBuilder } from '@angular/forms';

import {
  ActivatedRoute,
  Router,
  convertToParamMap
} from '@angular/router';

import { of } from 'rxjs';

import { NewsFormComponent } from './news-form.component';
import {
  documentStorageBytes, FIRESTORE_DOCUMENT_LIMIT, FIRESTORE_FIELD_LIMIT,
  measureNewsDocument, NewsSizePayload, stringStorageBytes, valueStorageBytes,
  NEWS_DOCUMENT_SAFE_LIMIT
} from './news-document-size';
import { chooseSmallerJpeg, dataUrlBinaryBytes, optimizeJpeg, ImageOptimizationResult } from './news-image-optimization';

import {
  FirestoreNewsService
} from '../../../../core/services/firestore-news.service';

import {
  NavigationService
} from '@app/services/navigation.service';

describe('NewsFormComponent - persistência de notícias', () => {

  let component: NewsFormComponent;
  let fixture: ComponentFixture<NewsFormComponent>;

  let firestoreMock: {
    getNewsById: jasmine.Spy;
    addNews: jasmine.Spy;
    updateNews: jasmine.Spy;
  };

  let routerMock: {
    navigate: jasmine.Spy;
  };

  let navigationMock: {
    route: jasmine.Spy;
  };

  function createDeferred() {
    let resolve!: () => void;

    let reject!: (reason?: unknown) => void;

    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    return { promise, resolve, reject };
  }

  beforeEach(async () => {

    firestoreMock = {
      getNewsById: jasmine
        .createSpy('getNewsById')
        .and.returnValue(of(undefined)),

      addNews: jasmine
        .createSpy('addNews')
        .and.callFake(() => Promise.resolve()),

      updateNews: jasmine
        .createSpy('updateNews')
        .and.callFake(() => Promise.resolve())
    };

    routerMock = {
      navigate: jasmine
        .createSpy('navigate')
        .and.callFake(() => Promise.resolve(true))
    };

    navigationMock = {
      route: jasmine
        .createSpy('route')
        .and.callFake((path: string) => `/pt-br/${path}`)
    };

    await TestBed.configureTestingModule({
      imports: [NewsFormComponent],

      providers: [
        FormBuilder,
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({})
            }
          }
        },
        {
          provide: FirestoreNewsService,
          useValue: firestoreMock
        },
        {
          provide: Router,
          useValue: routerMock
        },
        {
          provide: NavigationService,
          useValue: navigationMock
        }
      ]
    })
      .overrideComponent(NewsFormComponent, {
        set: {
          template: '',
          imports: []
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(NewsFormComponent);
    component = fixture.componentInstance;

    component.newsForm.setValue({
      summaryTitle: 'Notícia de teste',
      summaryDescription: 'Descrição para teste de persistência.',
      category: 'Notícias',
      mainImage: 'data:image/png;base64,AAAA',
      writer: 'Redator de teste'
    });
  });

  it('T01 - deve enviar múltiplas imagens internas, inclusive sem fonte',
    fakeAsync(() => {

      component.fullContent = [
        {
          id: 'text-1',
          type: 'text',
          content: 'Texto de teste'
        },
        {
          id: 'image-1',
          type: 'image',
          content: 'data:image/png;base64,AQID',
          imageSource: 'Fonte de teste',
          imageSourceLink: 'https://example.com'
        },
        {
          id: 'image-2',
          type: 'image',
          content: 'data:image/png;base64,BAUG'
        }
      ];

      component.onSubmit();

      flushMicrotasks();

      expect(firestoreMock.addNews)
        .toHaveBeenCalledTimes(1);

      const payload =
        firestoreMock.addNews.calls.mostRecent().args[0];

      expect(payload.fullContent).toEqual([
        {
          type: 'text',
          content: 'Texto de teste',
          imageSource: '',
          imageSourceLink: ''
        },
        {
          type: 'image',
          content: 'data:image/png;base64,AQID',
          imageSource: 'Fonte de teste',
          imageSourceLink: 'https://example.com'
        },
        {
          type: 'image',
          content: 'data:image/png;base64,BAUG',
          imageSource: '',
          imageSourceLink: ''
        }
      ]);
    })
  );

  it('T02 - não deve salvar um formulário inválido',
    fakeAsync(() => {

      component.newsForm.patchValue({
        summaryTitle: ''
      });

      component.onSubmit();

      flushMicrotasks();

      expect(firestoreMock.addNews)
        .not.toHaveBeenCalled();

      expect(firestoreMock.updateNews)
        .not.toHaveBeenCalled();

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();
    })
  );

  it('T03 - deve aguardar a criação antes de navegar',
    fakeAsync(() => {

      const pending = createDeferred();

      firestoreMock.addNews.and.returnValue(
        pending.promise
      );

      component.onSubmit();

      expect(firestoreMock.addNews)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      pending.resolve();

      flushMicrotasks();

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .toHaveBeenCalledWith(['/pt-br/dashboard']);
    })
  );

  it('T04 - deve aguardar a atualização antes de navegar',
    fakeAsync(() => {

      component.isEditMode = true;
      component.newsId = 'news-test-123';

      const pending = createDeferred();

      firestoreMock.updateNews.and.returnValue(
        pending.promise
      );

      component.onSubmit();

      expect(firestoreMock.updateNews)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      pending.resolve();

      flushMicrotasks();

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .toHaveBeenCalledWith(['/pt-br/dashboard']);
    })
  );

  it('T05 - não deve navegar se a criação falhar',
    fakeAsync(() => {

      spyOn(console, 'error').and.stub();

      const pending = createDeferred();

      firestoreMock.addNews.and.returnValue(
        pending.promise
      );

      component.onSubmit();

      pending.reject(
        new Error('Falha simulada na criação')
      );

      flushMicrotasks();

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      expect(
        component.newsForm.get('summaryTitle')?.value
      ).toBe('Notícia de teste');
    })
  );

  it('T06 - não deve navegar se a atualização falhar',
    fakeAsync(() => {

      spyOn(console, 'error').and.stub();

      component.isEditMode = true;
      component.newsId = 'news-test-123';

      const pending = createDeferred();

      firestoreMock.updateNews.and.returnValue(
        pending.promise
      );

      component.onSubmit();

      pending.reject(
        new Error('Falha simulada na atualização')
      );

      flushMicrotasks();

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      expect(
        component.newsForm.get('summaryTitle')?.value
      ).toBe('Notícia de teste');
    })
  );

  describe('Salvamento seguro', () => {
    let persistenceMock: jasmine.SpyObj<FirestoreNewsService>;
    let routerMock: jasmine.SpyObj<Router>;

    // Permite controlar manualmente a conclusão de uma Promise.
    function deferredSave() {
      let resolve!: () => void;
      let reject!: (reason?: unknown) => void;

      const promise = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
      });

      return { promise, resolve, reject };
    }

    beforeEach(() => {
      persistenceMock = fixture.debugElement.injector.get(
        FirestoreNewsService
      ) as jasmine.SpyObj<FirestoreNewsService>;

      routerMock = fixture.debugElement.injector.get(
        Router
      ) as jasmine.SpyObj<Router>;

      // Garante que os testes utilizam mocks, não serviços reais.
      if (
        !jasmine.isSpy(persistenceMock.addNews) ||
        !jasmine.isSpy(persistenceMock.updateNews) ||
        !jasmine.isSpy(routerMock.navigate)
      ) {
        throw new Error(
          'Os testes de persistência devem utilizar mocks.'
        );
      }

      persistenceMock.addNews.calls.reset();
      persistenceMock.updateNews.calls.reset();
      routerMock.navigate.calls.reset();

      persistenceMock.addNews.and.returnValue(
        Promise.resolve()
      );

      persistenceMock.updateNews.and.returnValue(
        Promise.resolve()
      );

      routerMock.navigate.and.returnValue(
        Promise.resolve(true)
      );

      component.isEditMode = false;
      component.newsId = null;
      component.isSaving = false;
      component.saveCompleted = false;
      component.saveError = null;

      component.newsForm.patchValue({
        summaryTitle: 'Notícia de teste',
        summaryDescription: 'Descrição utilizada nos testes.',
        category: 'Notícias',
        mainImage: 'data:image/png;base64,AAAA',
        writer: 'Redator de teste'
      });

      component.fullContent = [
        {
          id: 'test-text-1',
          type: 'text',
          content: 'Conteúdo de teste'
        },
        {
          id: 'test-image-1',
          type: 'image',
          content: 'data:image/png;base64,BBBB',
          imageSource: '',
          imageSourceLink: ''
        }
      ];
    });

    it('T07 - deve manter o estado de salvamento enquanto a persistência estiver pendente', async () => {
      const pending = deferredSave();

      persistenceMock.addNews.and.returnValue(
        pending.promise
      );

      const operation = component.onSubmit();

      expect(component.isSaving).toBeTrue();
      expect(component.saveCompleted).toBeFalse();
      expect(routerMock.navigate).not.toHaveBeenCalled();

      pending.resolve();
      await operation;

      expect(component.isSaving).toBeFalse();
      expect(component.saveCompleted).toBeTrue();
      expect(component.saveError).toBeNull();
      expect(routerMock.navigate).toHaveBeenCalledTimes(1);
    });

    it('T08 - deve impedir solicitações duplicadas de criação', async () => {
      const pending = deferredSave();

      persistenceMock.addNews.and.returnValue(
        pending.promise
      );

      const firstOperation = component.onSubmit();

      await component.onSubmit();

      expect(persistenceMock.addNews)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      pending.resolve();
      await firstOperation;

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);
    });

    it('T09 - deve impedir solicitações duplicadas de atualização', async () => {
      component.isEditMode = true;
      component.newsId = 'news-test-id';

      const pending = deferredSave();

      persistenceMock.updateNews.and.returnValue(
        pending.promise
      );

      const firstOperation = component.onSubmit();

      await component.onSubmit();

      expect(persistenceMock.updateNews)
        .toHaveBeenCalledTimes(1);

      expect(persistenceMock.addNews)
        .not.toHaveBeenCalled();

      pending.resolve();
      await firstOperation;

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);
    });

    it('T10 - deve preservar os dados e informar uma falha de persistência', async () => {
      if (!jasmine.isSpy(console.error)) {
        spyOn(console, 'error');
      }

      const originalForm = component.newsForm.getRawValue();

      const originalContent = component.fullContent.map(
        item => ({ ...item })
      );

      const pending = deferredSave();

      persistenceMock.addNews.and.returnValue(
        pending.promise
      );

      const operation = component.onSubmit();

      pending.reject(new Error('Falha simulada'));
      await operation;

      expect(component.isSaving).toBeFalse();
      expect(component.saveCompleted).toBeFalse();

      expect(component.saveError)
        .toContain('Não foi possível confirmar');

      expect(component.newsForm.getRawValue())
        .toEqual(originalForm);

      expect(component.fullContent)
        .toEqual(originalContent);

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();
    });

    it('T11 - deve permitir nova tentativa após falha de persistência', async () => {
      if (!jasmine.isSpy(console.error)) {
        spyOn(console, 'error');
      }

      const pending = deferredSave();

      persistenceMock.addNews.and.returnValue(
        pending.promise
      );

      const firstOperation = component.onSubmit();

      pending.reject(new Error('Falha simulada'));
      await firstOperation;

      expect(component.saveCompleted).toBeFalse();
      expect(component.saveError).not.toBeNull();

      persistenceMock.addNews.and.returnValue(
        Promise.resolve()
      );

      await component.onSubmit();

      expect(persistenceMock.addNews)
        .toHaveBeenCalledTimes(2);

      expect(component.saveCompleted).toBeTrue();
      expect(component.isSaving).toBeFalse();
      expect(component.saveError).toBeNull();

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);
    });

    it('T12 - deve impedir o cancelamento durante o salvamento', async () => {
      const pending = deferredSave();

      persistenceMock.addNews.and.returnValue(
        pending.promise
      );

      const operation = component.onSubmit();

      component.cancel();

      expect(component.isSaving).toBeTrue();

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      pending.resolve();
      await operation;

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);
    });

    it('T13 - não deve criar uma notícia quando estiver em edição sem ID', async () => {
      component.isEditMode = true;
      component.newsId = null;

      await component.onSubmit();

      expect(persistenceMock.addNews)
        .not.toHaveBeenCalled();

      expect(persistenceMock.updateNews)
        .not.toHaveBeenCalled();

      expect(routerMock.navigate)
        .not.toHaveBeenCalled();

      expect(component.saveError)
        .toContain('identificar a notícia');

      expect(component.isSaving).toBeFalse();
      expect(component.saveCompleted).toBeFalse();
    });

    it('T14 - deve impedir nova gravação quando a notícia foi salva mas a navegação falhou', async () => {
      if (!jasmine.isSpy(console.error)) {
        spyOn(console, 'error');
      }

      routerMock.navigate.and.callFake(() =>
        Promise.reject(new Error('Falha na navegação'))
      );

      await component.onSubmit();

      expect(component.saveCompleted).toBeTrue();
      expect(component.isSaving).toBeFalse();

      expect(component.saveError)
        .toContain('A notícia foi salva');

      await component.onSubmit();

      expect(persistenceMock.addNews)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);
    });

    it('T15 - deve preservar a confirmação da gravação quando a navegação retornar false', async () => {
      routerMock.navigate.and.returnValue(
        Promise.resolve(false)
      );

      await component.onSubmit();

      expect(component.saveCompleted).toBeTrue();
      expect(component.isSaving).toBeFalse();

      expect(component.saveError)
        .toContain('A notícia foi salva');

      await component.onSubmit();

      expect(persistenceMock.addNews)
        .toHaveBeenCalledTimes(1);

      expect(routerMock.navigate)
        .toHaveBeenCalledTimes(1);
    });
  });

  describe('Processamento seguro de imagens', () => {
    type ImageItem = NewsFormComponent['fullContent'][number];
    const OLD_IMAGE = 'data:image/png;base64,AAAA';
    const IMAGE_A = 'data:image/png;base64,AQID';
    const IMAGE_B = 'data:image/png;base64,BAUG';
    let reads: ControlledFileReader[];
    let originalFileReader: typeof FileReader;

    // Dublê independente das propriedades nativas/patches do Zone.js.
    // O teste controla a leitura sem acessar arquivos ou o Firestore.
    class ControlledFileReader extends EventTarget {
      static readonly EMPTY = 0 as const;
      static readonly LOADING = 1 as const;
      static readonly DONE = 2 as const;
      readonly EMPTY = ControlledFileReader.EMPTY;
      readonly LOADING = ControlledFileReader.LOADING;
      readonly DONE = ControlledFileReader.DONE;

      readyState: FileReader['readyState'] = ControlledFileReader.EMPTY;
      result: string | ArrayBuffer | null = null;
      error: DOMException | null = null;
      onload: FileReader['onload'] = null;
      onerror: FileReader['onerror'] = null;
      onabort: FileReader['onabort'] = null;
      onloadend: FileReader['onloadend'] = null;

      constructor() {
        super();
        // EventTarget não chama automaticamente as propriedades onload etc.
        // Fazemos a ponte para os callbacks com o mesmo alvo do evento.
        this.addEventListener('load', event => {
          this.onload?.call(this as unknown as FileReader, event as ProgressEvent<FileReader>);
        });
        this.addEventListener('error', event => {
          this.onerror?.call(this as unknown as FileReader, event as ProgressEvent<FileReader>);
        });
        this.addEventListener('abort', event => {
          this.onabort?.call(this as unknown as FileReader, event as ProgressEvent<FileReader>);
        });
        this.addEventListener('loadend', event => {
          this.onloadend?.call(this as unknown as FileReader, event as ProgressEvent<FileReader>);
        });
      }

      readAsDataURL(_blob: Blob): void {
        this.readyState = ControlledFileReader.LOADING;
        this.result = null;
        this.error = null;
        reads.push(this);
      }

      abort(): void {
        if (this.readyState !== ControlledFileReader.LOADING) return;
        this.readyState = ControlledFileReader.DONE;
        this.result = null;
        this.dispatchEvent(new ProgressEvent('abort'));
        this.dispatchEvent(new ProgressEvent('loadend'));
      }
    }

    function finish(index: number, result: string): void {
      const read = reads[index];
      read.result = result;
      read.readyState = ControlledFileReader.DONE;
      read.dispatchEvent(new ProgressEvent('load'));
      read.dispatchEvent(new ProgressEvent('loadend'));
    }

    function fail(index: number): void {
      const read = reads[index];
      read.readyState = ControlledFileReader.DONE;
      read.result = null;
      read.error = new DOMException('Falha simulada na leitura', 'NotReadableError');
      read.dispatchEvent(new ProgressEvent('error'));
      read.dispatchEvent(new ProgressEvent('loadend'));
    }

    function selection(name?: string, type = 'image/png'): Event {
      const input = document.createElement('input');
      input.type = 'file';
      const transfer = new DataTransfer();
      if (name) {
        transfer.items.add(new File(['test'], name, { type }));
      }
      input.files = transfer.files;
      // Simula o alvo do evento sem depender do template real.
      return { target: input } as unknown as Event;
    }

    function imageItem(content = ''): ImageItem {
      component.addContent('image');
      const item = component.fullContent[component.fullContent.length - 1];
      item.content = content;
      return item;
    }

    function expectNoSave(): void {
      expect(firestoreMock.addNews).not.toHaveBeenCalled();
      expect(firestoreMock.updateNews).not.toHaveBeenCalled();
      expect(routerMock.navigate).not.toHaveBeenCalled();
    }

    beforeEach(() => {
      reads = [];
      originalFileReader = window.FileReader;
      window.FileReader = ControlledFileReader as unknown as typeof FileReader;
    });

    afterEach(() => {
      // Restaura inclusive o construtor original já adaptado pelo Zone.js.
      window.FileReader = originalFileReader;
    });

    it('T16 - deve impedir o salvamento durante a substituição da capa', async () => {
      component.onMainImageChange(selection('nova-capa.png'));
      expect(reads.length).toBe(1);
      await component.onSubmit();
      expectNoSave();
      finish(0, IMAGE_A);
    });

    it('T17 - deve impedir o salvamento durante a leitura de imagem interna', async () => {
      const item = imageItem();
      component.onImageUpload(item, selection('figura.png'));
      expect(reads.length).toBe(1);
      await component.onSubmit();
      expectNoSave();
      finish(0, IMAGE_A);
    });

    it('T18 - deve aguardar todas as leituras e preservar a ordem das imagens', async () => {
      const first = imageItem();
      const second = imageItem();
      component.onImageUpload(first, selection('primeira.png'));
      component.onImageUpload(second, selection('segunda.png'));
      finish(1, IMAGE_B);
      await component.onSubmit();
      expectNoSave();
      finish(0, IMAGE_A);
      await component.onSubmit();
      expect(firestoreMock.addNews).toHaveBeenCalledTimes(1);
      const payload = firestoreMock.addNews.calls.mostRecent()?.args[0];
      expect(payload?.fullContent.map((item: { content: string }) => item.content))
        .toEqual([IMAGE_A, IMAGE_B]);
    });

    it('T19 - deve ignorar conclusão obsoleta da imagem principal', () => {
      component.onMainImageChange(selection('antiga.png'));
      component.onMainImageChange(selection('recente.png'));
      finish(1, IMAGE_B);
      // Evento tardio simulado, inclusive se o leitor anterior foi cancelado.
      finish(0, IMAGE_A);
      expect(component.newsForm.get('mainImage')?.value).toBe(IMAGE_B);
      expect(component.mainImageFileName).toBe('recente.png');
    });

    it('T20 - deve ignorar conclusão obsoleta de imagem interna', () => {
      const item = imageItem();
      component.onImageUpload(item, selection('antiga.png'));
      component.onImageUpload(item, selection('recente.png'));
      finish(1, IMAGE_B);
      finish(0, IMAGE_A);
      expect(item.content).toBe(IMAGE_B);
      expect(item.fileName).toBe('recente.png');
    });

    it('T21 - não deve persistir um bloco de imagem vazio', async () => {
      imageItem();
      await component.onSubmit();
      expectNoSave();
    });

    it('T22 - deve bloquear uma substituição inválida mesmo havendo imagem anterior', async () => {
      const item = imageItem(OLD_IMAGE);
      component.onImageUpload(item, selection('invalida.txt', 'text/plain'));
      expect(item.error).toBeTruthy();
      expect(item.content).toBe(OLD_IMAGE);
      expect(reads.length).toBe(0);
      await component.onSubmit();
      expectNoSave();
    });

    it('T23 - deve preservar imagem interna anterior e informar falha de leitura', async () => {
      const item = imageItem(OLD_IMAGE);
      component.onImageUpload(item, selection('nova.png'));
      fail(0);
      expect(item.error).toBeTruthy();
      expect(item.content).toBe(OLD_IMAGE);
      await component.onSubmit();
      expectNoSave();
    });

    it('T24 - deve preservar capa anterior e informar falha de leitura', async () => {
      component.onMainImageChange(selection('nova.png'));
      fail(0);
      expect(component.mainImageError).toBeTruthy();
      expect(component.newsForm.get('mainImage')?.value).toBe(OLD_IMAGE);
      await component.onSubmit();
      expectNoSave();
    });

    it('T25 - deve liberar o salvamento após remover um bloco com leitura pendente', async () => {
      const item = imageItem();
      component.onImageUpload(item, selection('removida.png'));
      component.removeContent(0);
      finish(0, IMAGE_A);
      expect(item.content).toBe('');
      expect(component.fullContent.length).toBe(0);
      await component.onSubmit();
      expect(firestoreMock.addNews).toHaveBeenCalledTimes(1);
      const payload = firestoreMock.addNews.calls.mostRecent()?.args[0];
      expect(payload?.fullContent).toEqual([]);
    });

    it('T26 - deve preservar erro anterior quando nenhuma nova imagem for selecionada', async () => {
      const item = imageItem(OLD_IMAGE);
      component.onImageUpload(item, selection('invalida.txt', 'text/plain'));
      const error = item.error;
      expect(error).toBeTruthy();
      component.onImageUpload(item, selection());
      expect(item.error).toBe(error);
      await component.onSubmit();
      expectNoSave();
    });

    it('T27 - deve invalidar leitura anterior se a nova seleção for inválida', async () => {
      const item = imageItem(OLD_IMAGE);
      component.onImageUpload(item, selection('pendente.png'));
      component.onImageUpload(item, selection('invalida.txt', 'text/plain'));
      finish(0, IMAGE_A);
      expect(item.content).toBe(OLD_IMAGE);
      expect(item.error).toBeTruthy();
      await component.onSubmit();
      expectNoSave();
    });

    it('T28 - deve tratar interrupção da leitura sem persistir imagem incompleta', async () => {
      const item = imageItem(OLD_IMAGE);
      component.onImageUpload(item, selection('interrompida.png'));
      reads[0].abort();
      expect(item.error).toBeTruthy();
      expect(item.content).toBe(OLD_IMAGE);
      await component.onSubmit();
      expectNoSave();
    });
    it('T29 - deve refletir no estado de envio todas as leituras pendentes', () => {
      const item = imageItem(OLD_IMAGE);
      expect(component.canSubmit).toBeTrue();
      component.onMainImageChange(selection('capa.png'));
      component.onImageUpload(item, selection('figura.png'));
      expect(component.isProcessingImages).toBeTrue();
      expect(component.isImageProcessing('main')).toBeTrue();
      expect(component.isImageProcessing(item)).toBeTrue();
      expect(component.canSubmit).toBeFalse();
      finish(1, IMAGE_B);
      expect(component.isImageProcessing(item)).toBeFalse();
      expect(component.canSubmit).toBeFalse();
      finish(0, IMAGE_A);
      expect(component.isProcessingImages).toBeFalse();
      expect(component.canSubmit).toBeTrue();
      expectNoSave();
    });

    it('T30 - deve refletir blocos vazios e erros de imagem no estado de envio', () => {
      const item = imageItem();
      expect(component.hasImageValidationErrors).toBeTrue();
      expect(component.canSubmit).toBeFalse();
      component.onImageUpload(item, selection('invalida.txt', 'text/plain'));
      expect(component.hasImageValidationErrors).toBeTrue();
      expect(component.canSubmit).toBeFalse();
      component.onImageUpload(item, selection('valida.png'));
      expect(component.canSubmit).toBeFalse();
      finish(0, IMAGE_A);
      expect(component.hasImageValidationErrors).toBeFalse();
      expect(component.canSubmit).toBeTrue();
      component.onImageUpload(item, selection('outra.txt', 'text/plain'));
      expect(component.canSubmit).toBeFalse();
      component.removeContent(0);
      expect(component.canSubmit).toBeTrue();
      expectNoSave();
    });

    it('T31 - deve cancelar leituras pendentes ao destruir o componente', () => {
      const item = imageItem(OLD_IMAGE);
      component.onMainImageChange(selection('capa.png'));
      component.onImageUpload(item, selection('figura.png'));
      component.ngOnDestroy();
      expect(component.isProcessingImages).toBeFalse();
      expect(reads[0].readyState).toBe(ControlledFileReader.DONE);
      expect(reads[1].readyState).toBe(ControlledFileReader.DONE);
      finish(0, IMAGE_A);
      finish(1, IMAGE_B);
      expect(component.newsForm.get('mainImage')?.value).toBe(OLD_IMAGE);
      expect(item.content).toBe(OLD_IMAGE);
      expectNoSave();
    });

    it('T32 - deve liberar o estado de envio apos corrigir erro da capa', () => {
      component.onMainImageChange(selection('invalida.txt', 'text/plain'));
      expect(component.hasImageValidationErrors).toBeTrue();
      expect(component.canSubmit).toBeFalse();
      component.onMainImageChange(selection('valida.png'));
      expect(component.canSubmit).toBeFalse();
      finish(0, IMAGE_A);
      expect(component.mainImageError).toBeNull();
      expect(component.hasImageValidationErrors).toBeFalse();
      expect(component.canSubmit).toBeTrue();
      expectNoSave();
    });
    it('T49 - deve preservar a imagem quando a otimização não foi autorizada', () => {
      const optimizer = spyOn<any>(component, 'optimizeSelectedImage');
      component.onMainImageChange(selection('foto.jpg', 'image/jpeg'));
      const jpeg = 'data:image/jpeg;base64,AAAA';
      finish(0, jpeg);
      expect(optimizer).not.toHaveBeenCalled();
      expect(component.newsForm.get('mainImage')?.value).toBe(jpeg);
    });

    it('T50 - deve aguardar a otimização e ignorar resultado obsoleto', async () => {
      component.optimizePhotos = true;
      let resolve!: (result: ImageOptimizationResult) => void;
      const pending = new Promise<ImageOptimizationResult>(res => { resolve = res; });
      spyOn<any>(component, 'optimizeSelectedImage').and.returnValue(pending);
      const jpeg = 'data:image/jpeg;base64,AAAA';
      component.onMainImageChange(selection('antiga.jpg', 'image/jpeg'));
      finish(0, jpeg);
      expect(component.isProcessingImages).toBeTrue();
      await component.onSubmit();
      expectNoSave();
      component.onMainImageChange(selection('nova.png'));
      finish(1, IMAGE_B);
      resolve({ dataUrl: jpeg, originalBytes: 3, optimizedBytes: 3, optimized: false });
      await pending;
      expect(component.newsForm.get('mainImage')?.value).toBe(IMAGE_B);
      expect(component.mainImageFileName).toBe('nova.png');
      expect(component.canSubmit).toBeTrue();
    });

    it('T51 - deve aplicar o JPEG otimizado e atualizar a capacidade', async () => {
      component.optimizePhotos = true;
      const item = imageItem();
      const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(4000);
      const smaller = 'data:image/jpeg;base64,' + 'A'.repeat(2000);
      const result = { dataUrl: smaller, originalBytes: 3000, optimizedBytes: 1500, optimized: true };
      const pending = Promise.resolve(result);
      spyOn<any>(component, 'optimizeSelectedImage').and.returnValue(pending);
      component.onImageUpload(item, selection('foto.jpg', 'image/jpeg'));
      finish(0, jpeg);
      expect(component.isProcessingImages).toBeTrue();
      await pending;
      expect(item.content).toBe(smaller);
      expect(item.optimizationNotice).toContain('50%');
      expect(component.canSubmit).toBeTrue();
      await component.onSubmit();
      expect(firestoreMock.addNews.calls.mostRecent().args[0].fullContent[0].content).toBe(smaller);
    });

    it('T52 - deve manter o original quando a otimização falhar', async () => {
      component.optimizePhotos = true;
      const item = imageItem();
      const jpeg = 'data:image/jpeg;base64,AAAA';
      const pending = Promise.reject(new Error('Falha simulada'));
      spyOn<any>(component, 'optimizeSelectedImage').and.returnValue(pending);
      component.onImageUpload(item, selection('foto.jpg', 'image/jpeg'));
      finish(0, jpeg);
      await pending.catch(() => undefined);
      expect(item.content).toBe(jpeg);
      expect(component.isProcessingImages).toBeFalse();
      expect(component.canSubmit).toBeTrue();
    });
  });

  describe('Validação preventiva da capacidade', () => {
    const dataUrl = 'data:image/png;base64,';

    function expectNoSave(): void {
      expect(firestoreMock.addNews).not.toHaveBeenCalled();
      expect(firestoreMock.updateNews).not.toHaveBeenCalled();
      expect(routerMock.navigate).not.toHaveBeenCalled();
    }

    it('T43 - deve bloquear a criação com imagens acumuladas acima do limite', async () => {
      component.newsForm.patchValue({ mainImage: dataUrl + 'A'.repeat(400000) });
      component.fullContent = [
        { id: 'a', type: 'image', content: dataUrl + 'B'.repeat(400000) },
        { id: 'b', type: 'image', content: dataUrl + 'C'.repeat(400000) }
      ];
      expect(component.documentSize.exceedsDocumentLimit).toBeTrue();
      expect(component.canSubmit).toBeFalse();
      await component.onSubmit();
      expectNoSave();
      expect(component.isSaving).toBeFalse();
      expect(component.fullContent.length).toBe(2);
    });

    it('T44 - deve bloquear a edição acima do limite sem chamar o serviço', async () => {
      component.isEditMode = true;
      component.newsId = 'news-edit-id';
      component.newsForm.patchValue({ mainImage: dataUrl + 'A'.repeat(1100000) });
      expect(component.hasDocumentCapacityError).toBeTrue();
      await component.onSubmit();
      expectNoSave();
      expect(component.newsForm.get('mainImage')?.value.length).toBe(1100000 + dataUrl.length);
    });

    it('T45 - deve liberar e salvar após reduzir o tamanho acumulado', async () => {
      component.newsForm.patchValue({ mainImage: dataUrl + 'A'.repeat(600000) });
      component.fullContent = [{ id: 'a', type: 'image', content: dataUrl + 'B'.repeat(500000) }];
      expect(component.canSubmit).toBeFalse();
      await component.onSubmit();
      expectNoSave();
      component.removeContent(0);
      expect(component.canSubmit).toBeTrue();
      await component.onSubmit();
      expect(firestoreMock.addNews).toHaveBeenCalledTimes(1);
      expect(routerMock.navigate).toHaveBeenCalledTimes(1);
    });

    it('T46 - deve respeitar o limite preventivo e sua margem de segurança', async () => {
      const original = component.documentSize.estimatedBytes;
      const current = component.newsForm.get('mainImage')?.value as string;
      const atLimit = current + 'A'.repeat(NEWS_DOCUMENT_SAFE_LIMIT - original);
      component.newsForm.patchValue({ mainImage: atLimit });
      expect(component.documentSize.estimatedBytes).toBe(NEWS_DOCUMENT_SAFE_LIMIT);
      expect(component.canSubmit).toBeTrue();
      component.newsForm.patchValue({ mainImage: atLimit + 'A' });
      expect(component.documentSize.exceedsDocumentLimit).toBeFalse();
      expect(component.hasDocumentCapacityError).toBeTrue();
      await component.onSubmit();
      expectNoSave();
    });

    it('T47 - deve recalcular a capacidade quando texto, fonte ou link mudar', () => {
      component.fullContent = [{ id: 'a', type: 'image', content: dataUrl + 'AAAA' }];
      const initial = component.documentSize.estimatedBytes;
      component.fullContent[0].imageSource = 'ação';
      expect(component.documentSize.estimatedBytes).toBe(initial + 6);
      component.fullContent[0].imageSourceLink = 'https://example.com';
      const withLink = component.documentSize.estimatedBytes;
      expect(withLink).toBe(initial + 6 + 19);
      component.newsForm.patchValue({ summaryTitle: component.newsForm.value.summaryTitle + '😀' });
      expect(component.documentSize.estimatedBytes).toBe(withLink + 4);
    });

    it('T48 - deve preservar o payload e atualizar a notícia dentro do limite', async () => {
      component.isEditMode = true;
      component.newsId = 'abc';
      component.fullContent = [{ id: 'local', type: 'image', content: dataUrl + 'AAAA',
        imageSource: 'Arquivo do Museu', imageSourceLink: 'https://example.com' }];
      const size = component.documentSize;
      expect(component.documentSize).toBe(size);
      expect(component.canSubmit).toBeTrue();
      await component.onSubmit();
      expect(firestoreMock.updateNews).toHaveBeenCalledTimes(1);
      const [id, payload] = firestoreMock.updateNews.calls.mostRecent().args;
      expect(id).toBe('abc');
      expect(payload.fullContent).toEqual([{ type: 'image', content: dataUrl + 'AAAA',
        imageSource: 'Arquivo do Museu', imageSourceLink: 'https://example.com' }]);
      expect(measureNewsDocument(payload, id)).toEqual(size);
      expect(firestoreMock.addNews).not.toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Estimativa de capacidade do documento de noticias', () => {
  const dataUrl = 'data:image/png;base64,';
  const news = (mainImage = dataUrl + 'AAAA'): NewsSizePayload => ({
    summary: { title: 'Teste', description: 'Descricao de teste', category: 'Noticias',
      mainImage, writer: 'Redator' },
    fullContent: []
  });

  it('T33 - deve contabilizar strings UTF-8, inclusive acentos e emoji', () => {
    expect(stringStorageBytes('')).toBe(1);
    expect(stringStorageBytes('abc')).toBe(4);
    expect(stringStorageBytes('ação')).toBe(7);
    expect(stringStorageBytes('😀')).toBe(5);
  });

  it('T34 - deve reproduzir o exemplo oficial de documento com 147 bytes', () => {
    expect(documentStorageBytes(['users', 'jeff', 'tasks', 'my_task_id'], {
      type: 'Personal', done: false, priority: 1, description: 'Learn Cloud Firestore'
    })).toBe(147);
  });

  it('T35 - deve contabilizar mapas, arrays e campos escalares', () => {
    expect(valueStorageBytes({ x: 'a' })).toBe(36);
    expect(valueStorageBytes(['a', true, null, 1])).toBe(12);
    expect(valueStorageBytes([])).toBe(0);
  });

  it('T36 - deve incluir texto, fonte e link no tamanho total', () => {
    const payload = news();
    const before = measureNewsDocument(payload);
    payload.fullContent.push({ type: 'text', content: 'Computação 😀' });
    payload.fullContent.push({ type: 'image', content: dataUrl + 'AAAA',
      imageSource: 'Arquivo do Museu', imageSourceLink: 'https://example.com' });
    const after = measureNewsDocument(payload);
    expect(after.estimatedBytes).toBeGreaterThan(before.estimatedBytes);
    expect(after.imageValueBytes).toBe(2 * stringStorageBytes(dataUrl + 'AAAA'));
    payload.fullContent[1].imageSourceLink += '/fonte';
    expect(measureNewsDocument(payload).estimatedBytes - after.estimatedBytes).toBe(6);
  });

  it('T37 - deve demonstrar que arquivo de 1 MiB em Base64 excede a capacidade', () => {
    const chars = 4 * Math.ceil(FIRESTORE_DOCUMENT_LIMIT / 3);
    const result = measureNewsDocument(news(dataUrl + 'A'.repeat(chars)));
    expect(result.exceedsDocumentLimit).toBeTrue();
    expect(result.exceedsFieldLimit).toBeTrue();
    expect(result.remainingBytes).toBeLessThan(0);
  });

  it('T38 - deve detectar excesso acumulado com imagens individualmente menores', () => {
    const payload = news(dataUrl + 'A'.repeat(400000));
    payload.fullContent.push({ type: 'image', content: dataUrl + 'B'.repeat(400000) });
    expect(measureNewsDocument(payload).exceedsDocumentLimit).toBeFalse();
    payload.fullContent.push({ type: 'image', content: dataUrl + 'C'.repeat(400000) });
    expect(measureNewsDocument(payload).exceedsDocumentLimit).toBeTrue();
  });

  it('T39 - deve distinguir o limite do documento do limite do valor de campo', () => {
    const payload = news();
    const initial = measureNewsDocument(payload);
    payload.summary.mainImage += 'A'.repeat(FIRESTORE_DOCUMENT_LIMIT - initial.estimatedBytes);
    const atLimit = measureNewsDocument(payload);
    expect(atLimit.estimatedBytes).toBe(FIRESTORE_DOCUMENT_LIMIT);
    expect(atLimit.exceedsDocumentLimit).toBeFalse();
    payload.summary.mainImage += 'A';
    expect(measureNewsDocument(payload).exceedsDocumentLimit).toBeTrue();
    expect(FIRESTORE_FIELD_LIMIT).toBe(1048487);
    expect(measureNewsDocument(news(dataUrl + 'A'.repeat(FIRESTORE_FIELD_LIMIT))).exceedsFieldLimit).toBeTrue();
  });

  it('T40 - deve considerar o tamanho real do ID na edicao', () => {
    const payload = news();
    expect(measureNewsDocument(payload, 'abc').estimatedBytes).toBe(
      measureNewsDocument(payload).estimatedBytes - 17);
  });

  it('T41 - deve estimar a ocupacao das duas imagens do caso investigado', () => {
    const payload = news(dataUrl + 'A'.repeat(582262 - dataUrl.length));
    payload.fullContent.push({ type: 'image', content: dataUrl + 'B'.repeat(227498 - dataUrl.length) });
    const result = measureNewsDocument(payload);
    expect(result.imageValueBytes).toBe(809762);
    expect(result.imageValueBytes / FIRESTORE_DOCUMENT_LIMIT * 100).toBeCloseTo(77.22, 2);
    expect(result.estimatedBytes).toBeGreaterThan(result.imageValueBytes);
    expect(result.exceedsDocumentLimit).toBeFalse();
  });

  it('T42 - deve preservar a entrada e produzir a mesma estimativa em chamadas repetidas', () => {
    const payload = news();
    payload.fullContent.push({ type: 'image', content: dataUrl + 'AAAA' });
    const before = JSON.stringify(payload);
    const first = measureNewsDocument(payload);
    expect(measureNewsDocument(payload)).toEqual(first);
    expect(JSON.stringify(payload)).toBe(before);
  });
});


describe('Otimização opcional de fotografias', () => {
  const prefix = 'data:image/jpeg;base64,';

  it('T53 - deve calcular bytes binários incluindo padding Base64', () => {
    expect(dataUrlBinaryBytes(prefix + 'AQ==')).toBe(1);
    expect(dataUrlBinaryBytes(prefix + 'AQI=')).toBe(2);
    expect(dataUrlBinaryBytes(prefix + 'AQID')).toBe(3);
  });

  it('T54 - deve manter candidatos maiores ou com ganho insuficiente', () => {
    const original = prefix + 'A'.repeat(400);
    expect(chooseSmallerJpeg(original, prefix + 'A'.repeat(500)).dataUrl).toBe(original);
    expect(chooseSmallerJpeg(original, prefix + 'A'.repeat(380)).optimized).toBeFalse();
    expect(chooseSmallerJpeg(original, prefix + 'A'.repeat(200)).optimized).toBeTrue();
  });

  it('T55 - deve preservar PNG e WebP sem conversão', async () => {
    for (const mime of ['image/png', 'image/webp']) {
      const original = `data:${mime};base64,AAAA`;
      expect((await optimizeJpeg(original)).dataUrl).toBe(original);
    }
  });

  it('T56 - deve manter o original se a decodificação falhar', async () => {
    const original = prefix + 'AAAA';
    expect((await optimizeJpeg(original)).dataUrl).toBe(original);
  });

  it('T57 - deve produzir um JPEG menor sem alterar as dimensões', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.createImageData(canvas.width, canvas.height);
    let seed = 12345;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      pixels.data[i] = seed & 255;
      pixels.data[i + 1] = (seed >>> 8) & 255;
      pixels.data[i + 2] = (seed >>> 16) & 255;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const original = canvas.toDataURL('image/jpeg', 1);
    const result = await optimizeJpeg(original);
    expect(result.optimized).toBeTrue();
    expect(result.optimizedBytes).toBeLessThan(result.originalBytes);
    const decoded = new Image();
    decoded.src = result.dataUrl;
    await decoded.decode();
    expect(decoded.naturalWidth).toBe(640);
    expect(decoded.naturalHeight).toBe(480);
  });
});
