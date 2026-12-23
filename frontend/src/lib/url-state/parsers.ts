import {
  createParser,
  debounce,
  parseAsStringLiteral,
  type Options,
  type SingleParserBuilder,
} from 'nuqs';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const ALLOWED_PAGE_LIMITS = [20, 50, 100] as const;
export const DEFAULT_SEARCH_DEBOUNCE_MS = 250;
export const DEFAULT_SEARCH_MAX_LENGTH = 100;

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export const SEARCH_URL_OPTIONS: Options = {
  limitUrlUpdates: debounce(DEFAULT_SEARCH_DEBOUNCE_MS),
  history: 'replace',
};

const STRICT_POSITIVE_INT_PATTERN = /^\d+$/;
const UUID_V1_TO_V5_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function stripControlChars(value: string): string {
  let result = '';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      result += ' ';
      continue;
    }
    result += value[index];
  }
  return result;
}

export function sanitizeSearchParam(
  raw: string,
  maxLength = DEFAULT_SEARCH_MAX_LENGTH,
): string {
  const safeMax = Number.isFinite(maxLength) && maxLength > 0 ? Math.trunc(maxLength) : 0;
  if (safeMax === 0) {
    return '';
  }
  return stripControlChars(raw).replace(/\s+/g, ' ').trim().slice(0, safeMax);
}

export function normalizeUuidParam(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!UUID_V1_TO_V5_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed.toLowerCase();
}

export function isValidUuidParam(value: string): boolean {
  return normalizeUuidParam(value) !== null;
}

export const pageParser = createParser<number>({
  parse: (query) => {
    const trimmed = query.trim();
    if (!STRICT_POSITIVE_INT_PATTERN.test(trimmed)) {
      return null;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(parsed) || parsed < DEFAULT_PAGE) {
      return null;
    }
    return parsed;
  },
  serialize: (value) => {
    if (!Number.isFinite(value)) {
      return String(DEFAULT_PAGE);
    }
    const normalized = Math.trunc(value);
    return String(normalized >= DEFAULT_PAGE ? normalized : DEFAULT_PAGE);
  },
})
  .withDefault(DEFAULT_PAGE)
  .withOptions({ clearOnDefault: true });

export function createLimitParser<const TLimit extends number>(
  allowed: readonly TLimit[],
  defaultLimit: TLimit,
) {
  return createParser<TLimit>({
    parse: (query) => {
      const trimmed = query.trim();
      if (!STRICT_POSITIVE_INT_PATTERN.test(trimmed)) {
        return null;
      }
      const parsed = Number.parseInt(trimmed, 10);
      if (!Number.isSafeInteger(parsed)) {
        return null;
      }
      const matched = allowed.find((item) => item === parsed);
      return matched ?? null;
    },
    serialize: (value) => {
      const matched = allowed.find((item) => item === value);
      return String(matched ?? defaultLimit);
    },
  })
    .withDefault(defaultLimit)
    .withOptions({ clearOnDefault: true });
}

export const defaultLimitParser = createLimitParser(ALLOWED_PAGE_LIMITS, DEFAULT_LIMIT);

export const searchQueryParser = createParser<string>({
  parse: (query) => sanitizeSearchParam(query),
  serialize: (value) => sanitizeSearchParam(value),
})
  .withDefault('')
  .withOptions({ clearOnDefault: true });

export const sortOrderParser = parseAsStringLiteral(SORT_ORDERS)
  .withDefault('desc')
  .withOptions({ clearOnDefault: true });

export function createSortByParser<const TSort extends string>(
  allowed: readonly TSort[],
  defaultSortBy: TSort,
) {
  return parseAsStringLiteral(allowed)
    .withDefault(defaultSortBy)
    .withOptions({ clearOnDefault: true });
}

export function createEnumFilterParser<const TFilter extends string>(
  allowed: readonly TFilter[],
  defaultValue: TFilter,
) {
  return parseAsStringLiteral(allowed)
    .withDefault(defaultValue)
    .withOptions({ clearOnDefault: true });
}

export const uuidParamParser: SingleParserBuilder<string> = createParser<string>({
  parse: (query) => normalizeUuidParam(query),
  serialize: (value) => normalizeUuidParam(value) ?? '',
}).withOptions({ clearOnDefault: true });

export function withPageReset<TPatch extends Record<string, unknown>>(
  patch: TPatch,
): TPatch & { readonly page: number } {
  return {
    ...patch,
    page: DEFAULT_PAGE,
  };
}

export interface ListQueryParsersConfig<
  TLimit extends number,
  TSort extends string,
  TFilters extends Record<string, SingleParserBuilder<string>>,
> {
  readonly limits: readonly TLimit[];
  readonly defaultLimit: TLimit;
  readonly sortFields: readonly TSort[];
  readonly defaultSort: TSort;
  readonly defaultOrder?: SortOrder;
  readonly filters?: TFilters;
}

export function createListQueryParsers<
  const TLimit extends number,
  const TSort extends string,
  const TFilters extends Record<string, SingleParserBuilder<string>> = Record<never, never>,
>(config: ListQueryParsersConfig<TLimit, TSort, TFilters>) {
  const baseParsers = {
    q: searchQueryParser,
    page: pageParser,
    limit: createLimitParser(config.limits, config.defaultLimit),
    sort: createSortByParser(config.sortFields, config.defaultSort),
    order: parseAsStringLiteral(SORT_ORDERS)
      .withDefault(config.defaultOrder ?? 'desc')
      .withOptions({ clearOnDefault: true }),
  };

  if (config.filters === undefined) {
    return baseParsers;
  }

  return {
    ...baseParsers,
    ...config.filters,
  };
}
