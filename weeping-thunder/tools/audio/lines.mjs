// node --experimental-strip-types tools/audio/lines.mjs > lines.json
import { LINES } from '../../src/story/script.ts';
console.log(JSON.stringify(Object.entries(LINES).map(([id, [who, text, face]]) => ({ id, who, text, face: face || 'neutral' }))));
