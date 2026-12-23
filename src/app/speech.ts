// The device's own English voice. No voice: no speaker button, and no listening questions.
import { useMemo, useSyncExternalStore } from 'react';
import type { SettingsRow } from '../domain/model';

const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
let voices: SpeechSynthesisVoice[] = synth?.getVoices() ?? [];
const subscribe = (f: () => void) => {
  const change = () => { voices = synth?.getVoices() ?? []; f(); };
  synth?.addEventListener?.('voiceschanged', change);
  if (synth && !voices.length) change();
  return () => synth?.removeEventListener?.('voiceschanged', change);
};

/** Says a text aloud, or null when the device has no English voice. */
export function useSay(accent: SettingsRow['accent']): ((text: string) => void) | null {
  const list = useSyncExternalStore(subscribe, () => voices);
  return useMemo(() => {
    const want = accent === 'british' ? 'en-GB' : 'en-US';
    const lang = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-');
    const english = list.filter((v) => lang(v).startsWith('en'));
    const voice = english.find((v) => lang(v) === want && v.default) ?? english.find((v) => lang(v) === want) ?? english[0];
    if (!synth || !voice) return null;
    return (text) => {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.92;
      synth.speak(u);
    };
  }, [list, accent]);
}
