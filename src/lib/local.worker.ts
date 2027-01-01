// One disposable WASI instance. Its only I/O is the file buffer on stdin and
// a bounded preview on stdout. Never forward stderr or exceptions to the page.
const limit = 8 * 1024 * 1024 * 6 + 128 * 1024;

function decode(module: WebAssembly.Module, input: Uint8Array) {
  let memory: WebAssembly.Memory;
  let cursor = 0;
  let written = 0;
  const chunks: Uint8Array[] = [];
  function transfer(iov: number, count: number, result: number, read: boolean) {
    const view = new DataView(memory.buffer);
    let total = 0;
    for (let i = 0; i < count; i++, iov += 8) {
      const address = view.getUint32(iov, true);
      const length = view.getUint32(iov + 4, true);
      const bytes = new Uint8Array(memory.buffer, address, length);
      if (read) {
        const part = input.subarray(cursor, cursor + length);
        bytes.set(part);
        cursor += part.length;
        total += part.length;
        if (cursor === input.length) break;
      } else {
        written += length;
        if (written > limit) throw Error();
        chunks.push(bytes.slice());
        total += length;
      }
    }
    view.setUint32(result, total, true);
    return 0;
  }

  const instance = new WebAssembly.Instance(module, { wasi_snapshot_preview1: {
    environ_sizes_get(count: number, size: number) {
      const view = new DataView(memory.buffer);
      view.setUint32(count, 0, true);
      view.setUint32(size, 0, true);
      return 0;
    },
    environ_get: () => 0,
    clock_time_get(_clock: number, _precision: bigint, address: number) {
      new DataView(memory.buffer).setBigUint64(address, 0n, true);
      return 0;
    },
    fd_read: (fd: number, p: number, n: number, out: number) => fd === 0 ? transfer(p,n,out,true) : 8,
    fd_write: (fd: number, p: number, n: number, out: number) => fd === 1 ? transfer(p,n,out,false) : 8,
    proc_exit() { throw Error(); }
  }});
  memory = instance.exports.memory as WebAssembly.Memory;
  (instance.exports._start as () => void)();
  if (chunks.length === 1) return chunks[0];
  const output = new Uint8Array(written);
  let start = 0;
  for (const chunk of chunks) {
    output.set(chunk, start);
    start += chunk.length;
  }
  return output;
}

self.onmessage = ({data}: MessageEvent<{module: WebAssembly.Module; bytes: Uint8Array}>) => {
  try {
    const output = decode(data.module, data.bytes);
    self.postMessage(output, { transfer: [output.buffer] });
  } catch {
    self.postMessage(new Uint8Array([1]));
  }
};
