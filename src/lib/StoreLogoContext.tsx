import { createContext, useContext } from 'react';
import { DEFAULT_STORE_LOGO_URL } from './storeLogo';

export const StoreLogoContext = createContext<string>(DEFAULT_STORE_LOGO_URL);

export function useStoreLogo(): string {
  const ctx = useContext(StoreLogoContext);
  return ctx && ctx.trim() ? ctx : DEFAULT_STORE_LOGO_URL;
}
