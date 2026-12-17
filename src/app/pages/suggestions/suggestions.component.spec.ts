import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { SuggestionsComponent } from './suggestions.component';
import { SuggestionsService, SuggestionUploadError } from './suggestions.service';

describe('SuggestionsComponent', () => {
  const fields = { name: 'Visitante', email: 'teste@example.org', message: 'Atualizar a foto.' };
  let service: { localPreview: boolean; configured: boolean; send: jasmine.Spy };

  beforeEach(() => {
    service = { localPreview: false, configured: true, send: jasmine.createSpy('send').and.resolveTo() };
    TestBed.configureTestingModule({
      imports: [
        SuggestionsComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { suggestions: {
            successTitle: 'Thank you!',
            previewText: 'Localhost test complete. No data was sent.',
            successText: 'Your suggestion was sent successfully.',
          } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en', missingHandler: { logMissingKey: false } },
        }),
      ],
      providers: [
        provideNoopAnimations(),
        { provide: SuggestionsService, useValue: service },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ page: 'news' })) } },
      ],
    });
  });

  it('mostra o agradecimento local e reabre o formulário vazio sem transmitir dados', async () => {
    service.localPreview = true;
    service.configured = false;
    const fixture = TestBed.createComponent(SuggestionsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    component.form.patchValue({ ...fields, phone: '34999999999' });
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type="file"]');
    const files = new DataTransfer();
    files.items.add(new File(['imagem'], 'foto.png', { type: 'image/png' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(button.disabled).toBe(false);
    expect(component.imagePreview()).toBeTruthy();
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.form.getRawValue()).toEqual({ name: '', email: '', phone: '', page: 'general', message: '' });
    expect(component.image()).toBeNull();
    expect(component.imagePreview()).toBeNull();
    expect(input.value).toBe('');
    expect(component.status()).toBe('preview');
    const panel = fixture.nativeElement.querySelector('[role="status"]');
    expect(panel.querySelector('h2').textContent).toBe('Thank you!');
    expect(panel.querySelector('p').textContent).toContain('No data was sent.');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    panel.querySelector('button').click();
    fixture.detectChanges();
    expect(component.status()).toBe('idle');
    expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.submission-message, .ng-submitted, .mat-form-field-invalid')).toBeNull();
    expect(service.send).not.toHaveBeenCalled();
  });

  it('mostra o agradecimento só após a confirmação e mantém a página de origem ao reiniciar', async () => {
    const fixture = TestBed.createComponent(SuggestionsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    component.form.patchValue(fields);
    const first = component.onSubmit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.submission-message.success')).toBeNull();
    expect(component.form.disabled).toBe(true);
    await component.onSubmit();
    await first;
    expect(service.send).toHaveBeenCalledTimes(1);
    expect(service.send).toHaveBeenCalledWith({ ...fields, phone: '', page: 'news', image: null });
    expect(component.status()).toBe('success');
    fixture.detectChanges();
    const panel = fixture.nativeElement.querySelector('.submission-message.success');
    expect(panel.querySelector('p').textContent).toBe('Your suggestion was sent successfully.');
    panel.querySelector('button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    expect(component.form.controls.message.value).toBe('');
    expect(component.form.controls.page.value).toBe('news');
  });

  it('aguarda a remoção de um arquivo inválido antes de enviar sem imagem', async () => {
    const component = TestBed.createComponent(SuggestionsComponent).componentInstance;
    component.form.patchValue(fields);
    const input = document.createElement('input');
    input.type = 'file';
    const files = new DataTransfer();
    files.items.add(new File(['texto'], 'teste.txt', { type: 'text/plain' }));
    input.files = files.files;
    input.onchange = event => component.onImageChange(event);
    input.dispatchEvent(new Event('change'));
    await component.onSubmit();
    expect(service.send).not.toHaveBeenCalled();
    component.removeImage();
    await component.onSubmit();
    expect(service.send).toHaveBeenCalledTimes(1);
  });

  it('permite enviar sem imagem após falha de upload sem perder os campos', async () => {
    const component = TestBed.createComponent(SuggestionsComponent).componentInstance;
    const image = new File(['imagem'], 'teste.png', { type: 'image/png' });
    service.send.and.rejectWith(new SuggestionUploadError());
    component.form.patchValue(fields);
    component.image.set(image);
    await component.onSubmit();
    expect(component.status()).toBe('uploadError');
    expect(component.image()).toBe(image);
    expect(service.send).toHaveBeenCalledTimes(1);
    service.send.and.resolveTo();
    await component.sendWithoutImage();
    expect(service.send.calls.mostRecent().args[0]).toEqual({ ...fields, phone: '', page: 'news', image: null });
    expect(component.status()).toBe('success');
  });

  it('mantém os dados e o anexo para nova tentativa se o envio falhar', async () => {
    const component = TestBed.createComponent(SuggestionsComponent).componentInstance;
    const image = new File(['imagem'], 'teste.png', { type: 'image/png' });
    service.send.and.rejectWith(new Error('envio'));
    component.form.patchValue(fields);
    component.image.set(image);
    await component.onSubmit();
    expect(component.status()).toBe('error');
    expect(component.form.enabled).toBe(true);
    expect(component.form.controls.message.value).toBe(fields.message);
    expect(component.image()).toBe(image);
  });
});
