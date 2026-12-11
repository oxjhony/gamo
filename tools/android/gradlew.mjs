#!/usr/bin/env node
/**
 * Ejecuta el Gradle Wrapper del proyecto Android en cualquier sistema operativo
 * (gradlew.bat en Windows, ./gradlew en macOS/Linux).
 * Uso: node tools/android/gradlew.mjs assembleDebug
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const cwd = path.resolve('android');
const windows = process.platform === 'win32';
// Ruta absoluta: algunos entornos de Windows no buscan ejecutables en la carpeta actual
// (NoDefaultCurrentDirectoryInExePath).
const wrapper = path.join(cwd, windows ? 'gradlew.bat' : 'gradlew');
const result = spawnSync(windows ? `"${wrapper}"` : wrapper, process.argv.slice(2), {
  cwd,
  stdio: 'inherit',
  shell: windows,
});
if (result.error) {
  console.error(result.error);
}
process.exit(result.status ?? 1);
