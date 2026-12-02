"use client";
// Registers the service worker in production only (it would fight hot reload in dev).
import { useEffect } from "react";
import { BASE_PATH } from "@/lib/config";

export default function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/`, updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
