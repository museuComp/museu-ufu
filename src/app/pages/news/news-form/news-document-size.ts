/**
 * Estimativa local para a estrutura atual de noticias no Firestore Standard.
 * https://firebase.google.com/docs/firestore/storage-size
 * https://firebase.google.com/docs/firestore/quotas
 * Nao mede protobuf, indices, nem campos desconhecidos preservados em edicoes.
 */
export const FIRESTORE_DOCUMENT_LIMIT = 1024 * 1024;
export const FIRESTORE_FIELD_LIMIT = FIRESTORE_DOCUMENT_LIMIT - 89;

// Margem preventiva local; o limite oficial continua sendo 1 MiB.
export const NEWS_DOCUMENT_SAFE_LIMIT = Math.floor(FIRESTORE_DOCUMENT_LIMIT * 0.95);
export const NEWS_DOCUMENT_WARNING_LIMIT = Math.floor(FIRESTORE_DOCUMENT_LIMIT * 0.80);

export function exceedsNewsSafeLimit(size: NewsDocumentSize): boolean {
  return size.exceedsDocumentLimit || size.exceedsFieldLimit ||
    size.estimatedBytes > NEWS_DOCUMENT_SAFE_LIMIT;
}

export type SizeValue = string | number | boolean | null | SizeValue[] | SizeMap;
export interface SizeMap { [key: string]: SizeValue; }

export interface NewsSizePayload {
  summary: {
    title: string;
    description: string;
    category: string;
    mainImage: string;
    writer: string;
  };
  fullContent: Array<{
    type: 'title' | 'text' | 'image';
    content: string;
    imageSource?: string;
    imageSourceLink?: string;
  }>;
}

export interface NewsDocumentSize {
  estimatedBytes: number;
  imageValueBytes: number;
  remainingBytes: number;
  usagePercent: number;
  largestFieldValueBytes: number;
  exceedsDocumentLimit: boolean;
  exceedsFieldLimit: boolean;
}

const encoder = new TextEncoder();

/** Tamanho de uma string armazenada, nao do arquivo binario original. */
export function stringStorageBytes(value: string): number {
  return encoder.encode(value).byteLength + 1;
}

function fieldsBytes(fields: SizeMap): number {
  return Object.entries(fields).reduce((total, [name, value]) =>
    total + stringStorageBytes(name) + valueStorageBytes(value), 0);
}

/** Tipos usados no payload atual. Mapas incluem 32 bytes de overhead. */
export function valueStorageBytes(value: SizeValue): number {
  if (value === null || typeof value === 'boolean') return 1;
  if (typeof value === 'number') return 8;
  if (typeof value === 'string') return stringStorageBytes(value);
  if (Array.isArray(value)) {
    return value.reduce<number>((total, entry) => total + valueStorageBytes(entry), 0);
  }
  return 32 + fieldsBytes(value);
}

export function documentStorageBytes(pathSegments: string[], fields: SizeMap): number {
  const nameBytes = 16 + pathSegments.reduce((total, segment) =>
    total + stringStorageBytes(segment), 0);
  return nameBytes + 32 + fieldsBytes(fields);
}

/**
 * Espelha o payload normalizado do formulario. Inclui createdAt (8 bytes)
 * e order (8 bytes), mesmo se order estiver ausente, por prudencia.
 * Um ID automatico de 20 caracteres representa a criacao; para edicao,
 * fornecer o ID real. O id retornado por docData nao e um campo enviado.
 */
export function measureNewsDocument(
  news: NewsSizePayload,
  documentId = '00000000000000000000'
): NewsDocumentSize {
  const summary: SizeMap = {
    title: news.summary.title,
    description: news.summary.description,
    category: news.summary.category,
    mainImage: news.summary.mainImage,
    writer: news.summary.writer
  };
  const fullContent: SizeMap[] = news.fullContent.map(item => ({
    type: item.type,
    content: item.content,
    imageSource: item.imageSource || '',
    imageSourceLink: item.imageSourceLink || ''
  }));
  // Numeros representam apenas o tamanho de campos de 8 bytes; nao sao gravados.
  const fields: SizeMap = { summary, fullContent, createdAt: 0, order: 0 };
  const estimatedBytes = documentStorageBytes(['news', documentId], fields);
  const imageValueBytes = stringStorageBytes(news.summary.mainImage) +
    news.fullContent.filter(item => item.type === 'image').reduce((total, item) =>
      total + stringStorageBytes(item.content), 0);
  // Como os valores de mapas/arrays incluem seus descendentes, o maior campo
  // de primeiro nivel tambem cobre o tamanho de cada valor interno.
  const largestFieldValueBytes = Math.max(...Object.values(fields).map(valueStorageBytes));
  return {
    estimatedBytes,
    imageValueBytes,
    remainingBytes: FIRESTORE_DOCUMENT_LIMIT - estimatedBytes,
    usagePercent: estimatedBytes / FIRESTORE_DOCUMENT_LIMIT * 100,
    largestFieldValueBytes,
    exceedsDocumentLimit: estimatedBytes > FIRESTORE_DOCUMENT_LIMIT,
    exceedsFieldLimit: largestFieldValueBytes > FIRESTORE_FIELD_LIMIT
  };
}
