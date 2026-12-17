import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { globalInterceptor } from '@core/interceptors/global-http.interceptor';
import { SuggestionForm } from '@shared/models/suggestion.model';
import { StorageReference } from 'firebase/storage';
import { SUGGESTIONS_CONFIG } from '@shared/suggestions.config';
import { Observable, of, throwError } from 'rxjs';
import { SuggestionImageStorageService } from './suggestion-image-storage.service';
import { SuggestionsService, SuggestionUploadError } from './suggestions.service';

describe('SuggestionsService', () => {
  const endpoint = 'https://formspree.io/f/test';
  const config = { visible: true, endpoint };
  const fields: Omit<SuggestionForm, 'image'> = {
    name: 'Visitante', email: 'visitante@example.org', phone: '', page: 'news', message: 'Revisar a legenda.',
  };
  const image = new File(['imagem'], 'foto.png', { type: 'image/png' });
  const file = { fullPath: 'suggestions/uid/id' } as StorageReference;
  const imageUrl = 'https://example.org/imagem';
  let http: HttpTestingController;
  let images: jasmine.SpyObj<SuggestionImageStorageService>;

  beforeEach(() => {
    config.endpoint = endpoint;
    images = jasmine.createSpyObj('SuggestionImageStorageService', ['upload', 'getUrl', 'remove']);
    images.upload.and.returnValue(of(file));
    images.getUrl.and.resolveTo(imageUrl);
    images.remove.and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([globalInterceptor])),
        provideHttpClientTesting(),
        { provide: SUGGESTIONS_CONFIG, useValue: config },
        { provide: SuggestionImageStorageService, useValue: images },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('impede o upload quando falta o endpoint', async () => {
    config.endpoint = null;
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
    images.upload.and.returnValue(throwError(() => new Error('upload')));
    await expectAsync(TestBed.inject(SuggestionsService).send({ ...fields, image })).toBeRejectedWithError(SuggestionUploadError);
    expect(images.getUrl).not.toHaveBeenCalled();
    expect(images.remove).not.toHaveBeenCalled();
  });

  it('interrompe o upload após 60 segundos sem enviar os dados ao Formspree', fakeAsync(() => {
    const cancel = jasmine.createSpy('cancel');
    images.upload.and.returnValue(new Observable<StorageReference>(() => cancel));
    const failure = jasmine.createSpy('failure');
    TestBed.inject(SuggestionsService).send({ ...fields, image }).catch(failure);
    tick(59_999);
    expect(cancel).not.toHaveBeenCalled();
    tick(1);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(failure).toHaveBeenCalledWith(jasmine.any(SuggestionUploadError));
    http.expectNone(endpoint);
  }));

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
