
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

  describe('Patch 03B - salvamento seguro', () => {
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
});