import { router } from "expo-router";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { placeArt } from "../components/placeArt";
import { Button, Muted, Screen, Title, colors } from "../components/ui";
import { formatClock } from "../lib/geo";
import { contentLang } from "../i18n/langs";
import { useApp } from "../state/AppState";


export default function PlanScreen() {
  const { t, plan, profile, approveDay } = useApp();
  const lang = contentLang(profile.lang);

  return (
    <Screen>
      <Title>{t.planTitle}</Title>
      <Muted>{t.planNote}</Muted>
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 40 }}>
        {plan.map((d) => (
          <View key={d.day} style={styles.card}>
            <Text style={styles.day}>
              {t.day} {d.day}
              {d.title ? <Text style={styles.dayTitle}>{`  ·  ${d.title}`}</Text> : null}
            </Text>
            {!!d.summary && <Text style={styles.summary}>{d.summary}</Text>}
            {d.stops.map((s, i) => (
              <View key={s.poi.id} style={styles.stop}>
                <Text style={styles.time}>{formatClock(s.arriveAt)}</Text>
                <Image source={placeArt(s.poi)} style={styles.thumb} resizeMode="contain" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>
                    {s.poi.sofra ? "🍲 " : ""}
                    {s.poi.name[lang]}
                  </Text>
                  <Text style={styles.meta}>
                    {i > 0 ? `${s.walkMin} dk ${t.walk} · ` : ""}
                    {s.poi.visitMin} dk
                  </Text>
                  {s.poi.bookable && <Text style={styles.booking}>{t.needsBooking}</Text>}
                </View>
              </View>
            ))}
            {d.approved ? (
              <>
                <Text style={styles.ok}>✓ {t.approved}</Text>
                <Button
                  label={t.startWalk}
                  onPress={() => router.push({ pathname: "/walk", params: { day: d.day } })}
                />
              </>
            ) : (
              <Button label={t.approve} onPress={() => approveDay(d.day)} variant="ghost" />
            )}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.line },
  day: { fontSize: 18, fontWeight: "700", color: colors.ink },
  dayTitle: { fontWeight: "500", color: colors.muted },
  summary: { fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: -4 },
  stop: { flexDirection: "row", gap: 12 },
  time: { width: 50, fontVariant: ["tabular-nums"], color: colors.accent, fontWeight: "600" },
  thumb: { width: 52, height: 52, marginTop: -6 },
  name: { fontSize: 16, color: colors.ink, fontWeight: "500" },
  meta: { fontSize: 13, color: colors.muted },
  booking: { fontSize: 12, color: colors.accent, marginTop: 2 },
  ok: { color: colors.ok, fontWeight: "600" },
});
