import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { narrationFile } from './narrationAudio';

/**
 * Durak anlatımını çalar: rota hazırlanırken indirilen ses dosyası (OpenRouter ses modeli)
 * varsa o, yoksa cihazın konuşma sentezi. Aynı anda tek anlatım.
 */
let player: AudioPlayer | null = null;
let modeSet = false;
/** stopNarration'da artar: ses modu beklenirken durdurulan anlatım sonradan başlamasın. */
let generation = 0;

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
  if (file) {
    try {
      if (!modeSet) {
        // Sessiz modda da çalsın; ekran kilitlenirse yarıda kesilmesin; müziği kısıp üstüne konuşsun.
        await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'duckOthers' });
        modeSet = true;
      }
      if (gen !== generation) return 'audio';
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
  Speech.speak(opts.text, { language: opts.language, onDone: opts.onDone });
  return 'speech';
}

export function stopNarration() {
  generation++;
  release();
  Speech.stop();
}

/** Anlatım sürüyor mu (ses dosyası ya da cihaz sesi). */
export async function isNarrating(): Promise<boolean> {
  if (player) return true;
  return Speech.isSpeakingAsync();
}
