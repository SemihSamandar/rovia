import { useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_TRIP_DAYS, type Lang } from '../lib/types';
import { Button, colors } from './ui';

export { MAX_TRIP_DAYS };

const MONTHS: Record<Lang, string[]> = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  de: [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
  ],
  fr: [
    'janvier',
    'février',
    'mars',
    'avril',
    'mai',
    'juin',
    'juillet',
    'août',
    'septembre',
    'octobre',
    'novembre',
    'décembre',
  ],
  es: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
  it: [
    'gennaio',
    'febbraio',
    'marzo',
    'aprile',
    'maggio',
    'giugno',
    'luglio',
    'agosto',
    'settembre',
    'ottobre',
    'novembre',
    'dicembre',
  ],
  ru: [
    'январь',
    'февраль',
    'март',
    'апрель',
    'май',
    'июнь',
    'июль',
    'август',
    'сентябрь',
    'октябрь',
    'ноябрь',
    'декабрь',
  ],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
};
// Pazartesi ile başlar
const WEEKDAYS: Record<Lang, string[]> = {
  tr: ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'],
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  fr: ['lu', 'ma', 'me', 'je', 've', 'sa', 'di'],
  es: ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'],
  it: ['lu', 'ma', 'me', 'gi', 've', 'sa', 'do'],
  ru: ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'],
  ar: ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'],
};

const COPY: Record<
  Lang,
  { title: string; pickStart: string; pickEnd: string; confirm: string; day: string; days: string; max: string }
> = {
  tr: {
    title: 'Seyahat tarihleri',
    pickStart: 'Varış gününü seçin',
    pickEnd: 'Dönüş gününü seçin',
    confirm: 'Tarihleri onayla',
    day: 'gün',
    days: 'gün',
    max: `En fazla ${MAX_TRIP_DAYS} gün`,
  },
  en: {
    title: 'Trip dates',
    pickStart: 'Pick your arrival day',
    pickEnd: 'Pick your last day',
    confirm: 'Confirm dates',
    day: 'day',
    days: 'days',
    max: `Up to ${MAX_TRIP_DAYS} days`,
  },
  de: {
    title: 'Reisedaten',
    pickStart: 'Anreisetag wählen',
    pickEnd: 'Abreisetag wählen',
    confirm: 'Daten bestätigen',
    day: 'Tag',
    days: 'Tage',
    max: `Bis zu ${MAX_TRIP_DAYS} Tage`,
  },
  fr: {
    title: 'Dates du voyage',
    pickStart: 'Choisissez le jour d’arrivée',
    pickEnd: 'Choisissez le dernier jour',
    confirm: 'Valider les dates',
    day: 'jour',
    days: 'jours',
    max: `Jusqu’à ${MAX_TRIP_DAYS} jours`,
  },
  es: {
    title: 'Fechas del viaje',
    pickStart: 'Elige el día de llegada',
    pickEnd: 'Elige el último día',
    confirm: 'Confirmar fechas',
    day: 'día',
    days: 'días',
    max: `Hasta ${MAX_TRIP_DAYS} días`,
  },
  it: {
    title: 'Date del viaggio',
    pickStart: 'Scegli il giorno di arrivo',
    pickEnd: 'Scegli l’ultimo giorno',
    confirm: 'Conferma le date',
    day: 'giorno',
    days: 'giorni',
    max: `Fino a ${MAX_TRIP_DAYS} giorni`,
  },
  ru: {
    title: 'Даты поездки',
    pickStart: 'Выберите день приезда',
    pickEnd: 'Выберите последний день',
    confirm: 'Подтвердить даты',
    day: 'день',
    days: 'дн.',
    max: `До ${MAX_TRIP_DAYS} дней`,
  },
  ar: {
    title: 'تواريخ الرحلة',
    pickStart: 'اختر يوم الوصول',
    pickEnd: 'اختر اليوم الأخير',
    confirm: 'تأكيد التواريخ',
    day: 'يوم',
    days: 'أيام',
    max: `حتى ${MAX_TRIP_DAYS} أيام`,
  },
};

/* ---------- tarih yardımcıları (yerel saat, saat dilimi kaymasız) ---------- */

const DAY_MS = 86_400_000;

function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return Number.isNaN(date.getTime()) ? startOfToday() : date;
}

