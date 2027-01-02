import { createContext, useContext } from 'react';

type RouteLoadingContextValue = {
  skipNextRouteLoader: () => void;
  clearRouteLoaderSkip: () => void;
  shouldSkipRouteLoader: boolean;
};

const noop = () => undefined;

export const RouteLoadingContext = createContext<RouteLoadingContextValue>({
  skipNextRouteLoader: noop,
  clearRouteLoaderSkip: noop,
  shouldSkipRouteLoader: false,
});

export const useRouteLoading = () => useContext(RouteLoadingContext);
