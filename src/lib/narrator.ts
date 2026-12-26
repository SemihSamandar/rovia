import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { narrationFile } from './narrationAudio';

/**
 * Durak anlatımını çalar: rota hazırlanırken indirilen ses dosyası (OpenRouter ses modeli)
 * varsa o, yoksa cihazın konuşma sentezi. Aynı anda tek anlatım.
 */
let player: AudioPlayer | null = null;
let modeSet = false;
/** stopNarration'da artar: ses modu beklenirken durdurulan anlatım sonradan başlamasın. */
let generation = 0;

/**
 * Ses oturumunu bir kez ayarlar: sessiz modda da çalsın; ekran kilitlenirse yarıda
 * kesilmesin; müziği kısıp üstüne konuşsun. Cihazın konuşma sesi de aynı oturumu
 * kullanır; ayarlanmazsa telefon sessizdeyken o da susar.
 */
async function ensureAudioMode() {
  if (modeSet) return;
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'duckOthers' });
  modeSet = true;
}

function release() {
  const p = player;
  player = null;
  if (!p) return;
  // remove() yerel oynatıcıyı hemen bırakmayabilir (kayıt defteri tutuyor): önce açıkça sustur.
  try {
    p.pause();
  } catch {}
  p.remove();
}

export async function narrate(opts: {
  audio?: string;
  text: string;
  language: string;
  onDone?: () => void;
}): Promise<'audio' | 'speech'> {
  stopNarration();
  const gen = generation;
  const file = narrationFile(opts.audio);
  try {
    await ensureAudioMode();
  } catch (e) {
    console.warn('Ses modu ayarlanamadı:', e);
  }
  if (gen !== generation) return file ? 'audio' : 'speech';
  if (file) {
    try {
      const p = createAudioPlayer(file.uri);
      player = p;
      p.addListener('playbackStatusUpdate', (s) => {
        if (s.didJustFinish && player === p) {
          release();
          opts.onDone?.();
        }
      });
      p.play();
      return 'audio';
    } catch (e) {
      console.warn('Anlatım dosyası çalınamadı, cihaz sesine geçiliyor:', e);
      release();
    }
  }
  // Uygulamanın ses oturumunu kullansın (yukarıdaki ayarla sessiz modda da duyulur).
  Speech.speak(opts.text, { language: opts.language, useApplicationAudioSession: true, onDone: opts.onDone });
  return 'speech';
}

export function stopNarration() {
  generation++;
  release();
  Speech.stop();
}

/**
 * Anlatımı olduğu yerde duraklatır. Duraklatılamıyorsa (Android'de cihaz sesi) false döner;
 * o zaman stopNarration ile durdurulup baştan başlatılmalı.
 */
export async function pauseNarration(): Promise<boolean> {
  if (player) {
    player.pause();
    return true;
  }
  if (Platform.OS === 'android') return false;
  await Speech.pause();
  return true;
}

export async function resumeNarration(): Promise<void> {
  if (player) player.play();
  else await Speech.resume();
}

/** Anlatım (ses dosyası ya da cihaz sesi) sürüyor ya da duraklatılmış mı. */
export async function isNarrating(): Promise<boolean> {
  if (player) return true;
  return Speech.isSpeakingAsync();
}
