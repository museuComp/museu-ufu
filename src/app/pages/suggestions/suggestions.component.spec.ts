import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { SuggestionsComponent } from './suggestions.component';
import { SuggestionsService } from './suggestions.service';

describe('SuggestionsComponent', () => {
  const fields = { name: 'Visitante', email: 'teste@example.org', message: 'Atualizar a foto.' };
  let service: { configured: boolean; send: jasmine.Spy };

  beforeEach(() => {
    service = { configured: true, send: jasmine.createSpy('send').and.resolveTo() };
    TestBed.configureTestingModule({
      imports: [
        SuggestionsComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { defaultLang: 'en', missingHandler: { logMissingKey: false } },
        }),
      ],
      providers: [
        provideNoopAnimations(),
        { provide: SuggestionsService, useValue: service },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ page: 'news' })) } },
      ],
    });
  });

  it('desabilita o envio sem configuração', async () => {
    service.configured = false;
    const fixture = TestBed.createComponent(SuggestionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    fixture.componentInstance.form.patchValue(fields);
    await fixture.componentInstance.onSubmit();
    expect(service.send).not.toHaveBeenCalled();
  });

  it('envia uma única vez e mantém a página de origem ao reiniciar', async () => {
    const component = TestBed.createComponent(SuggestionsComponent).componentInstance;
    component.form.patchValue(fields);
    const first = component.onSubmit();
    expect(component.form.disabled).toBe(true);
    await component.onSubmit();
    await first;
    expect(service.send).toHaveBeenCalledTimes(1);
    expect(service.send).toHaveBeenCalledWith({ ...fields, phone: '', page: 'news', image: null });
    expect(component.status()).toBe('success');
    component.newSuggestion();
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
