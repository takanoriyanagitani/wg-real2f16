import { convertFloat32ToFloat16 } from "./real2f16.mjs";

/**
 * @template T
 * @typedef {function(): Promise<T>} IO<T>
 */

/** @type {function(void): IO<void>} */
const ioMain = (_) => () =>
  Promise.resolve().then((_) => {
    /** @type {Float32Array<ArrayBuffer>} */
    const reals = new Float32Array(16777216 << 3);

    /** @type {Promise<Float16Array>} */
    const pf16 = convertFloat32ToFloat16(reals);

    console.info(new Date());
    return pf16
      .then((p) => p.length)
      .then(console.info)
      .then((_) => new Date())
      .then(console.info);
  });

ioMain()()
  .catch(console.error);
