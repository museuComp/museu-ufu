import { getSuggestionsConfig } from '@shared/suggestions.config';

describe('Disponibilidade das sugestões', () => {
  const site = 'museu.facom.ufu.br';
  const endpoint = 'https://formspree.io/f/test';
  const settings = { SUGGESTIONS_ENABLED: true, SUGGESTIONS_FORMSPREE_ENDPOINT: endpoint };

  it('mantém a prévia local sem envio, mesmo com o endpoint ativo', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      for (const enabled of [false, true]) {
        expect(getSuggestionsConfig(host, { ...settings, SUGGESTIONS_ENABLED: enabled }))
          .toEqual({ localPreview: true, visible: true, endpoint: null });
      }
    }
  });

  it('oculta a página fora do localhost enquanto o recurso estiver desativado', () => {
    expect(getSuggestionsConfig(site, { ...settings, SUGGESTIONS_ENABLED: false }))
      .toEqual({ localPreview: false, visible: false, endpoint: null });
  });

  it('não libera a página se faltar um endpoint válido', () => {
    for (const url of ['', '/pt-br/suggestions', 'https://example.org/f/test']) {
      const config = { ...settings, SUGGESTIONS_FORMSPREE_ENDPOINT: url };
      expect(getSuggestionsConfig(site, config)).toEqual({ localPreview: false, visible: false, endpoint: null });
      expect(getSuggestionsConfig('localhost', config)).toEqual({ localPreview: true, visible: true, endpoint: null });
    }
  });

  it('habilita o formulário com o recurso ativo e o endpoint configurado', () => {
    expect(getSuggestionsConfig(site, settings)).toEqual({ localPreview: false, visible: true, endpoint });
  });
});
