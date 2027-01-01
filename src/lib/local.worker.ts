import { run } from './wasi';

type Request = { module: WebAssembly.Module; bytes: Uint8Array; prefix: Uint8Array };

self.onmessage = ({data}: MessageEvent<Request>) => {
  try {
    const output = run(data.module, data.prefix, data.bytes);
    self.postMessage(output, { transfer: [output.buffer] });
  } catch {
    self.postMessage(new Uint8Array());
  }
};
