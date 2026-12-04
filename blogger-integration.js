/* MT Flix Blogger XML <-> GitHub Pages FFmpeg.wasm Integration Module
 * Exposes window.MTFlixFFmpeg for Blogger Admin Panels & standalone GitHub Pages UI.
 * Uses single-thread @ffmpeg/core inside a Web Worker (no COOP/COEP headers required).
 */
(function (globalScope) {
  'use strict';

  var scriptOriginBase = '';
  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
    scriptOriginBase = document.currentScript.src.replace(/\/[^/]*(\?.*)?$/, '');
  }

  var state = {
    ffmpeg: null,
    loaded: false,
    loading: false,
    processing: false,
    cancelled: false,
    baseUrl: scriptOriginBase || '.',
    blobUrls: [],
    loadedScripts: {}
  };

  function joinUrl(base, rel) {
    var cleanBase = String(base || '.').replace(/\/+$/, '');
    var cleanRel = String(rel || '').replace(/^\/+/, '');
    if (cleanBase === '.' || cleanBase === '') return './' + cleanRel;
    return cleanBase + '/' + cleanRel;
  }

  function isCrossOrigin(urlStr) {
    try {
      var target = new URL(urlStr, globalScope.location.href);
      return target.origin !== globalScope.location.origin;
    } catch (e) {
      return false;
    }
  }

  function loadScriptOnce(url) {
    if (state.loadedScripts[url]) return state.loadedScripts[url];
    state.loadedScripts[url] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = function () {
        delete state.loadedScripts[url];
        reject(new Error('Failed to load required script: ' + url));
      };
      document.head.appendChild(s);
    });
    return state.loadedScripts[url];
  }

  function getConfig() {
    return (
      globalScope.MTFLIX_FFMPEG_CONFIG || {
        limits: {
          warnFileBytes: 250 * 1024 * 1024,
          highRiskBytes: 900 * 1024 * 1024,
          maxFileBytes: 1800 * 1024 * 1024
        },
        hls: { segmentSeconds: 6, preset: 'ultrafast', crf: '23', audioCodec: 'aac' },
        paths: {
          ffmpegJs: 'ffmpeg.js',
          umdWorkerJs: '814.ffmpeg.js',
          esmWorkerJs: 'ffmpeg.worker.js',
          utilJs: 'ffmpeg-util.js',
          coreUmdJs: 'ffmpeg-core.js',
          coreEsmJs: 'ffmpeg-core.esm.js',
          coreWasm: 'ffmpeg-core.wasm',
          jszip: 'vendor/jszip.min.js'
        },
        variants: [
          { id: '360p', label: '360p SD', height: 360, videoBitrate: '800k', maxrate: '856k', bufsize: '1200k', audioBitrate: '96k', bandwidth: 950000 },
          { id: '480p', label: '480p SD', height: 480, videoBitrate: '1400k', maxrate: '1498k', bufsize: '2100k', audioBitrate: '128k', bandwidth: 1600000 },
          { id: '720p', label: '720p HD', height: 720, videoBitrate: '2800k', maxrate: '2996k', bufsize: '4200k', audioBitrate: '128k', bandwidth: 3100000 }
        ]
      }
    );
  }

  function checkEnvironment(file) {
    var cfg = getConfig();
    var warnings = [];
    var errors = [];
    var hasWasm = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
    var hasWorker = typeof Worker === 'function';
    var deviceMemoryGB = typeof navigator !== 'undefined' && navigator.deviceMemory ? Number(navigator.deviceMemory) : null;
    var jsHeapLimitMB = null;

    if (typeof performance !== 'undefined' && performance.memory && performance.memory.jsHeapSizeLimit) {
      jsHeapLimitMB = Math.round(performance.memory.jsHeapSizeLimit / (1024 * 1024));
    }

    if (!hasWasm) errors.push('This browser does not support WebAssembly.');
    if (!hasWorker) errors.push('This browser does not support Web Workers.');

    if (deviceMemoryGB !== null && deviceMemoryGB <= 2) {
      warnings.push('Low device RAM detected (' + deviceMemoryGB + ' GB). Keep files under 150 MB and select 360p/480p.');
    } else if (deviceMemoryGB !== null && deviceMemoryGB <= 4) {
      warnings.push('Device reports ' + deviceMemoryGB + ' GB RAM. Avoid encoding 720p on files over 400 MB.');
    }

    var fileSizeMB = 0;
    var requiresConfirmation = false;
    if (file) {
      fileSizeMB = Number((file.size / (1024 * 1024)).toFixed(2));
      var nameLower = (file.name || '').toLowerCase();
      var validExt = /\.(mp4|m4v|mov)$/i.test(nameLower);
      var validMime = !file.type || /^video\/(mp4|quicktime|x-m4v)/i.test(file.type);
      if (!validExt || !validMime) {
        errors.push('Invalid file type. Select a local MP4 video file (.mp4).');
      }
      if (file.size === 0) {
        errors.push('Selected file is empty (0 bytes).');
      } else if (file.size > cfg.limits.maxFileBytes) {
        errors.push(
          'File size (' +
            fileSizeMB +
            ' MB) exceeds browser 32-bit WebAssembly safety limit (~' +
            Math.round(cfg.limits.maxFileBytes / (1024 * 1024)) +
            ' MB).'
        );
      } else if (file.size >= cfg.limits.highRiskBytes) {
        requiresConfirmation = true;
        warnings.push(
          'Very large video (' +
            fileSizeMB +
            ' MB). Browser FFmpeg.wasm may run out of memory on mobile or 32-bit tabs.'
        );
      } else if (file.size >= cfg.limits.warnFileBytes) {
        requiresConfirmation = true;
        warnings.push(
          'Large video (' +
            fileSizeMB +
            ' MB). Encoding multiple HLS qualities in-browser can take several minutes.'
        );
      }
    }

    return {
      ok: errors.length === 0,
      hasWasm: hasWasm,
      hasWorker: hasWorker,
      deviceMemoryGB: deviceMemoryGB,
      jsHeapLimitMB: jsHeapLimitMB,
      fileSizeMB: fileSizeMB,
      requiresConfirmation: requiresConfirmation,
      warnings: warnings,
      errors: errors
    };
  }

  function probeVideoFile(file) {
    return new Promise(function (resolve, reject) {
      var video = document.createElement('video');
      var objectUrl = URL.createObjectURL(file);
      var settled = false;

      function cleanup() {
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(objectUrl);
      }

      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = function () {
        if (settled) return;
        settled = true;
        var width = video.videoWidth || 0;
        var height = video.videoHeight || 0;
        var duration = isFinite(video.duration) ? video.duration : 0;
        cleanup();
        if (!width || !height) {
          reject(new Error('Could not read video dimensions. File may have an unsupported codec or be corrupted.'));
          return;
        }
        var cfg = getConfig();
        var available = cfg.variants.filter(function (v) {
          return v.height <= height;
        });
        if (available.length === 0) {
          // Source is smaller than 360p; encode at source height without upscaling.
          available = [
            Object.assign({}, cfg.variants[0], {
              id: height + 'p',
              label: height + 'p (Source)',
              height: height
            })
          ];
        }
        resolve({
          width: width,
          height: height,
          duration: duration,
          availableQualities: available
        });
      };
      video.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Browser could not inspect MP4 metadata. Ensure it uses H.264/AAC MP4 framing.'));
      };
      video.src = objectUrl;
    });
  }

  async function init(options) {
    options = options || {};
    var cfg = getConfig();
    if (options.baseUrl) state.baseUrl = options.baseUrl.replace(/\/+$/, '');
    else if (cfg.baseUrl && cfg.baseUrl !== '.') state.baseUrl = cfg.baseUrl.replace(/\/+$/, '');

    var onStatus = typeof options.onStatus === 'function' ? options.onStatus : function () {};
    var onLog = typeof options.onLog === 'function' ? options.onLog : function () {};

    var env = checkEnvironment();
    if (!env.ok) {
      throw new Error(env.errors.join(' '));
    }

    if (state.loaded && state.ffmpeg) {
      return state.ffmpeg;
    }
    if (state.loading) {
      throw new Error('FFmpeg initialization is already in progress.');
    }

    state.loading = true;
    try {
      onStatus('Loading FFmpeg runtime scripts...');
      await loadScriptOnce(joinUrl(state.baseUrl, cfg.paths.ffmpegJs));
      await loadScriptOnce(joinUrl(state.baseUrl, cfg.paths.utilJs));
      await loadScriptOnce(joinUrl(state.baseUrl, cfg.paths.jszip));

      if (!globalScope.FFmpegWASM || !globalScope.FFmpegWASM.FFmpeg) {
        throw new Error('FFmpegWASM global failed to initialize.');
      }

      var FFmpegClass = globalScope.FFmpegWASM.FFmpeg;
      var ffmpeg = new FFmpegClass();
      ffmpeg.on('log', function (ev) {
        if (ev && ev.message) onLog(ev.message);
      });

      var coreUmdUrl = joinUrl(state.baseUrl, cfg.paths.coreUmdJs);
      var coreEsmUrl = joinUrl(state.baseUrl, cfg.paths.coreEsmJs);
      var workerEsmUrl = joinUrl(state.baseUrl, cfg.paths.esmWorkerJs);
      var wasmUrl = joinUrl(state.baseUrl, cfg.paths.coreWasm);

      var crossOrigin = isCrossOrigin(coreUmdUrl);
      onStatus('Downloading & compiling FFmpeg WebAssembly core (~31 MB)...');

      var loadOpts;
      if (crossOrigin && globalScope.FFmpegUtil && typeof globalScope.FFmpegUtil.toBlobURL === 'function') {
        var toBlobURL = globalScope.FFmpegUtil.toBlobURL;
        var workerBlob = await toBlobURL(workerEsmUrl, 'text/javascript');
        var coreEsmBlob = await toBlobURL(coreEsmUrl, 'text/javascript');
        var wasmBlob = await toBlobURL(wasmUrl, 'application/wasm', true, function (p) {
          if (p && p.total > 0) {
            var pct = Math.min(100, Math.round((p.received / p.total) * 100));
            onStatus('Downloading ffmpeg-core.wasm: ' + pct + '%');
          }
        });
        state.blobUrls.push(workerBlob, coreEsmBlob, wasmBlob);
        loadOpts = {
          classWorkerURL: workerBlob,
          coreURL: coreEsmBlob,
          wasmURL: wasmBlob
        };
      } else {
        loadOpts = {
          coreURL: coreUmdUrl,
          wasmURL: wasmUrl
        };
      }

      await ffmpeg.load(loadOpts);
      state.ffmpeg = ffmpeg;
      state.loaded = true;
      onStatus('FFmpeg.wasm ready (single-thread WebAssembly worker).');
      return ffmpeg;
    } finally {
      state.loading = false;
    }
  }

  function generateMasterPlaylist(encodedVariants) {
    var lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
    encodedVariants.forEach(function (v) {
      lines.push(
        '#EXT-X-STREAM-INF:BANDWIDTH=' +
          v.bandwidth +
          ',RESOLUTION=' +
          v.width +
          'x' +
          v.height +
          ',NAME="' +
          v.id +
          '"'
      );
      lines.push(v.id + '/index.m3u8');
    });
    return lines.join('\n') + '\n';
  }

  async function cleanVirtualFs(ffmpeg, workDir) {
    if (!ffmpeg || !ffmpeg.loaded) return;
    try {
      var entries = await ffmpeg.listDir(workDir);
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (entry.name === '.' || entry.name === '..') continue;
        var full = workDir === '/' ? '/' + entry.name : workDir + '/' + entry.name;
        if (entry.isDir) {
          await cleanVirtualFs(ffmpeg, full);
          await ffmpeg.deleteDir(full).catch(function () {});
        } else {
          await ffmpeg.deleteFile(full).catch(function () {});
        }
      }
    } catch (e) {
      // Ignore cleanup errors if worker was already terminated
    }
  }

  async function processVideo(file, options) {
    options = options || {};
    if (state.processing) {
      throw new Error('Another FFmpeg job is already running. Wait or cancel the current job first.');
    }

    var env = checkEnvironment(file);
    if (!env.ok) {
      throw new Error(env.errors.join(' '));
    }

    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : function () {};
    var onLog = typeof options.onLog === 'function' ? options.onLog : function () {};
    var onStatus = typeof options.onStatus === 'function' ? options.onStatus : function () {};

    if (!state.loaded || !state.ffmpeg) {
      await init({ baseUrl: options.baseUrl || state.baseUrl, onStatus: onStatus, onLog: onLog });
    }

    var ffmpeg = state.ffmpeg;
    var cfg = getConfig();
    state.processing = true;
    state.cancelled = false;

    var sourceMeta = options.sourceMeta || (await probeVideoFile(file));
    var requestedIds = Array.isArray(options.qualities) && options.qualities.length
      ? options.qualities
      : sourceMeta.availableQualities.map(function (q) { return q.id; });

    var activeVariants = sourceMeta.availableQualities.filter(function (q) {
      return requestedIds.indexOf(q.id) !== -1;
    });
    if (activeVariants.length === 0) {
      activeVariants = [sourceMeta.availableQualities[0]];
    }

    var jobRoot = '/mtflix_job';
    var inputPath = jobRoot + '/input.mp4';
    var filesMap = new Map();
    var thumbnails = [];
    var progressHandler = null;
    var logHandler = null;

    try {
      await cleanVirtualFs(ffmpeg, jobRoot);
      await ffmpeg.createDir(jobRoot);

      onStatus('Loading MP4 into FFmpeg virtual filesystem...');
      var buffer = await file.arrayBuffer();
      if (state.cancelled) throw new Error('Processing cancelled by admin.');
      await ffmpeg.writeFile(inputPath, new Uint8Array(buffer));
      buffer = null; // Release extra reference

      logHandler = function (ev) {
        if (ev && ev.message) onLog(ev.message);
      };
      ffmpeg.on('log', logHandler);

      var totalSteps = activeVariants.length + (options.generateThumbnails === false ? 0 : 1);
      var completedSteps = 0;

      // Step A: Generate real JPEG thumbnails
      if (options.generateThumbnails !== false) {
        await ffmpeg.createDir(jobRoot + '/thumbs');
        var dur = sourceMeta.duration || 10;
        var seekTimes = [
          Math.max(0.5, Math.min(dur * 0.15, 3)).toFixed(2),
          Math.max(1, Math.min(dur * 0.5, dur - 0.5)).toFixed(2)
        ];

        for (var tIdx = 0; tIdx < seekTimes.length; tIdx++) {
          if (state.cancelled) throw new Error('Processing cancelled by admin.');
          var thumbName = tIdx === 0 ? 'poster.jpg' : 'preview_' + tIdx + '.jpg';
          var thumbFsPath = jobRoot + '/thumbs/' + thumbName;
          onStatus('Extracting thumbnail ' + (tIdx + 1) + ' of ' + seekTimes.length + '...');
          var retThumb = await ffmpeg.exec([
            '-ss', seekTimes[tIdx],
            '-i', inputPath,
            '-frames:v', '1',
            '-vf', 'scale=640:-2',
            '-q:v', '2',
            thumbFsPath
          ]);
          if (state.cancelled) throw new Error('Processing cancelled by admin.');
          if (retThumb === 0) {
            var thumbBytes = await ffmpeg.readFile(thumbFsPath);
            filesMap.set('thumbnails/' + thumbName, thumbBytes);
            thumbnails.push({
              name: thumbName,
              path: 'thumbnails/' + thumbName,
              bytes: thumbBytes,
              timeSec: Number(seekTimes[tIdx])
            });
          }
        }
        completedSteps += 1;
        onProgress({
          overallPercent: Math.round((completedSteps / totalSteps) * 100),
          stepPercent: 100,
          stage: 'thumbnails'
        });
      }

      // Step B: Transcode each requested HLS quality sequentially
      var encodedVariants = [];
      for (var vIdx = 0; vIdx < activeVariants.length; vIdx++) {
        if (state.cancelled) throw new Error('Processing cancelled by admin.');
        var variant = activeVariants[vIdx];
        var outDir = jobRoot + '/' + variant.id;
        await ffmpeg.createDir(outDir);

        onStatus('Encoding ' + variant.id + ' HLS (' + (vIdx + 1) + '/' + activeVariants.length + ')...');

        progressHandler = function (ev) {
          var stepRatio = typeof ev.progress === 'number' && isFinite(ev.progress)
            ? Math.min(1, Math.max(0, ev.progress))
            : 0;
          var overallRatio = (completedSteps + stepRatio) / totalSteps;
          onProgress({
            overallPercent: Math.min(99, Math.round(overallRatio * 100)),
            stepPercent: Math.round(stepRatio * 100),
            stage: variant.id,
            timeUs: ev.time || 0
          });
        };
        ffmpeg.on('progress', progressHandler);

        var exitCode = await ffmpeg.exec([
          '-i', inputPath,
          '-vf', 'scale=-2:' + variant.height,
          '-c:v', 'libx264',
          '-preset', cfg.hls.preset || 'ultrafast',
          '-crf', cfg.hls.crf || '23',
          '-b:v', variant.videoBitrate,
          '-maxrate', variant.maxrate,
          '-bufsize', variant.bufsize,
          '-g', '48',
          '-sc_threshold', '0',
          '-c:a', cfg.hls.audioCodec || 'aac',
          '-b:a', variant.audioBitrate,
          '-ac', '2',
          '-f', 'hls',
          '-hls_time', String(cfg.hls.segmentSeconds || 6),
          '-hls_playlist_type', 'vod',
          '-hls_segment_filename', outDir + '/seg_%03d.ts',
          outDir + '/index.m3u8'
        ]);

        ffmpeg.off('progress', progressHandler);
        progressHandler = null;

        if (state.cancelled) throw new Error('Processing cancelled by admin.');
        if (exitCode !== 0) {
          throw new Error('FFmpeg exited with code ' + exitCode + ' while encoding ' + variant.id);
        }

        var produced = await ffmpeg.listDir(outDir);
        for (var pIdx = 0; pIdx < produced.length; pIdx++) {
          var node = produced[pIdx];
          if (node.isDir || node.name === '.' || node.name === '..') continue;
          var data = await ffmpeg.readFile(outDir + '/' + node.name);
          filesMap.set(variant.id + '/' + node.name, data);
        }

        var scaledWidth = Math.round((sourceMeta.width / sourceMeta.height) * variant.height);
        if (scaledWidth % 2 !== 0) scaledWidth += 1;

        encodedVariants.push({
          id: variant.id,
          width: scaledWidth,
          height: variant.height,
          bandwidth: variant.bandwidth
        });

        completedSteps += 1;
        onProgress({
          overallPercent: Math.round((completedSteps / totalSteps) * 100),
          stepPercent: 100,
          stage: variant.id
        });
      }

      var masterText = generateMasterPlaylist(encodedVariants);
      var encoder = new TextEncoder();
      filesMap.set('master.m3u8', encoder.encode(masterText));

      var metadata = {
        fileName: file.name,
        sourceWidth: sourceMeta.width,
        sourceHeight: sourceMeta.height,
        durationSeconds: Number(sourceMeta.duration.toFixed(2)),
        qualities: encodedVariants.map(function (q) { return q.id; }),
        thumbnails: thumbnails.map(function (t) { return t.path; }),
        generatedAt: new Date().toISOString(),
        engine: 'ffmpeg.wasm-' + cfg.coreMode
      };
      filesMap.set('metadata.json', encoder.encode(JSON.stringify(metadata, null, 2)));

      onProgress({ overallPercent: 100, stepPercent: 100, stage: 'complete' });
      onStatus('HLS encoding completed.');

      return {
        masterPlaylist: masterText,
        files: filesMap,
        thumbnails: thumbnails,
        variants: encodedVariants,
        metadata: metadata,
        createZipBlob: async function (onZipProgress) {
          if (!globalScope.JSZip) {
            await loadScriptOnce(joinUrl(state.baseUrl, cfg.paths.jszip));
          }
          var zip = new globalScope.JSZip();
          filesMap.forEach(function (bytes, relPath) {
            zip.file(relPath, bytes);
          });
          return zip.generateAsync(
            { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } },
            function (meta) {
              if (typeof onZipProgress === 'function') {
                onZipProgress(Math.round(meta.percent));
              }
            }
          );
        }
      };
    } finally {
      if (progressHandler && ffmpeg) ffmpeg.off('progress', progressHandler);
      if (logHandler && ffmpeg) ffmpeg.off('log', logHandler);
      if (!state.cancelled) {
        await cleanVirtualFs(ffmpeg, jobRoot);
      }
      state.processing = false;
    }
  }

  function cancel() {
    if (!state.processing && !state.loading) return;
    state.cancelled = true;
    if (state.ffmpeg) {
      try {
        state.ffmpeg.terminate();
      } catch (e) {}
      state.ffmpeg = null;
      state.loaded = false;
    }
    state.processing = false;
    state.loading = false;
  }

  if (typeof globalScope.addEventListener === 'function') {
    globalScope.addEventListener('beforeunload', function () {
      if (state.processing || state.ffmpeg) {
        cancel();
      }
      state.blobUrls.forEach(function (u) {
        try { URL.revokeObjectURL(u); } catch (e) {}
      });
    });
  }

  globalScope.MTFlixFFmpeg = {
    init: init,
    checkEnvironment: checkEnvironment,
    probeVideoFile: probeVideoFile,
    processVideo: processVideo,
    cancel: cancel,
    generateMasterPlaylist: generateMasterPlaylist,
    isProcessing: function () { return state.processing; },
    isLoaded: function () { return state.loaded; }
  };
})(typeof window !== 'undefined' ? window : self);
