import { StyleSheet, Text, View } from 'react-native';
import { colors } from './ui';

/** Durağın numarası: rota ve yürüyüş haritalarında, zaman çizgisinde aynı işaret. */
export function StopPin({ n, later = false }: { n: number; later?: boolean }) {
  return (
    <View style={[styles.pin, later && styles.later]}>
      <Text style={styles.text}>{n}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.ink,
    borderWidth: 2.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  later: { backgroundColor: '#7A6A66' },
  text: { fontSize: 14, fontWeight: '700', color: '#fff' },
});
