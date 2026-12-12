/**
 * @template T
 * @typedef {function(): Promise<T>} IO<T>
 */

const wgslReal2f16 = `
	enable f16;

	@group(0) @binding(0) var<storage, read>       src: array<f32>;
	@group(0) @binding(1) var<storage, read_write> dst: array<f16>;

	@compute @workgroup_size(32)
	fn main(@builtin(global_invocation_id) gid: vec3<u32>){ 
		let idx = gid.x;
		if(idx >= arrayLength(&src)){ return; }

		dst[idx] = f16(src[idx]);
	}
`;

/** @type {function(void): IO<GPUAdapter?>} */
const getAdapter = () => () =>
  Promise.resolve().then((_) => {
    return navigator.gpu.requestAdapter();
  });

/** @type {GPUFeatureName} */
const SHADER_F16 = "shader-f16";

/** @type {function(GPUFeatureName[]): function(GPUAdapter): IO<GPUDevice?>} */
const getGpuByFeature = (features) => (adap) => () =>
  Promise.resolve().then((_) => {
    return adap.requestDevice({ requiredFeatures: features });
  });

/**
 * @param {number} usage
 * @returns {function(GPUDevice): function(number): IO<GPUBuffer>}
 */
const createBuf = (usage) => (gpu) => (size) => () =>
  Promise.resolve().then((_) => {
    return gpu.createBuffer({
      size: size,
      usage: usage,
    });
  });

const BUF_USAGE_FOR_IN = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
const BUF_USAGE_FOR_OUT = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC;
const BUF_USAGE_FOR_MAP = GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST;

/** @type {function(GPUDevice): function(number): IO<GPUBuffer>} */
const createBufForIn = createBuf(BUF_USAGE_FOR_IN);

/** @type {function(GPUDevice): function(number): IO<GPUBuffer>} */
const createBufForOut = createBuf(BUF_USAGE_FOR_OUT);

/** @type {function(GPUDevice): function(number): IO<GPUBuffer>} */
const createBufForMap = createBuf(BUF_USAGE_FOR_MAP);

/**
 * @param {GPUDevice} gpu
 * @returns {function(GPUBuffer): function(BufferSource): IO<void>}
 */
const writeBuf = (gpu) => (ibuf) => (idata) => () =>
  Promise.resolve().then((_) => {
    gpu.queue.writeBuffer(ibuf, 0, idata);
    return;
  });

/** @type {function(GPUDevice): function(string): IO<GPUShaderModule>} */
const createModule = (gpu) => (shader) => () =>
  Promise.resolve().then((_) => {
    return gpu.createShaderModule({ code: shader });
  });

/**
 * @typedef {function(GPUShaderModule): IO<GPUComputePipeline>} ShaderToPipe
 */

/**
 * @param {GPUPipelineLayout | "auto"} layout
 * @returns {function(string): function(GPUDevice): ShaderToPipe}
 */
const createPipe = (layout) => (entry) => (gpu) => (shader) => () =>
  Promise.resolve().then((_) => {
    return gpu.createComputePipeline({
      layout: layout,
      compute: {
        module: shader,
        entryPoint: entry,
      },
    });
  });

/** @type {function(string): function(GPUDevice): ShaderToPipe} */
const createPipeAuto = createPipe("auto");

/**
 * @param {GPUDevice} device
 * @returns {function(GPUShaderModule): IO<GPUComputePipeline>}
 */
const createPipeAutoMain = createPipeAuto("main");

/** @typedef {[number, number]} InOutBindNum */

/** @type {InOutBindNum} */
const IOBindNumDefault = [0, 1];

/** @typedef {[GPUBuffer, GPUBuffer]} InOutBuffer */

/** @typedef {function(InOutBuffer): IO<GPUBindGroup>} BindIOBuf */

/**
 * @param {InOutBindNum} bind
 * @returns {function(GPUBindGroupLayout): function(GPUDevice): BindIOBuf}
 */
const createBind = (bind) => (layout) => (gpu) => (buffers) => () =>
  Promise.resolve().then((_) => {
    return gpu.createBindGroup({
      layout: layout,
      entries: [
        { binding: bind[0], resource: { buffer: buffers[0] } },
        { binding: bind[1], resource: { buffer: buffers[1] } },
      ],
    });
  });

/**
 * @param {GPUBindGroupLayout} layout
 * @returns {function(GPUDevice): function(InOutBuffer): IO<GPUBindGroup>}
 */
const createBindDefault = createBind(IOBindNumDefault);

/** @type {function(GPUDevice): IO<GPUCommandEncoder>} */
const createEncoder = (gpu) => () =>
  Promise.resolve().then((_) => {
    return gpu.createCommandEncoder();
  });

/** @typedef {function(GPUBuffer): function(number): IO<void>} CopyBuf */

/**
 * @param {GPUCommandEncoder} encoder
 * @returns {function(GPUBuffer): CopyBuf}
 */
const copyBuf = (encoder) => (obuf) => (rbuf) => (osize) => () =>
  Promise.resolve().then((_) => {
    encoder.copyBufferToBuffer(obuf, 0, rbuf, 0, osize);
    return;
  });

/**
 * @template T
 * @template U
 * @param {IO<T>} iot
 * @returns {function(function(T): IO<U>): IO<U>}
 */
const ioAndThen = (iot) => (impure) => () =>
  Promise.resolve().then((_) => {
    return iot().then((t) => impure(t)());
  });

/**
 * @template T
 * @param {Array<IO<T>>} ios
 * @returns {IO<Array<T>>}
 */