function toYmd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function startOfToday(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function diffDays(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

function sameDay(a: Date | null, b: Date | null): boolean {
  return !!a && !!b && a.getTime() === b.getTime();
}

/** Ayın haftaları: Pazartesi hizalı, boşluklar null. */
function monthWeeks(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function formatTripRange(arrival: string, days: number, lang: Lang): string {
  const start = parseYmd(arrival);
  const end = addDays(start, Math.max(1, days) - 1);
  const m = MONTHS[lang];
  const short = (d: Date) => `${d.getDate()} ${m[d.getMonth()].slice(0, 3)}`;
  const label = days === 1 ? COPY[lang].day : COPY[lang].days;
  return days <= 1 ? `${short(start)} · 1 ${label}` : `${short(start)} – ${short(end)} · ${days} ${label}`;
}

/* ---------- alan (form satırı) ---------- */

export function TripDateField({
  arrival,
  days,
  lang,
  onChange,
}: {
  arrival: string;
  days: number;
  lang: Lang;
  onChange: (v: { arrival: string; days: number }) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={COPY[lang].title}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, pressed && { borderColor: colors.accent }]}
      >
        <View style={styles.fieldIcon}>
          <Text style={styles.fieldIconText}>📅</Text>
        </View>
        <Text style={styles.fieldText}>{formatTripRange(arrival, days, lang)}</Text>
        <Text style={styles.chevron}>›</Text>
      </Pressable>

      <TripCalendarSheet
        visible={open}
        lang={lang}
        arrival={arrival}
        days={days}
        onClose={() => setOpen(false)}
        onConfirm={(v) => {
          onChange(v);
          setOpen(false);
        }}
      />
    </>
  );
}

/* ---------- seçim yardımcıları ---------- */

export interface TripRange {
  start: Date | null;
  end: Date | null;
}

/** Profildeki (varış, gün) bilgisinden takvim aralığı; geçmiş tarih bugüne çekilir. */
export function rangeFromTrip(arrival: string, days: number): TripRange {
  const today = startOfToday();
  const parsed = parseYmd(arrival);
  const start = parsed < today ? today : parsed;
  return { start, end: addDays(start, Math.min(MAX_TRIP_DAYS, Math.max(1, days)) - 1) };
}

/** Takvim aralığından (varış, gün); bitiş seçilmediyse tek gün sayılır. */
export function tripFromRange({ start, end }: TripRange): { arrival: string; days: number } | null {
  if (!start) return null;
  return { arrival: toYmd(start), days: end ? diffDays(start, end) + 1 : 1 };
}

/** Kısa yollar: bugün, yarın ya da bu hafta sonu (pazar günüyse yalnızca bugün). */
export function shortcutRange(kind: 'today' | 'tomorrow' | 'weekend'): TripRange {
  const today = startOfToday();
  if (kind === 'today') return { start: today, end: today };
  if (kind === 'tomorrow') return { start: addDays(today, 1), end: addDays(today, 1) };
  if (today.getDay() === 0) return { start: today, end: today };
  const saturday = addDays(today, 6 - today.getDay());
  return { start: saturday, end: addDays(saturday, 1) };
}

/** Yolculuğun ilk gününe kalan gün; başladıysa 0 ya da eksi. */
export const daysUntil = (arrival: string): number => diffDays(startOfToday(), parseYmd(arrival));

/* ---------- takvim (satır içi, kontrollü) ---------- */

export function TripCalendar({
  lang,
  value,
  onChange,
}: {
  lang: Lang;
  value: TripRange;
  onChange: (v: TripRange) => void;
}) {
  const today = useMemo(() => startOfToday(), []);
  const copy = COPY[lang];
  const { start, end } = value;
  const anchor = start ?? today;
  const [cursor, setCursor] = useState({ y: anchor.getFullYear(), m: anchor.getMonth() });

  const picking: 'start' | 'end' = start && !end ? 'end' : 'start';
  const weeks = useMemo(() => monthWeeks(cursor.y, cursor.m), [cursor]);
  const canGoBack = cursor.y > today.getFullYear() || (cursor.y === today.getFullYear() && cursor.m > today.getMonth());

  const shiftMonth = (delta: number) =>
    setCursor(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const isDisabled = (d: Date) => {
    if (d < today) return true;
    if (picking === 'end' && start) {
      const diff = diffDays(start, d);
      return diff >= MAX_TRIP_DAYS;
    }
    return false;
  };

  const onPick = (d: Date) => {
    // Başlangıç seçiliyorsa ya da öncesine dokunulursa yeni başlangıç olsun
    if (picking === 'start' || !start || d < start) {
      onChange({ start: d, end: null });
      return;
    }
    onChange({ start, end: d });
  };

  const selectedDays = start ? (end ? diffDays(start, end) + 1 : 1) : 0;
  const status = !start
    ? copy.pickStart
    : !end
      ? `${copy.pickEnd} · ${copy.max}`
      : formatTripRange(toYmd(start), selectedDays, lang);

  return (
    <View style={styles.calendar}>
      <Text style={styles.status}>{status}</Text>

      <View style={styles.monthRow}>
        <NavButton label="‹" disabled={!canGoBack} onPress={() => shiftMonth(-1)} />
        <Text style={styles.monthLabel}>
          {MONTHS[lang][cursor.m]} {cursor.y}
        </Text>
        <NavButton label="›" onPress={() => shiftMonth(1)} />
      </View>

      <View style={styles.week}>
        {WEEKDAYS[lang].map((w) => (
          <Text key={w} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>

      <View>
        {weeks.map((week, row) => (
          <View key={row} style={styles.week}>
        {week.map((d, col) => {
          if (!d) return <View key={`e${col}`} style={styles.cell} />;
          const disabled = isDisabled(d);
          const isStart = sameDay(d, start);
          const isEnd = sameDay(d, end);
          const inRange = !!start && !!end && d > start && d < end;
          const hasRange = !!start && !!end && !sameDay(start, end);
          return (
            <View key={d.getTime()} style={styles.cell}>
              {/* aralık bandı */}
              {(inRange || (hasRange && (isStart || isEnd))) && (
                <View
                  style={[
                    styles.band,
                    isStart && styles.bandStart,
                    isEnd && styles.bandEnd,
                    col === 0 && !isStart && styles.bandRowStart,
                    col === 6 && !isEnd && styles.bandRowEnd,
                  ]}
                />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled, selected: isStart || isEnd }}
                disabled={disabled}
                onPress={() => onPick(d)}
                style={({ pressed }) => [
                  styles.dayBtn,
                  sameDay(d, today) && !isStart && !isEnd && styles.today,
                  (isStart || isEnd) && styles.dayBtnSelected,
                  pressed && !disabled && { opacity: 0.7 },
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    disabled && styles.dayTextDisabled,
                    inRange && styles.dayTextInRange,
                    (isStart || isEnd) && styles.dayTextSelected,
                  ]}
                >
                  {d.getDate()}
                </Text>
              </Pressable>
            </View>
          );
        })}
          </View>
        ))}
      </View>

      <View style={styles.dots}>
        {Array.from({ length: MAX_TRIP_DAYS }, (_, i) => (
          <View key={i} style={[styles.dot, i < selectedDays && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

/* ---------- takvim sayfası (alt sayfa) ---------- */

function TripCalendarSheet({
  visible,
  lang,
  arrival,
  days,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  lang: Lang;
  arrival: string;
  days: number;
  onClose: () => void;
  onConfirm: (v: { arrival: string; days: number }) => void;
}) {
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<TripRange>(() => rangeFromTrip(arrival, days));
  // Her açılışta mevcut seçimle başla (takvim ayı da sıfırlansın diye key değişir)
  const [openCount, setOpenCount] = useState(0);
  const onShow = () => {
    setRange(rangeFromTrip(arrival, days));
    setOpenCount((n) => n + 1);
  };
  const result = tripFromRange(range);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={onShow}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={lang === 'tr' ? 'Kapat' : 'Close'} />
      <View style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}>
        <View style={styles.grabber} />
        <Text style={styles.sheetTitle}>{COPY[lang].title}</Text>
        <TripCalendar key={openCount} lang={lang} value={range} onChange={setRange} />
        <Button label={COPY[lang].confirm} disabled={!result} onPress={() => result && onConfirm(result)} />
      </View>
    </Modal>
  );
}

function NavButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => [styles.nav, (pressed || disabled) && { opacity: disabled ? 0.3 : 0.6 }]}
    >
      <Text style={styles.navText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 10,
  },
  fieldIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldIconText: { fontSize: 16 },
  fieldText: { flex: 1, fontSize: 16, color: colors.ink, fontWeight: '500' },
  chevron: { fontSize: 22, color: colors.muted, marginRight: 4 },

  backdrop: { flex: 1, backgroundColor: 'rgba(30,27,24,0.35)' },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 14,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line },
  calendar: { gap: 14 },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: colors.ink },
  status: { fontSize: 15, color: colors.muted },

  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthLabel: { fontSize: 17, fontWeight: '600', color: colors.ink },
  nav: {
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: { fontSize: 20, color: colors.ink, marginTop: -2 },

  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.muted },

  // Eşit bölünür: yüzdeli genişlik bazı ekranlarda yuvarlanıp yedinci günü alt satıra atıyordu.
  cell: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', top: 4, bottom: 4, left: 0, right: 0, backgroundColor: colors.accentSoft },
  bandStart: { left: '50%' },
  bandEnd: { right: '50%' },
  bandRowStart: { borderTopLeftRadius: 18, borderBottomLeftRadius: 18 },
  bandRowEnd: { borderTopRightRadius: 18, borderBottomRightRadius: 18 },
  dayBtn: { width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  dayBtnSelected: { backgroundColor: colors.brand },
  today: { borderWidth: 1.5, borderColor: colors.ink },
  dayText: { fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  dayTextDisabled: { color: colors.line },
  dayTextInRange: { color: colors.accent, fontWeight: '600' },
  dayTextSelected: { color: colors.ink, fontWeight: '700' },

  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 22, height: 4, borderRadius: 2, backgroundColor: colors.line },
  dotOn: { backgroundColor: colors.brand },
});
