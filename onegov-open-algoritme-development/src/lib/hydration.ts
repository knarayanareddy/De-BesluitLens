"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * True once the tree has hydrated on the client.
 *
 * Lets views restore browser-local state (localStorage) without an effect:
 * the server render and the hydration render both see `false`, so the markup
 * matches; after hydration React re-renders with `true`, and the view can mount
 * its stored state as *initial* state. That avoids mutating state inside
 * `useEffect`, which the React Compiler lint rules correctly flag as a
 * cascading-render hazard.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
