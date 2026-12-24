import { notFound } from "next/navigation";

// It only ever throws notFound(), so there is no page for instant-navigation checks to validate
export const instant = false;

// Any address no other page has, so Page not found keeps the store's header, dock and language
export default function MissingPage() {
  notFound();
}
