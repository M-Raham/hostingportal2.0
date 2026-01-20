"use client";

import Image from "next/image";

export default function ConsoleNav({ userName }: { userName: string }) {
  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6">
      <Image
        src="/Charm.png"
        width={100}
        height={100}
        alt="Logo"
        className="object-contain"
        priority
      />
      <div className="flex items-center gap-2 bg-gray-100 text-gray-700 px-3 py-1 rounded-full text-sm font-medium">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gray-300 text-xs font-semibold">
          {initials}
        </span>
        <span className="max-w-[180px] truncate">{userName}</span>
      </div>
    </header>
  );
}
