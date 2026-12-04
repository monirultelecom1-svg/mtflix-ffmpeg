/* MT Flix FFmpeg.wasm — Static GitHub Pages & Blogger Integration Configuration */
(function (globalScope) {
  'use strict';

  var DEFAULT_CONFIG = {
    projectName: 'mtflix-ffmpeg',
    // Single-threaded @ffmpeg/core avoids SharedArrayBuffer & COOP/COEP headers,
    // allowing execution on GitHub Pages and Blogger XML without custom HTTP headers.
    coreMode: 'single-thread',
    ffmpegVersion: '0.12.15',
    coreVersion: '0.12.10',
    // Base URL defaults to '.' on GitHub Pages; override with your full GitHub Pages URL
    // (e.g. 'https://username.github.io/mtflix-ffmpeg') when calling from Blogger.
    baseUrl: '.',
    paths: {
      ffmpegJs: 'ffmpeg.js',
      umdWorkerJs: '814.ffmpeg.js',
      esmWorkerJs: 'ffmpeg.worker.js',
      utilJs: 'ffmpeg-util.js',
      coreUmdJs: 'ffmpeg-core.js',
      coreEsmJs: 'ffmpeg-core.esm.js',
      coreWasm: 'ffmpeg-core.wasm',
      jszip: 'vendor/jszip.min.js',
      hlsjs: 'vendor/hls.min.js'
    },
    limits: {
      warnFileBytes: 250 * 1024 * 1024, // 250 MB warning threshold
      highRiskBytes: 900 * 1024 * 1024, // 900 MB 32-bit WASM heap risk warning
      maxFileBytes: 1800 * 1024 * 1024 // 1.8 GB hard browser safety cap
    },
    hls: {
      segmentSeconds: 6,
      preset: 'ultrafast',
      crf: '23',
      audioCodec: 'aac'
    },
    variants: [
      {
        id: '360p',
        label: '360p SD',
        height: 360,
        videoBitrate: '800k',
        maxrate: '856k',
        bufsize: '1200k',
        audioBitrate: '96k',
        bandwidth: 950000
      },
      {
        id: '480p',
        label: '480p SD',
        height: 480,
        videoBitrate: '1400k',
        maxrate: '1498k',
        bufsize: '2100k',
        audioBitrate: '128k',
        bandwidth: 1600000
      },
      {
        id: '720p',
        label: '720p HD',
        height: 720,
        videoBitrate: '2800k',
        maxrate: '2996k',
        bufsize: '4200k',
        audioBitrate: '128k',
        bandwidth: 3100000
      }
    ]
  };

  globalScope.MTFLIX_FFMPEG_CONFIG = Object.assign(
    {},
    DEFAULT_CONFIG,
    globalScope.MTFLIX_FFMPEG_CONFIG || {}
  );
})(typeof window !== 'undefined' ? window : self);
