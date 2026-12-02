"use client";
// True after the first client render. Pages are pre-rendered at build time, where there is no
// localStorage; components read device data during render only once this is true.
import { useSyncExternalStore } from "react";

const noop = () => () => {};
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);
