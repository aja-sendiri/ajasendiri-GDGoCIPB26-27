import { createContext, useContext, useEffect, useRef } from 'react';

export interface HeaderBreadcrumbDetail {
  readonly parentTo: string;
  readonly label: string;
  readonly onRename?: (nextTitle: string) => Promise<void>;
}

export interface HeaderBreadcrumbContextValue {
  readonly detail: HeaderBreadcrumbDetail | null;
  readonly setDetail: (detail: HeaderBreadcrumbDetail | null) => void;
}

export const HeaderBreadcrumbContext =
  createContext<HeaderBreadcrumbContextValue | null>(null);

export function useSetHeaderBreadcrumb(
  detail: HeaderBreadcrumbDetail | null,
): void {
  const context = useContext(HeaderBreadcrumbContext);
  const setDetail = context?.setDetail;
  const parentTo = detail?.parentTo ?? null;
  const label = detail?.label ?? null;
  const onRenameRef = useRef(detail?.onRename);

  useEffect(() => {
    onRenameRef.current = detail?.onRename;
  }, [detail?.onRename]);

  const hasRename = detail?.onRename !== undefined;

  useEffect(() => {
    if (setDetail === undefined) {
      return;
    }
    if (parentTo === null || label === null) {
      setDetail(null);
      return;
    }
    setDetail({
      parentTo,
      label,
      ...(hasRename
        ? {
            onRename: async (nextTitle: string) => {
              await onRenameRef.current?.(nextTitle);
            },
          }
        : {}),
    });
  }, [hasRename, label, parentTo, setDetail]);

  useEffect(() => {
    if (setDetail === undefined) {
      return;
    }
    return () => {
      setDetail(null);
    };
  }, [setDetail]);
}
