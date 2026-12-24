// node tools/voices/lines.mjs > lines.json : exports the script for the recorder.
import { LINES } from '../../src/story/script.ts';
console.log(JSON.stringify(Object.entries(LINES).map(([id, [who, text, direction, say]]) => ({ id, who, text, direction: direction ?? '', say: say ?? text }))));
