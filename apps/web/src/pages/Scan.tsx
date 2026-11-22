/**
 * The till experience: the camera stays open, every barcode gives a beep, a big
 * tick and a strip with the name and estimated best-before. Unknown barcodes get
 * an amber flash and a quick "what is it?" sheet; nothing of theirs is saved until
 * they're named, so walking away leaves no trace. Undo on every scan. Where it goes is a row
 * of buttons at the bottom, in reach of a thumb. Scanning is for putting shopping away: food
 * you've used or eaten is taken out from the stock row or Log food (which has its own scanner).
 */
import { darkSystemBars } from '../lib/theme';
import { useQueryClient } from '@tanstack/react-query';
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  FOOD_GROUPS,
  formatFullDate,
  formatPackSize,
  isFoodGroup,
  isShareableBarcode,
  MEAL_SLOTS,
  type MealSlot,
  type Nutrition,
  type OffMatchDto,
  type OffMatchSearchDto,
  type ProductDto,
  type ProductPhotoReadDto,
  type ScanAddResult,
  type ScanResult,
  type ScanUnknownResult,
  type StockItemDto,
} from '@snackoverflow/shared';
import { Icon, locationIcon } from '../components/Icon';
import { useMe } from '../components/Layout';
import { useLogFood } from '../components/LogFood';
import { useToast } from '../components/Toast';
import { Button, Field, Select, Sheet, TextInput, Toggle } from '../components/ui';
import { api, errorMessage, isOffline } from '../lib/api';
import { enqueueScan, type QueuedScan, removeQueued } from '../lib/offlineQueue';
import { photoBody } from '../lib/images';
import { parsePounds } from '../lib/money';
import { canShareWithOff, rememberedShare, rememberShare, shareWithOff } from '../lib/off';
import { focusCameraAt } from '../lib/native';
import { isNative } from '../lib/platform';
import { useIngredients, useLocations } from '../lib/queries';
import { beep, useBarcodeScanner } from '../scanner/useBarcodeScanner';

interface Entry {
  key: number;
  barcode: string;
  add?: ScanAddResult;
  /** Nobody knows the barcode: nothing is saved until it's named. */
  unknown?: ScanUnknownResult;
  /** Saved on the phone with no signal; sent when back online. */
  queued?: QueuedScan;
  error?: string;
  undone?: boolean;
  /** More packs of the same thing, added from the review card. */
  extra?: number;
  /** Reviewed and saved: its card is put away. */
  reviewed?: boolean;
}

const LOCATION_KEY = 'so.scan.location';
const COOLDOWN_MS = 2000;

function packLabel(p: ProductDto): string {
  const size = formatPackSize(p.packAmount, p.packUnit);
  return size ? ` ${size}` : '';
}

/** Calories as the label gives them: by the serving when it has one, else per 100g (or ml). */
function kcalLabel(p: ProductDto): string {
  const kcal = p.nutritionPer100g?.kcal;
  const per = p.displayUnit === 'ml' ? 'ml' : 'g';
  if (p.servingGrams) {
    const serving = `${Math.round(p.servingGrams * 10) / 10}${per} a serving`;
    return kcal == null ? serving : `${serving}, ${Math.round((kcal * p.servingGrams) / 100)} kcal`;
  }
  return kcal == null ? 'Calories not known' : `${Math.round(kcal)} kcal per 100${per}`;
}

function readStoredLocation(): string | null {
  try {
    return localStorage.getItem(LOCATION_KEY);
  } catch {
    return null;
  }
}

