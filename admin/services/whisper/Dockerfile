# The published image is compiled on CI machines with AVX-512 (GGML_NATIVE=ON), so on CPUs without it (e.g. a Ryzen 2600)
# it dies loading the model with "illegal instruction", exit 132. This recompiles the server for the CPU that builds it.
# ponytail: an image built here and run on another machine can hit the same crash: rebuild there, or build with
# -DGGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON for one image that picks its code per CPU.
FROM ghcr.io/ggml-org/whisper.cpp:main
RUN apt-get update && apt-get install -y --no-install-recommends g++ && rm -rf /var/lib/apt/lists/*
RUN rm -rf build && cmake -B build -DGGML_NATIVE=ON && cmake --build build -j --config Release --target whisper-server