const ioAll = (ios) => () =>
  Promise.resolve().then((_) => {
    return Promise.all(ios.map((io) => io()));
  });

/** @type {function(Float32Array<ArrayBuffer>): IO<Float16Array>} */
const real2f16 = (reals) => () =>
  Promise.resolve().then((_) => {
    /** @type {IO<GPUAdapter?>} */
    const ioadap = getAdapter();

    /** @type {IO<GPUAdapter>} */
    const iadap = ioAndThen(ioadap)(
      (oadap) => () =>
        Promise.resolve().then((_) => {
          if (!oadap) return Promise.reject(new Error("Adapter not found"));

          /** @type {GPUAdapter} */
          const adap = oadap;

          return adap;
        }),
    );

    /** @type {function(GPUAdapter): IO<GPUDevice?>} */
    const adap2ogpu = getGpuByFeature([
      SHADER_F16,
    ]);

    /** @type {IO<GPUDevice?>} */
    const iogpu = ioAndThen(iadap)(adap2ogpu);

    /** @type {IO<GPUDevice>} */
    const igpu = ioAndThen(iogpu)(
      (ogpu) =>
        ogpu
          ? () => Promise.resolve(ogpu)
          : () => Promise.reject(new Error("no supported gpu found")),
    );

    return ioAndThen(igpu)(
      (gpu) => () =>
        Promise.resolve().then((_) => {
          /** @type {number} */
          const icount = reals.length;

          /** @type {number} */
          const isize = reals.byteLength;

          /** @type {number} */
          const osize = icount * 2;

          /** @type {number} */
          const oceil = Math.ceil(osize / 4.0) * 4;

          /** @type {IO<GPUBuffer>} */
          const ibuf = createBufForIn(gpu)(isize);

          /** @type {IO<GPUBuffer>} */
          const obuf = createBufForOut(gpu)(oceil);

          /** @type {IO<GPUBuffer>} */
          const mbuf = createBufForMap(gpu)(oceil);

          /** @type {IO<Array<GPUBuffer>>} */
          const ibufarr = ioAll([ibuf, obuf, mbuf]);

          /** @type {IO<[GPUBuffer, GPUBuffer, GPUBuffer]>} */
          const ibufs = ioAndThen(ibufarr)(
            (bufarr) =>
              3 == bufarr.length
                ? () => Promise.resolve([bufarr[0], bufarr[1], bufarr[2]])
                : () => Promise.reject(new Error("invalid buffers")),
          );

          return ioAndThen(ibufs)(
            (bufs) => () =>
              Promise.resolve().then((_) => {
                /** @type {GPUBuffer} */
                const ibuf = bufs[0];

                /** @type {IO<void>} */
                const iwrote = writeBuf(gpu)(ibuf)(reals);

                return iwrote();
              }).then((_) => {
                /** @type {IO<GPUShaderModule>} */
                const imod = createModule(gpu)(wgslReal2f16);

                /** @type {IO<GPUComputePipeline>} */
                const ipipe = ioAndThen(imod)(
                  (smod) => createPipeAutoMain(gpu)(smod),
                );

                return ipipe();
              }).then((pipe) => {
                /** @type {GPUBindGroupLayout} */
                const bgl = pipe.getBindGroupLayout(0);

                /** @type {function(InOutBuffer): IO<GPUBindGroup>} */
                const cbind = createBindDefault(bgl)(gpu);

                /** @type {GPUBuffer} */
                const ibuf = bufs[0];

                /** @type {GPUBuffer} */
                const obuf = bufs[1];

                /** @type {GPUBuffer} */
                const rbuf = bufs[2];

                /** @type {InOutBuffer} */
                const iobuf = [ibuf, obuf];

                /** @type {IO<GPUBindGroup>} */
                const ibind = cbind(iobuf);

                /** @type {IO<GPUCommandEncoder>} */
                const ienc = createEncoder(gpu);

                /** @type {IO<void>} */
                const icopied = ioAndThen(ienc)(
                  (enc) => () =>
                    Promise.resolve().then((_) => {
                      /** @type {GPUComputePassEncoder} */
                      const pass = enc.beginComputePass();

                      pass.setPipeline(pipe);
                      return ibind().then((bind) => {
                        pass.setBindGroup(0, bind);
                      }).then((_) => pass);
                    }).then((pass) => {
                      pass.dispatchWorkgroups(
                        Math.ceil(icount / 32),
                      );
                      pass.end();
                    }).then((_) => {
                      return copyBuf(enc)(obuf)(rbuf)(osize)();
                    }).then((_) => {
                      gpu.queue.submit([enc.finish()]);
                    }),
                );

                /** @type {IO<void>} */
                const imap = ioAndThen(icopied)(
                  (_) => () => rbuf.mapAsync(GPUMapMode.READ),
                );

                /** @type {IO<Float16Array>} */
                const iret = ioAndThen(imap)(
                  (_) => () =>
                    Promise.resolve(
                      new Float16Array(
                        rbuf.getMappedRange().slice(0, icount * 2),
                      ),
                    ).then((ret) => {
                      rbuf.unmap();
                      return ret;
                    }),
                );

                return iret();
              })
                .finally(() => {
                  bufs[0].destroy();
                  bufs[1].destroy();
                  bufs[2].destroy();
                }),
          )();
        })
          .finally(() => gpu.destroy()),
    )();
  });

/** @type {function(Float32Array<ArrayBuffer>): Promise<Float16Array>} */
export async function convertFloat32ToFloat16(reals) {
  return real2f16(reals)();
}
