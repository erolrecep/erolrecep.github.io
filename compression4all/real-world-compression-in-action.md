# Real-World Compression in Action: Climate Grids, Transformers, HDF5 Scaling, and Hubble Galaxies

*Phase 2 of [`compression4all`](../README.md): taking our zero-dependency C17 library and academic methodology out of synthetic sine waves and into messy, real-world open scientific, ML, HPC, and imaging datasets.*

---

## 1. Why Synthetic Sine Waves Lie to You

In Phase 1, we built every codec from scratch in C17, stepped through IEEE-754 hex dumps in `gdb`, profiled heap plateaus with Valgrind Massif, and watched derivatives amplify quantization noise on a clean 2D advection–diffusion PDE. That gave us bedrock intuition.

Now comes the test that separates textbook exercises from thirty years of real scientific computing: **what happens when data gets messy?**

Real datasets carry:
* **Land/ocean `NaN` missing-value masks** that blow up naive predictors or vanish silently into `0.0`.
* **177-sigma outlier weight spikes** hiding inside production Transformer layers that crush naive `INT4` quantization.
* **HDF5 chunk-size cliffs** where choosing `64 KiB` vs. `2 MiB` cuts compression throughput in half.
* **Faint distant galaxies and 16-bit cellular boundaries** that perceptual `8×8` DCT codecs (`JPEG`) casually erase because human eyes barely notice—while automated scientific pipelines catastrophically fail.

Every number, table, and figure in this post comes straight from running `python/realworld/01..04_*.py` and `c/benches/bench_hpc_parallel.c` inside our 18-core Ubuntu 24.04 ARM64 OrbStack VM, benchmarking our own zero-dependency C17 library head-to-head against production industry codecs (`GZIP`, `LZ4`, `Zstd`, `Blosc2`, `ZFP`, `SZ3`, `WebP`, `JPEG`, `JPEG2000`).

---

## 2. Case Study I — Real-World Science: Climate Reanalysis & Clinical ECG

### 2.1 NOAA Surface Air Temperature (`air_temperature.nc`) & Real `NaN` Land Masks (`ersstv5.nc`)

We downloaded real NetCDF-4 climate grids from NOAA (`air_temperature.nc`, 2.54 MB `float64`; and `ersstv5.nc` sea surface temperature, 6.15 MB `float64`, where **31.4% of every slice is an exact `NaN` land mask**!).

| Dataset & Codec | Ratio (CR) | Decode MB/s | $L_\infty$ Error | Mean Anomaly Drift | Gradient Rel Err | `p99` Heat F1 / `NaN` Corrupt |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`noaa_air_temp`** · `GZIP-4` (lossless) | 3.84× | 580.1 | `0.00` | `0.00°C` | `0.00` | `1.0000` / 0 |
| **`noaa_air_temp`** · `LZ4` (lossless) | 2.41× | 2,786.5 | `0.00` | `0.00°C` | `0.00` | `1.0000` / 0 |
| **`noaa_air_temp`** · `Zstd-3` (lossless) | 3.87× | 1,286.1 | `0.00` | `0.00°C` | `0.00` | `1.0000` / 0 |
| **`noaa_air_temp`** · `Blosc2 (BitShuf+Zstd)` | 2.80× | **4,989.5** | `0.00` | `0.00°C` | `0.00` | `1.0000` / 0 |
| **`noaa_air_temp`** · `ZFP(tol=1e-1)` | 5.78× | 1,068.5 | `1.54e-2` | `6.48e-4°C` | `1.06e-3` | `0.9738` / 0 |
| **`noaa_air_temp`** · `SZ3(eps=1e-1)` | **14.66×** | 552.1 | `1.00e-1` | `4.31e-2°C` | `2.52e-2` | `0.9712` / 0 |
| **`noaa_air_temp`** · `C17 Lorenzo2D(1e-1)` | 9.14× | 618.6 | `1.00e-1` | `4.65e-2°C` | `2.45e-2` | `0.9725` / 0 |
| **`noaa_air_temp`** · `SZ3(eps=1e-2)` | 8.83× | 474.7 | `1.00e-2` | `6.17e-3°C` | `1.95e-3` | `0.9702` / 0 |
| **`noaa_air_temp`** · `C17 Lorenzo2D(1e-2)` | 4.93× | 557.4 | `1.00e-2` | `2.85e-3°C` | `2.12e-3` | `0.9784` / 0 |
| **`noaa_ersstv5_nan`** · `Blosc2` (lossless) | 4.41× | — | `0.00` | `0.00°C` | `0.00` | **0 `NaN` corrupt** |
| **`noaa_ersstv5_nan`** · `C17 Lorenzo2D(1e-1)` | **10.75×** | — | `1.00e-1` | `1.59e-3°C` | `9.50e-2` | **0 `NaN` corrupt** |
| **`noaa_ersstv5_nan`** · `C17 Lorenzo2D(1e-2)` | **8.48×** | — | `1.00e-2` | `1.85e-4°C` | `9.51e-3` | **0 `NaN` corrupt** |
| **`noaa_ersstv5_nan`** · `C17 Lorenzo2D(1e-3)` | **6.17×** | — | `1.00e-3` | `1.74e-5°C` | `9.17e-4` | **0 `NaN` corrupt** |

