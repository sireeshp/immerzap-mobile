import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      // A 4xx will not change by asking again; 503 and network errors may.
      retry: (failures, error) => {
        const status = (error as { status?: number }).status;
        return failures < 2 && !(status && status >= 400 && status < 500);
      },
      refetchOnWindowFocus: false,
    },
  },
});
