/** Páginas do portal que podem receber sugestões, com a chave de tradução do nome exibido. */
export const SUGGESTION_PAGE_LABELS = {
  general: 'suggestions.generalPage',
  home: 'breadcrumb.home',
  about: 'breadcrumb.about',
  norms: 'breadcrumb.norms',
  resources: 'breadcrumb.resources',
  personalities: 'breadcrumb.personalities',
  news: 'breadcrumb.news',
  tour: 'breadcrumb.tour',
  games: 'breadcrumb.games.title',
  magazine: 'breadcrumb.magazine',
  videos: 'breadcrumb.videos',
  donations: 'breadcrumb.donations',
  accessibility: 'breadcrumb.accessibility',
  statistics: 'breadcrumb.statistics',
} as const;

export type SuggestionPage = keyof typeof SUGGESTION_PAGE_LABELS;
export const SUGGESTION_PAGES = Object.keys(SUGGESTION_PAGE_LABELS) as SuggestionPage[];

/** Limites do formulário compartilhados entre a validação e as mensagens exibidas. */
export const SUGGESTION_LIMITS = {
  nameMax: 100,
  /** Quantidade de dígitos aceita no telefone, com ou sem DDI e DDD. */
  phoneMinDigits: 8,
  phoneMaxDigits: 15,
  messageMin: 10,
  messageMax: 2000,
  imageMaxMb: 5,
  imageTypes: ['image/png', 'image/jpeg', 'image/webp'],
} as const;

/** Dados enviados pelo visitante; é o contrato que o backend de sugestões vai receber. */
export interface SuggestionForm {
  name: string;
  email: string;
  /** Telefone opcional; chega vazio quando o visitante não informa. */
  phone: string;
  page: SuggestionPage;
  message: string;
  /** Captura de tela ou imagem opcional que ilustra a sugestão. */
  image: File | null;
}

/** Confere se um valor recebido pela URL corresponde a uma página conhecida. */
export function isSuggestionPage(value: string | null | undefined): value is SuggestionPage {
  return !!value && Object.hasOwn(SUGGESTION_PAGE_LABELS, value);
}

/**
 * Descobre a página atual a partir da URL, ignorando o idioma, subrotas e parâmetros.
 * @example
 * pageFromUrl('/pt-br/news/detail/abc') // 'news'
 * pageFromUrl('/en') // 'home'
 */
export function pageFromUrl(url: string): SuggestionPage {
  const [, section] = url.split(/[?#]/)[0].split('/').filter(Boolean);
  if (!section) return 'home';
  return isSuggestionPage(section) ? section : 'general';
}
