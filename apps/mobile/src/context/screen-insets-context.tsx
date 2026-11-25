import { createContext, useContext, type PropsWithChildren } from 'react';

type ScreenInsetsContextValue = {
  withTabBar: boolean;
  withHeader: boolean;
};

const ScreenInsetsContext = createContext<ScreenInsetsContextValue>({
  withTabBar: true,
  withHeader: true
});

export function ScreenInsetsProvider({
  withTabBar,
  withHeader,
  children
}: PropsWithChildren<{ withTabBar: boolean; withHeader: boolean }>) {
  return (
    <ScreenInsetsContext.Provider value={{ withTabBar, withHeader }}>{children}</ScreenInsetsContext.Provider>
  );
}

export function useScreenInsetsContext() {
  return useContext(ScreenInsetsContext);
}