*Source: [`results/tables/rw01_science.csv`](../results/tables/rw01_science.csv).*

Look at three practical insights that jump straight off the table:
1. **`Blosc2` is an absolute speed monster for lossless scientific data:** `4,989.5 MB/s` decode on a real NetCDF grid—nearly **9× faster than `GZIP-4`!**
2. **Real `NaN` masks prove why exact fallback paths are non-negotiable:** Because `c/codecs/eb_quant.c` explicitly routes every non-finite value (`!isfinite(x)`) into the lossless unpredictable stream, **every single continent pixel in `ERSSTv5` stays bit-for-bit `NaN`** (`nan_corruptions = 0`) while compressing ocean pixels up to **10.75×**!
3. **Why climate scientists monitor *global mean drift* AND *spatial gradients*:** At $\varepsilon = 10^{-2}$ °C, `C17 Lorenzo2D` keeps `ERSSTv5` mean warming anomaly drift down to **$0.000185$ °C** (completely negligible against decadal warming signals), yet coastal ocean-temperature **gradients** already carry **0.95%** error (`9.51e-3`)—rising to **9.5%** at $\varepsilon = 10^{-1}$ °C!

### 2.2 PhysioNet MIT-BIH Clinical Electrocardiogram (`108,000` samples @ 360 Hz)

On real human cardiac waveforms (`scipy.datasets.electrocardiogram()`), lossless `Blosc2` achieves only **1.89×** (`C17 ByteShuf+LZ77`: `1.19×`). With error-bounded `C17 Lorenzo`:
* At **$\varepsilon = 0.01$ mV**: **20.38× compression**, **R-peak timing F1 = `1.0000`** (within ±10 ms clinical tolerance!), and **HRV RMSSD error = `0.02%`**.
* At **$\varepsilon = 0.05$ mV**: **41.32× compression**, R-peak F1 = `0.9919`, HRV RMSSD error = `3.54%`.
* At **$\varepsilon = 0.20$ mV**: **55.52× compression**, R-peak F1 drops to `0.9696` — crossing the threshold where missed/shifted beats become clinically unacceptable.

![Real-world climate reanalysis, NaN land-mask preservation, and clinical ECG R-peak fidelity](../results/figures/fig06_rw_science_climate_ecg.png)

---

## 3. Case Study II — Real-World ML: Pretrained Transformer (`all-MiniLM-L6-v2`)

Synthetic MLPs are polite; **real pretrained Transformers are wild.** We downloaded HuggingFace's **`sentence-transformers/all-MiniLM-L6-v2`** (`22,713,728` `FP32` parameters, `90.85 MB`), inspected its actual weight distributions with `libc4a`, and wrote a pure-NumPy 6-layer BERT/MiniLM forward pass to measure real **semantic retrieval and embedding cosine-similarity drift** across 16 scientific/HPC sentences (120 unique pairs).

