// Bundles the real app (App.tsx and every screen) for a browser: React Native drawn by react-native-web, phone-only modules
// replaced by the small stand-ins in ./stubs. Nothing here is part of the app that ships.
import esbuild from 'esbuild';
import path from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), app = path.resolve(here, '../..');
const stubs = new Set(readdirSync(path.join(here, 'stubs')).map((f) => f.replace(/\.js$/, '')));
const nm = path.join(app, 'node_modules'), own = path.join(here, 'node_modules');

export async function build(outfile) {
  await esbuild.build({
    entryPoints: [path.join(here, 'entry.tsx')], bundle: true, outfile, format: 'iife', platform: 'browser', target: 'es2022', jsx: 'automatic', logLevel: 'error', sourcemap: 'inline',
    // the browser drivers of the navigation library and safe areas are the .web files, as Metro picks .ios or .android
    resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js', '.json'], mainFields: ['browser', 'module', 'main'], conditions: ['browser', 'import', 'default'],
    define: { 'process.env.NODE_ENV': '"development"', 'process.env.EXPO_OS': '"web"', 'process.env.EXPO_SERVER': 'undefined', __DEV__: 'false', global: 'globalThis' }, loader: { '.js': 'jsx', '.png': 'dataurl' }, nodePaths: [nm, own],
    plugins: [{ name: 'phone', setup(b) {
      // links open screens the phone's way (Linking), not through the browser's address bar
      b.onResolve({ filter: /^\.\/useLinking(\.js)?$/ }, (a) => ({ path: path.join(a.resolveDir, 'useLinking.native.js') }));
      // the browser draws a switch's knob green when no colour is set; the phone's is white
      b.onLoad({ filter: /react-native-web\/dist\/exports\/Switch\/index\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8').replace('#009688', '#FFFFFF'), loader: 'jsx' }));
      // a file of types only, whose imports do not exist when it runs
      b.onLoad({ filter: /expo-modules-core\/build\/ts-declarations\/global\.js$/ }, () => ({ contents: '' }));
      b.onResolve({ filter: /^[^./]/ }, (a) => {
        if (a.kind === 'entry-point') return null;
        if (a.path === 'react-native') return { path: path.join(here, 'stubs/react-native.js') };
        const s = a.path.replace(/^@/, '').replaceAll('/', '__');
        if (stubs.has(s)) return { path: path.join(here, 'stubs', `${s}.js`) };
        // one React for the app, the navigation library and react-native-web
        if (/^(react|react-dom|scheduler)(\/|$)/.test(a.path) && !a.pluginData) return b.resolve(a.path, { resolveDir: a.path.startsWith('react-dom') || a.path.startsWith('scheduler') ? here : app, kind: a.kind, pluginData: 1 });
        return null;
      });
    } }]
  });
  if (!existsSync(outfile)) throw new Error('no bundle');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { await build(process.argv[2] ?? '/tmp/boook-preview/app.js'); console.log('built'); }
