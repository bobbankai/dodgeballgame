/** The pages of Hina's album: they go by beside the closing credits. Photographed from the scenes themselves by tools/album.cjs (chapter, beat, `t` seconds after line `id` began). */
export const ALBUM: { f: string; ch: number; beat: string; id: string; t: number; say: string }[] = [
  { f: 'rain', ch: 1, beat: 'arrive', id: 'p2', t: 2.2, say: 'She came out to look for me.' },
  { f: 'doll', ch: 1, beat: 'shigure', id: 'ma10', t: 1.0, say: 'He\u2019s doing his best.' },
  { f: 'home', ch: 1, beat: 'shigure', id: 'a76', t: 1.2, say: 'I\u2019m home.' },
  { f: 'tree', ch: 2, beat: 'tsubaki', id: 'mb7', t: 2.4, say: 'I am a tree. I am a hundred years old.' },
  { f: 'dance', ch: 2, beat: 'tsubaki', id: 'b67', t: 12.6, say: 'It\u2019s always the ninth.' },
  { f: 'sky', ch: 3, beat: 'aboard', id: 'c30', t: 1.6, say: 'We\u2019re driving on the sky!' },
  { f: 'lunch', ch: 3, beat: 'mio', id: 'mc2', t: 1.9, say: 'Dad made the egg one.' },
  { f: 'step', ch: 3, beat: 'mio', id: 'c70', t: 3.0, say: 'Please, mind the step.' },
  { f: 'persimmon', ch: 4, beat: 'itsuki', id: 'md5', t: 1.0, say: 'I\u2019ve eaten forty.' },
  { f: 'kite', ch: 4, beat: 'itsuki', id: 'd77', t: 1.6, say: 'Can I go back to sleep now?' },
  { f: 'bell', ch: 4, beat: 'itsuki', id: 'md10', t: 1.6, say: 'Why are you crying?' },
  { f: 'tall', ch: 5, beat: 'umbrella', id: 'e54', t: 1.4, say: 'You got tall.' },
  { f: 'flowers', ch: 5, beat: 'umbrella', id: 'e70', t: 2.55, say: 'You\u2019re seeing it now. Look.' },
  { f: 'shower', ch: 5, beat: 'morning', id: 'f12', t: 1.6, say: 'It\u2019ll be sunny in a minute.' },
];
/** Moments that only come back to him: they flash up in later scenes and before the last cut. Photographed by the same tool. */
export const STILLS: { f: string; ch: number; beat: string; id: string; t: number }[] = [
  { f: 'ears', ch: 3, beat: 'mio', id: 'mc7', t: 8.6 },
  { f: 'better', ch: 2, beat: 'itsuki', id: 'b07', t: .9 },
  { f: 'glad', ch: 2, beat: 'tsubaki', id: 'b72', t: 1.0 },
  { f: 'bye', ch: 4, beat: 'itsuki', id: 'd80', t: 1.3 },
];
