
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
});