### The Forensic Discovery: A 177-Sigma Outlier Spike!

| Tensor Group | Parameters | **Excess Kurtosis** | **`max / |std|`** | Byte Entropy (b/B) |
| :--- | :---: | :---: | :---: | :---: |
| Word Embeddings | 11,720,448 | 0.41 | 18.87 | 7.337 |
| Attention `Q/K/V/O` | 3,538,944 | 1.38 | 14.67 | 7.375 |
| FFN Intermediate | 3,538,944 | 1.23 | 22.74 | 7.363 |
| **`FFN Output`** | **3,538,944** | **443.45** | **177.24** | 7.372 |
| LayerNorm | 4,992 | 7.99 | 14.66 | 6.802 |

For a Gaussian bell curve, excess kurtosis is `0.0`. Inside this real production Transformer's `FFN Output` matrices, **excess kurtosis hits `443.45` with a `177.24σ` outlier weight!** If you run naive uniform quantization across a tensor like that, a single spike stretches the quantization grid and wipes out the precision of millions of normal weights.

### Real Downstream Semantic Retrieval Impact

| Format | Size (MB) | Ratio | Bits/Param | `max|Δcos|` | Spearman $\rho$ | Top-1 Agree (%) | Weight RMSE |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `FP32` (raw baseline) | 90.85 | 1.00× | 32.00 | `0.0000` | `1.0000` | **100.0%** | `0.00` |
| `FP32 + Blosc2 (BitShuf+Zstd)` | 76.09 | 1.19× | 26.80 | `0.0000` | `1.0000` | **100.0%** | `0.00` |
| `FP16` (half precision) | 45.88 | 1.98× | 16.16 | `0.0001` | `1.0000` | **100.0%** | `1.20e-5` |
| `BF16` (8-bit exp kept) | 45.88 | 1.98× | 16.16 | `0.0012` | `1.0000` | **100.0%** | `2.38e-3` |
| `INT8` per-channel | 23.60 | 3.85× | 8.31 | `0.0086` | `0.9995` | **93.8%** | `5.53e-3` |
| `INT4` block-32 (naive) | 13.56 | **6.70×** | 4.78 | `0.1091` | `0.9668` | **68.8%** | `6.07e-2` |
| **`INT4 + FP16 (1% outliers)`** | 13.90 | **6.54×** | 4.89 | **`0.0848`** (**−22%↓**) | **`0.9755`** | 68.8% | `5.89e-2` |

*Source: [`results/tables/rw02_ml_transformer.csv`](../results/tables/rw02_ml_transformer.csv).*

**Look at what happens at real 4-bit scale:** Naive `INT4` shrinks the model from `90.85 MB` to `13.56 MB` (`6.70×`), yet **drops Top-1 nearest-neighbor retrieval agreement from `100.0%` all the way down to `68.8%`**! Simply protecting the top **1% highest-energy outlier channels in `FP16`** adds only `0.34 MB` (`+2.5%` bytes!) while slashing worst-case cosine drift by **22%** (`0.1091 → 0.0848`) and boosting rank correlation $\rho$ from **`0.9668` to `0.9755`**. That single experiment explains why modern LLM serving (`LLM.int8()`, `AWQ`, `QLoRA`, `GGUF K-quants`) spends so much craft isolating outliers—and why quantization-aware fine-tuning (QAT) is needed below 4–5 bits!

![Real pretrained Transformer weight kurtosis, semantic embedding drift, and checkpoint footprint](../results/figures/fig07_rw_ml_transformer.png)

---

## 4. Case Study III — Real-World HPC: Production HDF5 Plugins, Chunk Cliffs & 1–16 Core Scaling

We expanded real NOAA `air_temperature.nc` data into a **256 MiB** 3D atmospheric volume (`128 × 512 × 512` `float64`) on native Linux storage (`/tmp/c4a_hpc`, zero VirtioFS overhead) and ran three production HPC benchmarks:

### 4.1 Production HDF5 Filter Shootout (`h5py` + `hdf5plugin`, 2 MiB chunks)

