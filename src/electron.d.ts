interface Window {
  fiwords?: {
    openLookup: (word?: string) => void;
    closeSelf: () => void;
    notifyReady: () => void;
    showSelf?: () => void;
    onLookupInit: (cb: (word: string) => void) => () => void;
    startSyncServer: (data: unknown) => Promise<{ ok: boolean; url?: string }>;
    stopSyncServer: () => Promise<{ ok: boolean }>;
  };
  __fiwordsCurrentBookId?: string | null;
}
