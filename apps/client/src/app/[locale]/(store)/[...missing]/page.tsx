import { notFound } from "next/navigation";

// Any address no other page has, so Page not found keeps the store's header, dock and language
export default function MissingPage() {
  notFound();
}
