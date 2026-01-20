"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          // solid white for all variants
          "--normal-bg": "#fff",
          "--success-bg": "#fff",
          "--error-bg": "#fff",
          "--warning-bg": "#fff",
          // dark text + subtle border
          "--normal-text": "#111827",
          "--success-text": "#111827",
          "--error-text": "#111827",
          "--warning-text": "#111827",
          "--normal-border": "#e5e7eb",
          "--success-border": "#e5e7eb",
          "--error-border": "#e5e7eb",
          "--warning-border": "#e5e7eb",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