| HDF5 Filter | Disk Size (MB) | Ratio (CR) | Write MB/s | Read MB/s | $L_\infty$ Error | PSNR (dB) | Violations |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Uncompressed` | 268.45 | 1.00× | 8,185.0 | 9,617.3 | `0.00` | $+\infty$ | 0 |
| `GZIP-4` (default HDF5!) | 234.39 | 1.15× | **50.7** | **293.7** | `0.00` | $+\infty$ | 0 |
| `LZ4` | 268.45 | 1.00× | 6,788.0 | 12,904.3 | `0.00` | $+\infty$ | 0 |
| `Bitshuffle + LZ4` | 202.53 | 1.33× | 585.3 | 670.0 | `0.00` | $+\infty$ | 0 |
| `Blosc2 (BitShuf+Zstd)` | 192.97 | 1.39× | 289.3 | 1,181.3 | `0.00` | $+\infty$ | 0 |
| `ZFP (tol=1e-4)` | 47.41 | 5.66× | 646.5 | 608.7 | `2.42e-5` | 143.9 | 0 |
| `ZFP (tol=1e-3)` | 33.59 | 7.99× | 771.5 | 807.5 | `3.37e-4` | 120.7 | 0 |
| `SZ3 (eps=1e-4)` | 14.67 | **18.30×** | 304.1 | 565.2 | `1.00e-4` | 123.7 | 0 |
| **`SZ3 (eps=1e-3)`** | **7.68** | **34.97×** | 423.0 | 907.8 | `1.00e-3` | 104.8 | 0 |

*Source: [`results/tables/rw03_hpc_hdf5.csv`](../results/tables/rw03_hpc_hdf5.csv).*

**If you remember only one HPC rule from this table:** **Stop using default `compression="gzip"` on scientific `float64` HDF5 arrays!** It gives a pathetic `1.15×` while crushing write speed by **161×** (`8,185 → 50.7 MB/s`)! Switching to `Blosc2` beats `GZIP` on *both* ratio (`1.39×`) and read speed (`4× faster`), while `SZ3(1e-3)` slashes storage by **`34.97×`** with **0 violations** and **104.8 dB PSNR**—over **8× faster writes** than `GZIP-4`!

### 4.2 Chunk-Size Cliffs & Breaking the 3.5 GB/s NVMe Roofline with `pthreads`

In our chunk sweep (`64 KiB` → `32 MiB`), `SZ3(1e-4)` peaks dramatically at **`2 MiB` chunks** (`18.03×`, `313.7 MB/s` write / `595.9 MB/s` read)—dropping to `34.8 MB/s` write at `64 KiB` (metadata & predictor overhead) and `56.7 MB/s` at `32 MiB` (cache thrashing!).

And in our **zero-dependency POSIX `pthreads` C17 benchmark** (`c/benches/bench_hpc_parallel.c`, verified leak-free under Valgrind Memcheck on 4 threads and ASan/UBSan!) across our 18-core ARM64 VM on the real NOAA-derived 256 MiB volume (`CR = 8.13×`, `eps = 1e-4`, `violations = 0`):

| Threads | Encode MB/s (Speedup) | Decode MB/s (Speedup, Efficiency) | vs. 3.5 GB/s Local NVMe |
| :---: | :---: | :---: | :--- |
| **1** | 719.8 (1.00×) | 556.3 (1.00×, 100%) | CPU-bound (`0.16×`) |
| **2** | 1,392.9 (1.94×) | 1,140.0 (2.05×, 103%) | CPU-bound (`0.33×`) |
| **4** | 2,781.7 (3.86×) | 2,273.3 (4.09×, 102%) | Approaching crossover |
| **8** | **5,134.4 (7.13×)** | **4,250.2 (7.64×, 96%)** | **Breaks NVMe Roofline (`1.21×`)!** |
| **16** | **8,786.3 (12.21×)** | **7,545.6 (13.57×, 85%)** | **2.16× faster than raw NVMe!** |

![Production HDF5 filter shootout, chunk-size sensitivity, and 1-to-16 core C17 Roofline scaling](../results/figures/fig08_rw_hpc_hdf5_scaling.png)

*(On the synthetic atmospheric volume in `results/forensics/rw_hpc_multicore_time.txt`, 16 threads reach **9,983.3 MB/s encode** and **8,175.0 MB/s decode**—nearly **10 GB/s** in pure scalar C17 with zero assembly intrinsics!)*

---

## 5. Case Study IV — Real-World Image Processing: When JPEG Breaks Science

Human eyes forgive thrown-away high-frequency information; **scientific algorithms do not.** We benchmarked three authentic imaging modalities (`rw04_imaging.csv`) with real downstream CV, biology, and astronomy pipelines:

1. **Natural Photography (`scipy.datasets.face()`, 2.36 MB RGB):** Lossless **`WebP` (`3.00×`)** crushes `PNG` (`1.99×`). For lossy CV, `JPEG Q=75` (`15.99×`) keeps Canny edge detection F1 at **`0.9632`**, while aggressive `JPEG2000 (CR=50×)` collapses Canny edge F1 to **`0.5399`**!
2. **3D Biomedical Fluorescence Microscopy (`skimage.data.cells3d()`, 7.86 MB `uint16` nuclei):** Rescaling 16-bit microscopy to 8-bit `JPEG (Q=20)` achieves `67.69×`, yet blocking artifacts **hallucinate an extra cell (`20 → 21`, `5.0%` count error!)** and drop SSIM to `0.8284`. By contrast, `C17 Lorenzo2D(ε=200)` keeps native 16-bit dynamic range, `55.1 dB` PSNR, **`0.9994` Dice**, and **`0.0%` cell count error**!
3. **NASA Hubble Deep Field (`skimage.data.hubble_deep_field()`, 2.62 MB, `3,102` faint sources detected):**
   * **`JPEG (Q=20)` (`67.97×`):** **Erases 36.3% of all faint galaxies and stars!** (`StarRecall = 0.637`, `StarF1 = 0.763`).
   * **`JPEG (Q=60)` (`27.66×`):** **Still erases 23.9%!** (`StarRecall = 0.761`).
   * **`WebP (Q=80)` (`19.41×`):** Drops `10.3%` of faint sources (`StarRecall = 0.897`) and introduces **`0.489%` integrated flux error**.
   * **`C17 Lorenzo2D(ε=3/255)` (`2.69×`):** Preserves **`98.7%` of all faint sources** (`StarF1 = 0.979`) with just **`0.013%` flux error**!

![Quantitative QoI degradation across natural photography, 3D microscopy, and Hubble Deep Field astronomy](../results/figures/fig09_rw_imaging_qoi.png)

And **here is the picture that should hang in every scientific computing lab.** Zoom into `cells3d` and the `Hubble Deep Field` side-by-side: the bright `8×8` squares in the right-hand error heatmaps are literally where `JPEG` replaced delicate astronomical photons and nuclear boundaries with DCT block averages.

![Side-by-side visual failure-mode forensics on 3D microscopy and Hubble Deep Field](../results/figures/fig10_rw_imaging_crops.png)

---

## 6. Reproducing Every Real-World Result

```bash
# 1. Fetch & SHA-256 verify all open datasets into gitignored data/cache/
python3 scripts/fetch_real_datasets.py

# 2. Build & run multithreaded C17 HPC benchmark + Valgrind/ASan checks
make all && make test && make test-sanitizers
./build/bench_hpc_parallel --sweep --mb=256 --eps=1e-4

# 3. Execute all 4 real-world domain labs + verification suite
python3 python/realworld/01_science_climate_ecg.py
python3 python/realworld/02_ml_transformer_real.py
python3 python/realworld/03_hpc_hdf5_multicore.py
python3 python/realworld/04_image_processing_real.py
python3 tests/test_realworld.py
```

Read the companion **8-page Real-World Case Studies Booklet** ([`book/compression4all_realworld_cases.pdf`](../book/compression4all_realworld_cases.pdf)) or browse both monographs side by side online at [erolrecep.github.io/compression4all](https://erolrecep.github.io/compression4all/).
