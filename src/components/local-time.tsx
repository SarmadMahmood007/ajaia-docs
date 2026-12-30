"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Shown only in the browser, because the server does not know the reader's time zone. */
export function LocalTime({ value }: { value: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
    () => "",
  );
  return <time dateTime={value}>{text}</time>;
}
