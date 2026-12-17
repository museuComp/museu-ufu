import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { globalInterceptor } from '@core/interceptors/global-http.interceptor';
import { SuggestionForm } from '@shared/models/suggestion.model';
import { StorageReference } from 'firebase/storage';
import { env } from '../../../../enviroment';
import { SuggestionImageStorage } from './suggestion-image-storage.service';
import { SuggestionsService } from './suggestions.service';

describe('SuggestionsService', () => {
  const endpoint = 'https://formspree.io/f/test';
  const originalEndpoint = env.SUGGESTIONS_FORMSPREE_ENDPOINT;
  const fields: Omit<SuggestionForm, 'image'> = {
    name: 'Visitante', email: 'visitante@example.org', phone: '', page: 'news', message: 'Revisar a legenda.',
  };
  const image = new File(['imagem'], 'foto.png', { type: 'image/png' });
  const file = { fullPath: 'suggestions/uid/id' } as StorageReference;
  const imageUrl = 'https://example.org/imagem';
  let http: HttpTestingController;
  let images: jasmine.SpyObj<SuggestionImageStorage>;

  beforeEach(() => {
    env.SUGGESTIONS_FORMSPREE_ENDPOINT = endpoint;
    images = jasmine.createSpyObj('SuggestionImageStorage', ['upload', 'getUrl', 'remove']);
    images.upload.and.resolveTo(file);
    images.getUrl.and.resolveTo(imageUrl);
    images.remove.and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([globalInterceptor])),
        provideHttpClientTesting(),
        { provide: SuggestionImageStorage, useValue: images },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    env.SUGGESTIONS_FORMSPREE_ENDPOINT = originalEndpoint;
    http.verify();
  });

  it('impede o upload quando falta o endpoint', async () => {
    env.SUGGESTIONS_FORMSPREE_ENDPOINT = '';
    const service = TestBed.inject(SuggestionsService);
    expect(service.configured).toBe(false);
    await expectAsync(service.send({ ...fields, image })).toBeRejected();
    expect(images.upload).not.toHaveBeenCalled();
  });

  it('envia somente os campos de texto quando não há anexo', async () => {
    const result = TestBed.inject(SuggestionsService).send({ ...fields, image: null });
    const request = http.expectOne({ method: 'POST', url: endpoint });
    expect(request.request.body).toEqual(fields);
    expect(request.request.headers.get('Accept')).toBe('application/json');
    expect(images.upload).not.toHaveBeenCalled();
    request.flush({ ok: true });
    await result;
  });

  it('aguarda o link da imagem e a confirmação do Formspree', fakeAsync(() => {
    const success = jasmine.createSpy('success');
    TestBed.inject(SuggestionsService).send({ ...fields, image }).then(success);
    http.expectNone(endpoint);
    flushMicrotasks();
    expect(images.upload).toHaveBeenCalledWith(image);
    expect(images.getUrl).toHaveBeenCalledWith(file);
    const request = http.expectOne({ method: 'POST', url: endpoint });
    expect(request.request.body).toEqual({ ...fields, imageUrl });
    expect(success).not.toHaveBeenCalled();
    request.flush({ ok: true });
    flushMicrotasks();
    expect(success).toHaveBeenCalled();
    expect(images.remove).not.toHaveBeenCalled();
  }));

  it('interrompe o envio quando o Storage recusa a imagem', async () => {
    images.upload.and.rejectWith(new Error('upload'));
    await expectAsync(TestBed.inject(SuggestionsService).send({ ...fields, image })).toBeRejected();
    expect(images.getUrl).not.toHaveBeenCalled();
    expect(images.remove).not.toHaveBeenCalled();
  });

  it('descarta a imagem quando não consegue obter o link', async () => {
    images.getUrl.and.rejectWith(new Error('url'));
    await expectAsync(TestBed.inject(SuggestionsService).send({ ...fields, image })).toBeRejected();
    expect(images.remove).toHaveBeenCalledWith(file);
  });

  it('remove a imagem se o Formspree recusar o envio', fakeAsync(() => {
    const failure = jasmine.createSpy('failure');
    TestBed.inject(SuggestionsService).send({ ...fields, image }).catch(failure);
    flushMicrotasks();
    http.expectOne(endpoint).flush({}, { status: 422, statusText: 'Unprocessable Entity' });
    flushMicrotasks();
    expect(failure).toHaveBeenCalled();
    expect(images.remove).toHaveBeenCalledWith(file);
  }));

  it('preserva o link se a conexão cair durante a confirmação', fakeAsync(() => {
    const failure = jasmine.createSpy('failure');
    TestBed.inject(SuggestionsService).send({ ...fields, image }).catch(failure);
    flushMicrotasks();
    http.expectOne(endpoint).error(new ProgressEvent('error'));
    flushMicrotasks();
    expect(failure).toHaveBeenCalled();
    expect(images.remove).not.toHaveBeenCalled();
  }));
});
