"use client";

import type { AiChat } from "@/lib/seller-hub/client-api";
import { createContext, createElement, useContext, useState, type ReactNode } from "react";

/** В демо настройки живут только в состоянии компонентов, без доступа к профилю. */
export const SellerHubDemoContext = createContext(false);
export function useSellerHubDemo() { return useContext(SellerHubDemoContext); }

const Chats = createContext<{
  rows: AiChat[];
  save: (chat: AiChat) => void;
  remove: (id?: string) => void;
} | null>(null);

export function DemoChatsProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<AiChat[]>([]);
  const save = (chat: AiChat) => setRows(old => [chat, ...old.filter(c => c.id !== chat.id)]);
  const remove = (id?: string) => setRows(old => id ? old.filter(c => c.id !== id) : []);
  return createElement(Chats.Provider, { value: { rows, save, remove } }, children);
}
export function useDemoChats() { return useContext(Chats); }
