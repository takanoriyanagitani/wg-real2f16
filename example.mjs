import { convertFloat32ToFloat16 } from "./real2f16.mjs";

/**
 * @template T
 * @typedef {function(): Promise<T>} IO<T>
 */

/** @type {function(void): IO<void>} */
const ioMain = (_) => () =>
  Promise.resolve().then((_) => {
    /** @type {Float32Array<ArrayBuffer>} */
    const reals = new Float32Array([
      1.0,
      -2.5,
      3.1415926535,
      1023,

      2047,
      2048,
      2049,
      2050,

      60000,
      62500,
      65000,
      67500,
      -60000,
      -62500,
      -65000,
      -67500,
    ]);

    /** @type {Promise<Float16Array>} */
    const pf16 = convertFloat32ToFloat16(reals);

    return pf16.then(console.table);
  });

ioMain()()
  .catch(console.error);
