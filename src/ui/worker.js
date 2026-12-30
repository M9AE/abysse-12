import { decide } from '../engine/ai.js';
self.onmessage = ({ data }) => {
  const { id, s, p, opts } = data;
  try {
    const { a, options, worlds } = decide(s, p, opts);
    self.postMessage({ id, a, options, worlds });
  } catch (e) {
    self.postMessage({ id, error: String(e?.stack || e) });
  }
};
