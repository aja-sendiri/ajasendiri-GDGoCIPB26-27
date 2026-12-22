import { createContext, useContext } from 'react';

export interface InputOTPMeta {
  readonly isInvalid: boolean;
  readonly isDisabled: boolean;
}

export const InputOTPMetaContext = createContext<InputOTPMeta>({
  isInvalid: false,
  isDisabled: false,
});

export function useInputOTPMeta(): InputOTPMeta {
  return useContext(InputOTPMetaContext);
}
