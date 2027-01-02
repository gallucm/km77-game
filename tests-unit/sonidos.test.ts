import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { SOUNDS } from '../src/audio/sound.ts';

test('cada sonido del juego tiene su archivo, y no sobra ninguno', () => {
    const files = readdirSync(new URL('../public/assets/sonidos/', import.meta.url));
    assert.deepEqual(files.sort(), SOUNDS.map((s) => `${s}.mp3`).sort());
});
