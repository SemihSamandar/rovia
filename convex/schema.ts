import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  /**
   * Seslendirilmiş durak anlatımları (OpenRouter TTS, mp3). Anahtar model, ses, dil,
   * mekân, mevsim ve metnin özetinden oluşur: aynı anlatım bir kez üretilir, tüm
   * kullanıcılar paylaşır; metin değişirse yeni anahtar, yeni ses.
   */
  narrations: defineTable({
    key: v.string(),
    storageId: v.id('_storage'),
  }).index('by_key', ['key']),
});
