"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap } from "leaflet";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export type Point = { lat: number; lng: number };
export type Place = {
  label: string;
  lat: number;
  lng: number;
  street?: string;
  city?: string;
  country?: string;
};

// Erbil, where the demo buyer lives, when there is no pin yet
const START: Point = { lat: 36.1911, lng: 44.0092 };

/**
 * The map in the add-address form: the pin stays in the centre and the map moves under it
 * (A v2 · Address, M-Address-New). Search goes through our server's Nominatim route; picking a
 * result moves the map and hands the place up so the form can fill its fields. Moving the pin
 * changes only the point (no reverse lookup, decided by the owner, 22 Dec 2026).
 */
export function MapPicker({
  value,
  onChange,
  onPlace,
  className,
}: {
  value?: Point;
  onChange: (point: Point) => void;
  onPlace: (place: Place) => void;
  className?: string;
}) {
  const t = useTranslations("Addresses");
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const changed = useRef(onChange);
  const first = useRef(value ?? START);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    changed.current = onChange;
  });

  // Leaflet needs `window`, so it loads in the browser only
  useEffect(() => {
    let gone = false;
    void import("leaflet").then(({ default: L }) => {
      if (gone || !box.current) return;
      const m = L.map(box.current, { zoomControl: false }).setView(first.current, 16);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(m);
      m.on("moveend", () => {
        const { lat, lng } = m.getCenter();
        changed.current({ lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
      });
      map.current = m;
      if (!value) changed.current(first.current);
    });
    return () => {
      gone = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is made once; later moves come from it
  }, []);

  async function search() {
    const q = query.trim();
    if (q.length < 3) return setProblem(t("searchShort"));
    setProblem("");
    // One search a second for the whole site: on "busy" wait a second and try once more
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, response } = await api.GET("/api/geocode", { params: { query: { q } } });
      if (data) return setResults(data.results);
      if (response.status !== 429 || attempt) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    setResults(null);
    setProblem(t("searchFailed"));
  }

  function pick(place: Place) {
    map.current?.setView(place, 17);
    setResults(null);
    setQuery("");
    onPlace(place);
  }

  function locate() {
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => map.current?.setView({ lat: coords.latitude, lng: coords.longitude }, 17),
      () => setProblem(t("locateFailed")),
    );
  }

  return (
    <div
      className={cn(
        "relative isolate flex-none overflow-hidden rounded-[14px] bg-soft max-md:rounded-[20px] md:border md:border-line-control",
        className,
      )}
    >
      {/* The map itself stays left to right in every language */}
      <div ref={box} dir="ltr" className="absolute inset-0 z-0" />
      <MapPin
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 z-[500] size-9 -translate-x-1/2 -translate-y-full fill-brand text-surface"
        strokeWidth={1.6}
      />
      {/* Not a form: it sits inside the address form, and forms cannot nest */}
      <div className="absolute inset-x-2.5 top-2.5 z-[600] flex flex-col gap-1.5">
        <label className="flex h-10 items-center gap-2 rounded-[12px] bg-surface px-3 shadow-float">
          <Search className="size-4 flex-none text-text-label" strokeWidth={1.8} aria-hidden />
          <input
            aria-label={t("searchMap")}
            placeholder={t("searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter searches the map instead of saving the address
              if (e.key !== "Enter") return;
              e.preventDefault();
              void search();
            }}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-text-label max-md:text-[15px]"
          />
        </label>
        {problem && (
          <p
            role="alert"
            className="self-start rounded-sm bg-surface px-2.5 py-1 text-xs font-semibold text-error-text"
          >
            {problem}
          </p>
        )}
        {results && (
          <ul className="max-h-36 overflow-y-auto rounded-[12px] bg-surface p-1 shadow-float">
            {results.length === 0 && (
              <li className="px-3 py-2 text-[13px] text-text-label">{t("noPlaces")}</li>
            )}
            {results.map((place) => (
              <li key={`${place.lat},${place.lng}`}>
                <button
                  type="button"
                  onClick={() => pick(place)}
                  className="w-full cursor-pointer rounded-sm px-3 py-2 text-start text-[13px] hover:bg-soft"
                >
                  {place.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        onClick={locate}
        className="absolute end-2.5 bottom-6 z-[600] flex h-9 cursor-pointer items-center gap-1.5 rounded-[12px] bg-surface px-3 text-[12.5px] font-bold shadow-float"
      >
        <LocateFixed className="size-4" strokeWidth={1.8} aria-hidden />
        {t("useLocation")}
      </button>
      <span className="pointer-events-none absolute start-2.5 bottom-6 z-[600] rounded-[6px] bg-surface/90 px-1.5 py-0.5 text-[11px] text-text-body max-md:hidden">
        {t("dragHint")}
      </span>
    </div>
  );
}