export function ScanPage() {
  const me = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const locations = useLocations().data ?? [];
  const [params] = useSearchParams();
  // Eat mode moved to Log food: old links (and notifications) open its barcode scanner instead.
  const logFood = useLogFood();
  // The camera is dark in any theme: the phone's own icons go light while it's up.
  useEffect(() => darkSystemBars(), []);
  const eatLink = params.get('mode') === 'eat';
  const eatSlot = MEAL_SLOTS.includes(params.get('slot') as MealSlot) ? (params.get('slot') as MealSlot) : undefined;
  useEffect(() => {
    if (!eatLink) return;
    navigate('/', { replace: true });
    logFood.openLog({ slot: eatSlot, scan: true });
  }, [eatLink, eatSlot, navigate, logFood]);
  const [addLocation, setAddLocation] = useState<string | null>(readStoredLocation);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [flash, setFlash] = useState<{ kind: 'ok' | 'unknown' | 'miss'; n: number } | null>(null);
  const [sheet, setSheet] = useState<'keyboard' | 'name' | 'date' | 'summary' | null>(null);
  const busy = useRef(false);
  const last = useRef<{ code: string; at: number } | null>(null);
  const nextKey = useRef(1);

  // Default to the remembered location, else the first fridge.
  const fallback = locations.find((l) => l.type === 'fridge') ?? locations[0];
  const addLocationId = locations.some((l) => l.id === addLocation) ? addLocation : (fallback?.id ?? null);
  const current = entries.find((e) => !e.undone);

  const update = (key: number, patch: Partial<Entry>) => setEntries((all) => all.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  const handleCode = useCallback(
    async (raw: string) => {
      const code = raw.trim();
      if (!code || busy.current) return;
      const now = Date.now();
      if (last.current && last.current.code === code && now - last.current.at < COOLDOWN_MS) return;
      busy.current = true;
      last.current = { code, at: now };
      const key = nextKey.current++;
      try {
        const r = await api.post<ScanResult>('/api/scan/add', { barcode: code, locationId: addLocationId ?? undefined });
        if (r.status === 'unknown') {
          // Nothing saved: it's added once it has a name.
          setEntries((all) => [{ key, barcode: code, unknown: r }, ...all]);
          beep('warn');
          setFlash({ kind: 'unknown', n: key });
          setSheet('name');
          return;
        }
        setEntries((all) => [{ key, barcode: code, add: r }, ...all]);
        beep('ok');
        setFlash({ kind: 'ok', n: key });
        void qc.invalidateQueries({ queryKey: ['stock'] });
      } catch (e) {
        if (isOffline(e)) {
          // No signal: keep the scan and send it later, like a till that keeps working offline.
          const queued = enqueueScan({ mode: 'add', barcode: code, locationId: addLocationId ?? undefined });
          beep('ok');
          setFlash({ kind: 'ok', n: key });
          setEntries((all) => [{ key, barcode: code, queued }, ...all]);
        } else {
          beep('warn');
          setFlash({ kind: 'miss', n: key });
          setEntries((all) => [{ key, barcode: code, error: errorMessage(e) }, ...all]);
        }
      } finally {
        busy.current = false;
        last.current = { code, at: Date.now() };
      }
    },
    [addLocationId, qc],
  );

  const scanning = sheet === null;
  const { videoRef, status } = useBarcodeScanner((c) => void handleCode(c), scanning);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(t);
  }, [flash]);

  const undo = async (entry: Entry) => {
    // Never saved: just put it away.
    if (entry.unknown) {
      update(entry.key, { undone: true });
      return;
    }
    if (entry.queued) {
      removeQueued(entry.queued.id);
      update(entry.key, { undone: true });
      toast.show('Removed.');
      return;
    }
    const eventId = entry.add?.change.eventId;
    if (!eventId) return;
    try {
      await api.post(`/api/events/${eventId}/undo`);
      update(entry.key, { undone: true });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      toast.show('Undone.');
    } catch (e) {
      toast.show(errorMessage(e), { tone: 'error' });
    }
  };

  /** Save what the review card changed: the name with or without its brand, and any more packs of it. */
  const saveReview = async (entry: Entry, r: { name?: string; packs: number }) => {
    if (!entry.add) return;
    try {
      let product = entry.add.product;
      if (r.name) product = await api.patch<ProductDto>(`/api/products/${product.id}`, { name: r.name });
      const item = entry.add.change.item;
      if (r.packs > 1) await api.post('/api/stock', { productId: product.id, locationId: item.locationId, count: r.packs - 1, bestBefore: item.bestBefore });
      update(entry.key, { add: { ...entry.add, product }, extra: r.packs - 1, reviewed: true });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.show(r.packs > 1 ? `Saved: ${r.packs} packs of ${product.name}.` : 'Saved.');
    } catch (e) {
      toast.show(errorMessage(e), { tone: 'error' });
    }
  };

  const live = entries.filter((e) => !e.undone && !e.error);
  const added = live.filter((e) => !e.unknown);
  const packsScanned = added.reduce((n, e) => n + 1 + (e.extra ?? 0), 0);
  // Barcodes nobody knows that haven't been named: not added.
  const needsName = live.filter((e) => e.unknown).length;
  const pickLocation = (id: string) => {
    setAddLocation(id);
    try {
      localStorage.setItem(LOCATION_KEY, id);
    } catch {
      // Remembering is a nicety.
    }
  };

  // Android app: tap the picture to focus there (a ring shows where). Buttons keep their own taps.
  const [focusAt, setFocusAt] = useState<{ x: number; y: number; n: number } | null>(null);
  const focusHere = (e: ReactPointerEvent) => {
    if (!isNative() || (e.target as HTMLElement).closest('button, a, input')) return;
    const at = { x: e.clientX, y: e.clientY, n: Date.now() };
    setFocusAt(at);
    void focusCameraAt(at.x, at.y);
    setTimeout(() => setFocusAt((f) => (f?.n === at.n ? null : f)), 900);
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-scan text-white">
      {focusAt && <span key={focusAt.n} aria-hidden className="animate-pop pointer-events-none fixed z-20 size-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/90" style={{ left: focusAt.x, top: focusAt.y }} />}
      {/* The Android app's camera is a native view behind the page; an empty <video> there shows the web view's play-button placeholder. */}
      {!isNative() && <video ref={videoRef} muted playsInline className="absolute inset-0 size-full object-cover opacity-70" aria-hidden />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" aria-hidden />

      {/* The camera's part of the screen. It gives way to the buttons below: on a short screen the frame gets shorter, the buttons never leave. */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col px-4 pt-[max(1rem,var(--safe-top))]" onPointerDown={focusHere}>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            aria-label="Close scanner"
            onClick={() => (live.length ? setSheet('summary') : navigate(-1))}
            className="inline-flex size-12 items-center justify-center rounded-full bg-white/10 backdrop-blur"
          >
            <Icon name="close" />
          </button>
          <h1 className="text-lg font-semibold">Scan shopping</h1>
        </div>

        <div className="mx-auto mt-4 flex min-h-0 w-full max-w-sm flex-1 flex-col justify-center">
        <div className="relative aspect-[3/2] max-h-full min-h-0 w-full">
          {(['left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl', 'right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl', 'bottom-0 left-0 border-b-4 border-l-4 rounded-bl-2xl', 'bottom-0 right-0 border-b-4 border-r-4 rounded-br-2xl'] as const).map((c) => (
            <span key={c} aria-hidden className={`absolute size-10 border-white ${c}`} />
          ))}
          {flash && (
            <div key={flash.n} className="absolute inset-0 flex items-center justify-center" aria-hidden>
              <span
                className={`animate-pop inline-flex size-32 items-center justify-center rounded-full ring-[14px] ${
                  flash.kind === 'ok' ? 'bg-[#22a35a] ring-[#22a35a]/30' : flash.kind === 'unknown' ? 'bg-[#e0a020] ring-[#e0a020]/30' : 'bg-[#d0453a] ring-[#d0453a]/30'
                }`}
              >
                <Icon name={flash.kind === 'ok' ? 'check' : flash.kind === 'unknown' ? 'warning' : 'close'} className="size-16" strokeWidth={3} />
              </span>
            </div>
          )}
        </div>
        </div>
        <p className="shrink-0 py-3 text-center text-[1.0625rem] text-white/80" aria-live="polite">
          {status === 'denied'
            ? 'Camera blocked. Allow camera access in your browser, or type the barcode.'
            : status === 'unavailable' || status === 'error'
              ? 'No camera here. Type the barcode instead.'
              : 'Keep scanning. Each beep adds one pack.'}
        </p>
      </div>

      <div className="relative z-10 flex shrink-0 flex-col gap-2 px-4 pb-[max(0.75rem,var(--safe-bottom))]">
        {current && !current.reviewed && (
          <ResultCard key={current.key} entry={current} onUndo={() => void undo(current)} onDate={() => setSheet('date')} onName={() => setSheet('name')} onSave={(r) => saveReview(current, r)} />
        )}
        {/* Where the next scan goes: one tap, down here by the thumb, remembered for next time. */}
        <div role="radiogroup" aria-label="Put it in" className="flex gap-1 overflow-x-auto rounded-2xl bg-white/10 p-1 backdrop-blur">
          {locations.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={l.id === addLocationId}
              onClick={() => pickLocation(l.id)}
              className={`inline-flex min-h-12 min-w-fit flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-[0.9375rem] font-semibold ${l.id === addLocationId ? 'bg-white text-[#1a1c1a]' : 'text-white'}`}
            >
              <Icon name={locationIcon(l.type)} className="size-[18px] shrink-0" />
              {l.name}
            </button>
          ))}
        </div>
        <div className="flex items-stretch gap-3">
          <div className="flex flex-1 items-center gap-3 rounded-2xl bg-white/10 px-4 py-2 backdrop-blur">
            <span className="text-3xl font-bold tabular-nums sm:text-4xl" aria-label={`${packsScanned} scanned`}>
              {packsScanned}
            </span>
            <span className="text-[0.9375rem] leading-tight text-white/80">
              scanned this session
              {needsName > 0 && (
                <>
                  <br />
                  {needsName} not added: {needsName === 1 ? 'it needs' : 'they need'} a name
                </>
              )}
            </span>
          </div>
          <button type="button" aria-label="Type a barcode" onClick={() => setSheet('keyboard')} className="inline-flex w-16 items-center justify-center rounded-2xl border border-white/30">
            <Icon name="keyboard" className="size-7" />
          </button>
          <button type="button" onClick={() => (live.length ? setSheet('summary') : navigate('/stock'))} className="min-h-14 rounded-2xl bg-accent px-7 text-xl font-semibold text-accent-ink">
            Done
          </button>
        </div>
      </div>

      <KeyboardSheet open={sheet === 'keyboard'} onClose={() => setSheet(null)} onSubmit={(code) => void handleCode(code)} />
      {current?.unknown && (
        <NameSheet
          key={current.key}
          open={sheet === 'name'}
          target={{ kind: 'new', unknown: current.unknown }}
          onClose={() => setSheet(null)}
          onAdded={(r) => {
            update(current.key, { unknown: undefined, add: r });
            void qc.invalidateQueries({ queryKey: ['stock'] });
          }}
        />
      )}
      {current?.add && (
        <NameSheet
          key={current.key}
          open={sheet === 'name'}
          target={{ kind: 'size', product: current.add.product }}
          onClose={() => setSheet(null)}
          onSized={(p) => {
            const add = current.add;
            if (!add) return;
            update(current.key, { add: { ...add, product: p } });
            void api
              .get<{ item: StockItemDto }>(`/api/stock/${add.change.item.id}`)
              .then(({ item }) => update(current.key, { add: { ...add, product: p, change: { ...add.change, item } } }))
              .catch(() => undefined);
          }}
        />
      )}
      {current?.add && (
        <ScanDateSheet
          key={`date-${current.key}`}
          open={sheet === 'date'}
          item={current.add.change.item}
          onClose={() => setSheet(null)}
          onSaved={(item) => current.add && update(current.key, { add: { ...current.add, change: { ...current.add.change, item }, estimated: false } })}
        />
      )}
      <Sheet open={sheet === 'summary'} onClose={() => setSheet(null)} title="This session">
        <ul className="mb-4 flex flex-col divide-y divide-line">
          {live.map((e) => {
            const item = e.add?.change.item ?? null;
            const name = e.add ? (e.add.product.name ?? e.barcode) : e.barcode;
            return (
              <li key={e.key}>
                {item ? (
                  <Link to={`/stock/${item.id}`} className="flex min-h-14 items-center gap-3 py-2">
                    <span className="flex-1">
                      <span className="block font-semibold">
                        {name}
                        {e.extra ? ` × ${1 + e.extra}` : ''}
                      </span>
                      <span className="block text-sm text-muted">
                        Added to {item.locationName} · best before {item.bestBefore ? formatFullDate(item.bestBefore) : 'not set'}
                      </span>
                    </span>
                    <Icon name="chevronRight" className="size-5 text-muted" />
                  </Link>
                ) : e.unknown ? (
                  <p className="py-3">
                    <span className="font-semibold">Barcode {e.barcode}</span> <span className="text-muted">not added: nobody named it</span>
                  </p>
                ) : (
                  <p className="py-3">
                    <span className="font-semibold">Barcode {e.barcode}</span> <span className="text-muted">will sync when you're online</span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mb-4 text-sm text-muted">Tap anything to fix its date or location. Changing a date teaches the app.</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setSheet(null)}>
            Keep scanning
          </Button>
          <Button variant="primary" onClick={() => navigate('/stock')}>
            Finish
          </Button>
        </div>
      </Sheet>
      <span className="sr-only">Signed in as {me.user.name}</span>
    </div>
  );
}

/** The brand as part of a scanned product's name: whether it's there now, and the name each way. */
function brandInName(product: ProductDto): { on: boolean; withBrand: string; bare: string } | null {
  const brand = product.brand?.trim();
  const name = product.name ?? '';
  if (!brand || !name || brand.length > 30) return null;
  const starts = name.toLowerCase().startsWith(`${brand.toLowerCase()} `);
  // The brand is in the name some other way ("Coca-Cola Zero"): nothing to switch.
  if (!starts && name.toLowerCase().includes(brand.toLowerCase())) return null;
  const bare = starts ? name.slice(brand.length + 1) : name;
  return { on: starts, withBrand: `${brand} ${bare}`, bare };
}

/** What a scan's review card can change before it's saved. */
interface Review {
  name?: string;
  packs: number;
}

/**
 * What the last scan did, with Undo, and a quick review: the brand in or out of the name, and
 * how many packs. Nothing here needs touching: if it scanned right, scan the next thing. Change
 * something and Save appears; saving puts the card away.
 */
function ResultCard({ entry, onUndo, onDate, onName, onSave }: { entry: Entry; onUndo: () => void; onDate: () => void; onName: () => void; onSave: (r: Review) => Promise<void> }) {
  const locations = useLocations().data ?? [];
  const [brand, setBrand] = useState<boolean | null>(null);
  const [packs, setPacks] = useState(1);
  const [saving, setSaving] = useState(false);
  let label: string;
  let labelClass = 'text-fresh-green-text';
  let title: string;
  let detail: string;
  let primary: { text: string; onClick: () => void } | null = null;
  let canUndo = true;
  let naming: ReturnType<typeof brandInName> = null;
  let reviewable = false;
  let needsSize = false;
  if (entry.queued) {
    label = 'Saved offline';
    labelClass = 'text-accent-text';
    title = `Barcode ${entry.barcode}`;
    detail = "No signal. We'll add it as soon as you're back online.";
  } else if (entry.error) {
    label = "Couldn't save that";
    labelClass = 'text-danger';
    title = entry.barcode;
    detail = entry.error;
    canUndo = false;
  } else if (entry.unknown) {
    const where = locations.find((l) => l.id === entry.unknown!.locationId)?.name ?? 'stock';
    label = 'New barcode: not added yet';
    labelClass = 'text-fresh-amber-text';
    title = `Barcode ${entry.barcode}`;
    detail = `Name it to add it to ${where}. Skip it and nothing is saved.`;
    primary = { text: 'Name it', onClick: onName };
  } else {
    const { product, change, estimated } = entry.add!;
    {
      naming = brandInName(product);
      reviewable = true;
      const name = naming && brand !== null ? (brand ? naming.withBrand : naming.bare) : product.name;
      label = `Added to ${change.item.locationName}`;
      title = `${name}${packLabel(product)}`;
      detail = `${change.item.bestBefore ? `Best before ${formatFullDate(change.item.bestBefore)}${estimated ? ' (estimated)' : ''}` : 'No best-before date'} · ${kcalLabel(product)}`;
      primary = { text: 'Change date', onClick: onDate };
      // Nobody knows how big the pack is (Open Food Facts didn't say): the amount can't be shown until it's set.
      needsSize = !product.packAmount;
    }
  }
  const brandOn = naming ? (brand ?? naming.on) : false;
  const dirty = reviewable && ((naming !== null && brandOn !== naming.on) || packs !== 1);
  const save = async () => {
    setSaving(true);
    await onSave({ name: naming && brandOn !== naming.on ? (brandOn ? naming.withBrand : naming.bare) : undefined, packs });
    setSaving(false);
  };
  const step = 'inline-flex size-10 items-center justify-center rounded-full border border-line text-lg disabled:opacity-40';
  // Kept short: on a phone it sits above the location buttons and Done, which must stay on screen.
  return (
    <div className="animate-slide-up rounded-2xl bg-card p-3 text-ink" role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold ${labelClass}`}>{label}</p>
          <p className="truncate text-lg font-semibold leading-tight">{title}</p>
          {primary && reviewable ? (
            // The date line is the way to change the date: one less button on a small screen.
            <button type="button" title={primary.text} onClick={primary.onClick} className="block max-w-full truncate text-left text-sm text-muted underline decoration-dotted underline-offset-2">
              {detail}
              <span className="sr-only">: {primary.text.toLowerCase()}</span>
            </button>
          ) : (
            <p className="truncate text-sm text-muted">{detail}</p>
          )}
        </div>
        {needsSize && !dirty && (
          <Button variant="primary" size="sm" title="The pack's size isn't known, so its amount can't be shown" onClick={onName}>
            Set size
          </Button>
        )}
        {primary && !reviewable && (
          <Button variant="primary" size="sm" onClick={primary.onClick}>
            {primary.text}
          </Button>
        )}
        {canUndo && !dirty && (
          <Button variant={entry.unknown ? 'outline' : 'danger'} size="sm" onClick={onUndo}>
            {entry.unknown ? 'Skip' : 'Undo'}
          </Button>
        )}
      </div>
      {reviewable && (
        <div className="mt-2 flex items-center gap-3 border-t border-line pt-2">
          {naming && (
            <div className="flex min-w-0 items-center gap-2">
              <Toggle checked={brandOn} onChange={setBrand} label={`${entry.add!.product.brand} in the name`} />
              <span className="text-sm">Brand</span>
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5" role="group" aria-label="How many packs">
            <button type="button" aria-label="One fewer pack" disabled={packs <= 1} onClick={() => setPacks((n) => Math.max(1, n - 1))} className={step}>
              −
            </button>
            <span className="min-w-14 text-center text-sm font-semibold tabular-nums" aria-live="polite">
              {packs} {packs === 1 ? 'pack' : 'packs'}
            </span>
            <button type="button" aria-label="One more pack" disabled={packs >= 24} onClick={() => setPacks((n) => Math.min(24, n + 1))} className={step}>
              +
            </button>
          </div>
        </div>
      )}
      {dirty && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setBrand(null);
              setPacks(1);
            }}
          >
            Cancel
          </Button>
          <Button variant="primary" disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      )}
    </div>
  );
}

function KeyboardSheet({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Type a barcode">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!code.trim()) return;
          onClose();
          onSubmit(code.trim());
          setCode('');
        }}
      >
        <Field label="Barcode" hint="The numbers under the stripes.">
          {(id) => <TextInput id={id} inputMode="numeric" autoComplete="off" autoFocus data-autofocus value={code} onChange={(e) => setCode(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" size="lg" disabled={!code.trim()}>
          Scan it
        </Button>
      </form>
    </Sheet>
  );
}

type NameTarget = { kind: 'new'; unknown: ScanUnknownResult } | { kind: 'size'; product: ProductDto };

/**
 * "What is it?": a barcode nobody knows, named, then added (product and pack together, so closing
 * it saves nothing), or the pack size of a product that has none. Asks the calories too.
 */
function NameSheet({
  open,
  target,
  onClose,
  onAdded,
  onSized,
}: {
  open: boolean;
  target: NameTarget;
  onClose: () => void;
  onAdded?: (r: ScanAddResult) => void;
  onSized?: (p: ProductDto) => void;
}) {
  const ingredients = useIngredients().data ?? [];
  const qc = useQueryClient();
  const toast = useToast();
  const me = useMe();
  const isNew = target.kind === 'new';
  const product = target.kind === 'size' ? target.product : null;
  const prefill = target.kind === 'new' ? target.unknown.prefill : null;
  const [name, setName] = useState(product?.name ?? prefill?.name ?? '');
  const [amount, setAmount] = useState(product?.packAmount ? String(product.packAmount) : prefill?.packAmount ? String(prefill.packAmount) : '');
  const [unit, setUnit] = useState(product?.packUnit ?? prefill?.packUnit ?? 'g');
  const [ingredientId, setIngredientId] = useState(product?.ingredientId ?? prefill?.ingredientId ?? '');
  const [foodGroup, setFoodGroup] = useState(product?.ownFoodGroup ?? prefill?.foodGroup ?? '');
  const [saving, setSaving] = useState(false);
  const barcodes = product?.barcodes ?? (target.kind === 'new' ? [target.unknown.barcode] : []);
  const canShare = me.features.offContribute && (product ? canShareWithOff(product, me.features) : barcodes.some(isShareableBarcode));
  const [share, setShare] = useState(() => canShare && rememberedShare());
  const [brand, setBrand] = useState(product?.brand ?? prefill?.brand ?? '');
  const shareId = useId();
  // The label's nutrition: from a photo, an Open Food Facts match, or what Open Food Facts had without a name.
  const [nutrition, setNutrition] = useState<Nutrition | null>(product?.nutritionPer100g ?? prefill?.nutritionPer100g ?? null);
  const [kcal, setKcal] = useState(() => {
    const k = (product?.nutritionPer100g ?? prefill?.nutritionPer100g)?.kcal;
    return k != null ? String(Math.round(k)) : '';
  });
  const [reading, setReading] = useState(false);
  const [fromPhoto, setFromPhoto] = useState(false);
  const readPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    try {
      const photos = await Promise.all([...files].slice(0, 4).map(photoBody));
      const r = await api.post<ProductPhotoReadDto>(product ? `/api/products/${product.id}/read-photos` : '/api/products/read-photos', { photos });
      setName(r.name);
      if (r.brand) setBrand(r.brand);
      if (r.packAmount) {
        setAmount(String(r.packAmount));
        setUnit(r.packUnit ?? 'g');
      }
      if (r.ingredientId) setIngredientId(r.ingredientId);
      setNutrition(r.nutritionPer100g);
      if (r.nutritionPer100g?.kcal != null) setKcal(String(Math.round(r.nutritionPer100g.kcal)));
      setFromPhoto(true);
    } catch (e) {
      toast.show(errorMessage(e), { tone: 'error' });
    } finally {
      setReading(false);
    }
  };
  // Not on the pack's barcode in Open Food Facts, but the same food may be there under another one: search by name and copy its details.
  const [offQuery, setOffQuery] = useState('');
  const [offBusy, setOffBusy] = useState(false);
  const [offFound, setOffFound] = useState<OffMatchSearchDto | null>(null);
  const [match, setMatch] = useState<OffMatchDto | null>(null);
  const searchOff = async () => {
    if (offQuery.trim().length < 2) return;
    setOffBusy(true);
    try {
      setOffFound(await api.get<OffMatchSearchDto>(`/api/off/matches?q=${encodeURIComponent(offQuery.trim())}`));
    } catch (e) {
      toast.show(errorMessage(e), { tone: 'error' });
    } finally {
      setOffBusy(false);
    }
  };
  const pickMatch = (m: OffMatchDto) => {
    setMatch(m);
    setName(m.name);
    setBrand(m.brand ?? '');
    if (m.packAmount) {
      setAmount(String(m.packAmount));
      setUnit(m.packUnit ?? 'g');
    }
    setIngredientId(m.ingredientId ?? '');
    setFoodGroup(m.foodGroup ?? '');
    if (m.nutritionPer100g) {
      setNutrition(m.nutritionPer100g);
      if (m.nutritionPer100g.kcal != null) setKcal(String(Math.round(m.nutritionPer100g.kcal)));
    }
    setOffFound(null);
  };
  // Suggest the ingredient from the name as it's typed (not once a match has said what it is).
  const suggestion = !match && !ingredientId && name.length >= 3 ? ingredients.find((i) => name.toLowerCase().includes(i.name.toLowerCase().replace(/s$/, ''))) : undefined;
  const chosenIngredient = ingredientId || suggestion?.id || '';
  const liquid = unit === 'ml' || unit === 'l';
  const kcalNum = kcal.trim() === '' ? null : Number(kcal);
  const kcalBad = kcalNum !== null && (!Number.isFinite(kcalNum) || kcalNum > 900);
  const save = async () => {
    setSaving(true);
    const source = match ?? prefill;
    const fields = {
      name: name.trim(),
      ...(brand.trim() ? { brand: brand.trim() } : product ? { brand: null } : {}),
      ...(source?.servingGrams ? { servingGrams: source.servingGrams } : {}),
      ...(source?.portionGrams ? { portionGrams: source.portionGrams } : {}),
      ...(source?.imageUrl ? { imageUrl: source.imageUrl } : {}),
      // The calories typed (or checked) win over what the label reading or Open Food Facts said.
      ...(kcalNum !== null ? { nutritionPer100g: { ...(nutrition ?? {}), kcal: kcalNum } } : nutrition ? { nutritionPer100g: nutrition } : {}),
      packAmount: amount ? Number(amount) : null,
      packUnit: amount ? unit : null,
      ingredientId: chosenIngredient || null,
      // A category of its own only when it isn't one of the household's foods (that has one).
      foodGroup: !chosenIngredient && isFoodGroup(foodGroup) ? foodGroup : null,
    };
    try {
      let saved: ProductDto;
      if (target.kind === 'new') {
        const r = await api.post<ScanAddResult>('/api/scan/new', { barcode: target.unknown.barcode, locationId: target.unknown.locationId, ...fields });
        saved = r.product;
        onAdded?.(r);
        toast.show(`Added. Everyone's phone will know ${saved.name} now.`);
      } else {
        saved = await api.patch<ProductDto>(`/api/products/${target.product.id}`, fields);
        onSized?.(saved);
        toast.show('Saved.');
      }
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      onClose();
      if (canShare) rememberShare(share);
      // Carries on after the sheet closes, so scanning isn't held up.
      if (share && canShare)
        shareWithOff(saved.id)
          .then((r) => {
            toast.show(r.message);
            void qc.invalidateQueries({ queryKey: ['products'] });
          })
          .catch((e: unknown) => toast.show(errorMessage(e), { tone: 'error' }));
    } catch (e) {
      toast.show(errorMessage(e), { tone: 'error' });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={isNew ? 'What is it?' : 'Pack size'}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !kcalBad) void save();
        }}
      >
        {isNew && (
          <p className="text-sm text-muted">
            {prefill ? 'Open Food Facts knows this barcode but not its name.' : 'Nobody knows this barcode yet.'} It's added once it has a name; close this and nothing is saved.
          </p>
        )}
        {me.features.ai && (
          <div className="flex flex-col gap-1">
            <label className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 font-semibold hover:bg-card-muted ${reading ? 'opacity-60' : ''}`}>
              <Icon name="camera" className="size-5" />
              {reading ? 'Reading the pack…' : fromPhoto ? 'Take another photo' : 'Take a photo of the pack'}
              <input type="file" accept="image/*" capture="environment" multiple className="sr-only" disabled={reading} onChange={(e) => void readPhotos(e.target.files)} />
            </label>
            <p className="text-sm text-muted">
              {fromPhoto
                ? `Filled in from the photo${nutrition ? ', with the label’s nutrition' : ''}. Check it, then save.`
                : 'The front, and the label with the nutrition if you can. Or type it in.'}
            </p>
          </div>
        )}
        {isNew && (
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
                Find it on Open Food Facts
                <TextInput
                  value={offQuery}
                  onChange={(e) => setOffQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    void searchOff();
                  }}
                  enterKeyHint="search"
                  placeholder="e.g. Pringles sour cream"
                />
              </label>
              <Button variant="outline" disabled={offBusy || offQuery.trim().length < 2} onClick={() => void searchOff()}>
                {offBusy ? 'Searching…' : 'Search'}
              </Button>
            </div>
            {offFound && offFound.status !== 'ok' && (
              <p className="text-sm text-muted">{offFound.status === 'busy' ? 'Open Food Facts is busy. Try again in a minute.' : "Open Food Facts can't be reached just now. Type the details in instead."}</p>
            )}
            {offFound?.status === 'ok' && offFound.results.length === 0 && <p className="text-sm text-muted">Nothing found. Try fewer words, or type the details in.</p>}
            {offFound?.status === 'ok' && offFound.results.length > 0 && (
              <ul aria-label="Open Food Facts matches" className="max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                {offFound.results.map((m) => (
                  <li key={m.barcode}>
                    <button type="button" onClick={() => pickMatch(m)} className="flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left hover:bg-card-muted">
                      <span className="font-semibold">{m.name}</span>
                      <span className="text-sm text-muted">{[m.brand, m.quantity, m.kcalPer100g != null ? `${m.kcalPer100g} kcal per 100g` : null].filter(Boolean).join(' · ') || 'Open Food Facts'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {match && <p className="text-sm text-muted">Filled in from Open Food Facts{match.nutritionPer100g ? ', with its nutrition' : ''}. Change the name if you like, then save.</p>}
          </div>
        )}
        <Field label="Name">{(id) => <TextInput id={id} data-autofocus={isNew && !me.features.ai ? true : undefined} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Greek yogurt" />}</Field>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Pack size">{(id) => <TextInput id={id} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Optional" />}</Field>
          <Field label="Unit">
            {(id) => (
              <Select id={id} value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="ml">ml</option>
                <option value="l">litres</option>
                <option value="count">items</option>
              </Select>
            )}
          </Field>
        </div>
        <Field label={`Calories per 100${liquid ? 'ml' : 'g'}`} hint="From the nutrition label. Optional, but your diary needs it." error={kcalBad ? 'That looks too high: nothing is over 900 kcal per 100g.' : null}>
          {(id) => <TextInput id={id} inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="kcal" />}
        </Field>
        <Field label="Which ingredient is it?" hint="Lets recipes find it. Leave blank for things like crisps or chocolate bars.">
          {(id) => (
            <Select id={id} value={chosenIngredient} onChange={(e) => setIngredientId(e.target.value)}>
              <option value="">None</option>
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {!chosenIngredient && (
          <Field label="Category">
            {(id) => (
              <Select id={id} value={foodGroup} onChange={(e) => setFoodGroup(e.target.value)}>
                <option value="">Not set</option>
                {FOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {canShare && (
          <div className="flex min-h-11 items-start gap-3">
            <input
              id={`${shareId}-box`}
              type="checkbox"
              aria-describedby={`${shareId}-hint`}
              className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
              checked={share}
              onChange={(e) => setShare(e.target.checked)}
            />
            <div>
              <label htmlFor={`${shareId}-box`} className="block font-medium">
                Add it to Open Food Facts too
              </label>
              <p id={`${shareId}-hint`} className="text-sm text-muted">
                Shares the name, brand and pack size, so the next person to scan it doesn't have to type them.
              </p>
            </div>
          </div>
        )}
        <Field label="Brand">{(id) => <TextInput id={id} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" size="lg" onClick={onClose}>
            {isNew ? "Don't add it" : 'Cancel'}
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={!name.trim() || saving || kcalBad}>
            {isNew ? 'Add it' : 'Save'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function ScanDateSheet({ open, item, onClose, onSaved }: { open: boolean; item: StockItemDto; onClose: () => void; onSaved: (i: StockItemDto) => void }) {
  const [value, setValue] = useState(item.bestBefore ?? '');
  const [price, setPrice] = useState('');
  const toast = useToast();
  const pricing = useMe().household.settings.pricingEnabled;
  return (
    <Sheet open={open} onClose={onClose} title="Best-before date">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const c = await api.patch<{ item: StockItemDto }>(`/api/stock/${item.id}`, { bestBefore: value || null });
            const pence = pricing ? parsePounds(price) : null;
            if (pence) await api.post(`/api/products/${item.productId}/prices`, { pricePence: pence });
            onSaved(c.item);
            toast.show("Saved. We'll use this date next time too.");
            onClose();
          } catch (err) {
            toast.show(errorMessage(err), { tone: 'error' });
          }
        }}
      >
        <Field label="Best before">{(id) => <TextInput id={id} type="date" value={value} onChange={(e) => setValue(e.target.value)} />}</Field>
        {pricing && (
          <Field label="Price paid (£)" hint="Optional.">
            {(id) => <TextInput id={id} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 1.55" />}
          </Field>
        )}
        <Button type="submit" variant="primary" size="lg">
          Save
        </Button>
      </form>
    </Sheet>
  );
}
