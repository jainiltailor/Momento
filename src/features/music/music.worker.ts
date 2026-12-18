import { expose } from 'comlink';
import { analyseMusic } from './beats.ts';

const api = {
  analyse: (samples: Float32Array) => analyseMusic(samples),
};

export type MusicWorkerApi = typeof api;
expose(api);
