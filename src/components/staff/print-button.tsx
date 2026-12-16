"use client";
import { Printer } from "lucide-react";
import type { ReactNode } from "react";
export const PrintButton = ({ children }: { children: ReactNode }) => <button className="btn btn-primary" onClick={() => window.print()}><Printer className="size-5" aria-hidden />{children}</button>;
