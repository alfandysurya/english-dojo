// npm run build:trial   writes dist-trial/index.html: one file with everything inside, approved units only.
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const onePage: Plugin = {
  name: 'one-page',
  enforce: 'post',
  generateBundle(_, bundle) {
    let css = '', js = '';
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type === 'chunk') js += file.code;
      else if (name.endsWith('.css')) css += String(file.source);
      delete bundle[name];
    }
    // Only the Latin letters: the lessons are in English.
    css = css.replace(/@font-face\s*\{[^}]*\}/g, (face) => (/U\+0000-00FF|U\+\?\?/i.test(face) ? face : ''));
    this.emitFile({
      type: 'asset', fileName: 'index.html', source: `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>English Dojo</title>
<meta name="claude:search" content="A trial version of English Dojo, a phone-first study app for IELTS words, collocations and grammar. Study short lessons, answer choosing and typing questions, review what is due and play three small games. White cards, black buttons and striped progress bars, in light and dark.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<style>${css}</style></head><body><div id="root"></div><script type="module">${js.replaceAll('</script', '<\\/script')}</script></body></html>
` });
  },
};

export default defineConfig({
  plugins: [react(), onePage],
  publicDir: false,
  define: { 'import.meta.env.VITE_TRIAL': 'true' },
  build: {
    outDir: 'dist-trial',
    assetsInlineLimit: 200_000, // the font goes inside the page
    cssCodeSplit: false,
    rolldownOptions: { input: 'src/trial.tsx', output: { codeSplitting: false } },
  },
});
