
"use client";

import Link from "next/link";
import { useState } from "react";
import SignOutButton from "../sign-out-button";

const links = [
  { href: "/", label: "Home" },
  { href: "/profile", label: "Profile" },
  { href: "/recommend", label: "Suggestions" },
  { href: "/chat", label: "Chat" },
  { href: "/ask", label: "Ask a question" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="border-b border-gray-200 bg-white">
      <nav className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-bold text-red-700">
          PeerConnect
        </Link>

        {/* Desktop menu */}
        <ul className="hidden gap-6 md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="text-sm font-medium text-gray-700 hover:text-red-700"
              >
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <SignOutButton />
          </li>
        </ul>

        {/* Phone menu button */}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
          aria-expanded={open}
          className="rounded border border-gray-300 px-3 py-1 text-sm md:hidden"
        >
          {open ? "Close" : "Menu"}
        </button>
      </nav>

      {/* Phone dropdown */}
      {open && (
        <ul className="border-t border-gray-200 px-4 py-2 md:hidden">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                onClick={() => setOpen(false)}
                className="block py-2 text-sm font-medium text-gray-700 hover:text-red-700"
              >
                {link.label}
              </Link>
            </li>
          ))}
          <li className="py-2">
            <SignOutButton />
          </li>
        </ul>
      )}
    </header>
  );
}
