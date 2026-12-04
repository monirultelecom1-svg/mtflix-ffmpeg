(function () {
  'use strict';

  var el = {
    envWasm: document.getElementById('mf-env-wasm'),
    envRam: document.getElementById('mf-env-ram'),
    engStatus: document.getElementById('mf-engine-status'),
    initBtn: document.getElementById('mf-init-btn'),
    dropzone: document.getElementById('mf-dropzone'),
    fileInput: document.getElementById('mf-file-input'),
    fileTitle: document.getElementById('mf-file-title'),
    warnBox: document.getElementById('mf-warn-box'),
    errBox: document.getElementById('mf-err-box'),
    largeWrap: document.getElementById('mf-large-confirm-wrap'),
    largeConfirm: document.getElementById('mf-large-confirm'),
    metaBox: document.getElementById('mf-meta-box'),
    metaName: document.getElementById('mf-meta-name'),
    metaSize: document.getElementById('mf-meta-size'),
    metaRes: document.getElementById('mf-meta-res'),
    metaDur: document.getElementById('mf-meta-dur'),
    qualities: document.getElementById('mf-qualities'),
    startBtn: document.getElementById('mf-start-btn'),
    cancelBtn: document.getElementById('mf-cancel-btn'),
    retryBtn: document.getElementById('mf-retry-btn'),
    progWrap: document.getElementById('mf-progress-wrap'),
    progStage: document.getElementById('mf-progress-stage'),
    progPct: document.getElementById('mf-progress-pct'),
    progFill: document.getElementById('mf-progress-fill'),
    logs: document.getElementById('mf-logs'),
    outputBox: document.getElementById('mf-output-box'),
    previewVideo: document.getElementById('mf-preview-video'),
    previewQuality: document.getElementById('mf-preview-quality'),
    thumbs: document.getElementById('mf-thumbs'),
    masterPre: document.getElementById('mf-master-pre'),
    zipBtn: document.getElementById('mf-zip-btn'),
    snippetPre: document.getElementById('mf-snippet-pre')
  };

  var selectedFile = null;
  var sourceMeta = null;
  var lastResult = null;
  var activeHls = null;
  var previewBlobs = [];
  var requiresConfirm = false;

  function appendLog(line) {
    var div = document.createElement('div');
    div.textContent = line;
    el.logs.appendChild(div);
    while (el.logs.childNodes.length > 220) {
      el.logs.removeChild(el.logs.firstChild);
    }
    el.logs.scrollTop = el.logs.scrollHeight;
  }

  function clearAlerts() {
    el.warnBox.classList.remove('is-open');
    el.warnBox.textContent = '';
    el.errBox.classList.remove('is-open');
    el.errBox.textContent = '';
  }

  function showWarn(msg) {
    el.warnBox.textContent = msg;
    el.warnBox.classList.add('is-open');
  }

  function showError(msg) {
    el.errBox.textContent = msg;
    el.errBox.classList.add('is-open');
  }

  function fmtDuration(sec) {
    if (!isFinite(sec) || sec <= 0) return '0:00';
    var s = Math.floor(sec);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  function revokePreviewBlobs() {
    if (activeHls) {
      activeHls.destroy();
      activeHls = null;
    }
    previewBlobs.forEach(function (u) {
      try { URL.revokeObjectURL(u); } catch (e) {}
    });
    previewBlobs = [];
  }

  function renderEnvironment() {
    var env = window.MTFlixFFmpeg.checkEnvironment();
    if (env.hasWasm && env.hasWorker) {
      el.envWasm.textContent = 'Supported';
      el.envWasm.className = 'mf-stat-val is-ok';
    } else {
      el.envWasm.textContent = 'Unsupported';
      el.envWasm.className = 'mf-stat-val is-err';
      showError(env.errors.join(' '));
    }

    if (env.deviceMemoryGB !== null) {
      el.envRam.textContent = env.deviceMemoryGB + ' GB (browser hint)';
      el.envRam.className = env.deviceMemoryGB <= 2 ? 'mf-stat-val is-warn' : 'mf-stat-val is-ok';
    } else {
      el.envRam.textContent = env.jsHeapLimitMB ? env.jsHeapLimitMB + ' MB JS heap' : 'Not exposed';
    }

    var pageBase = window.location.href.replace(/\/[^/]*(\?.*)?$/, '');
    el.snippetPre.textContent =
      '<script src="' + pageBase + '/blogger-integration.js"><\/script>\n' +
      '<script>\n' +
      '  await MTFlixFFmpeg.init({ baseUrl: "' + pageBase + '" });\n' +
      '  const out = await MTFlixFFmpeg.processVideo(file, {\n' +
      '    qualities: ["360p", "480p", "720p"],\n' +
      '    onProgress: (p) => console.log(p.overallPercent + "%", p.stage)\n' +
      '  });\n' +
      '<\/script>';
  }

  async function handleFileSelect(file) {
    if (!file) return;
    clearAlerts();
    el.retryBtn.style.display = 'none';
    el.largeWrap.style.display = 'none';
    el.largeConfirm.checked = false;
    selectedFile = null;
    sourceMeta = null;
    el.startBtn.disabled = true;

    var env = window.MTFlixFFmpeg.checkEnvironment(file);
    if (!env.ok) {
      showError(env.errors.join(' '));
      return;
    }
    if (env.warnings.length > 0) {
      showWarn(env.warnings.join(' '));
    }
    requiresConfirm = env.requiresConfirmation;
    if (requiresConfirm) {
      el.largeWrap.style.display = 'flex';
    }

    selectedFile = file;
    el.fileTitle.textContent = file.name;
    el.metaName.textContent = file.name;
    el.metaSize.textContent = env.fileSizeMB + ' MB';
    el.metaRes.textContent = 'Inspecting...';
    el.metaDur.textContent = 'Inspecting...';
    el.metaBox.classList.add('is-open');

    try {
      sourceMeta = await window.MTFlixFFmpeg.probeVideoFile(file);
      el.metaRes.textContent = sourceMeta.width + 'x' + sourceMeta.height;
      el.metaDur.textContent = fmtDuration(sourceMeta.duration);

      el.qualities.innerHTML = '';
      sourceMeta.availableQualities.forEach(function (q) {
        var lbl = document.createElement('label');
        lbl.className = 'mf-q-label';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = q.id;
        cb.checked = true;
        lbl.appendChild(cb);
        lbl.appendChild(document.createTextNode(' ' + q.label));
        el.qualities.appendChild(lbl);
      });

      appendLog(
        '[Source] ' +
          file.name +
          ' (' +
          env.fileSizeMB +
          ' MB, ' +
          sourceMeta.width +
          'x' +
          sourceMeta.height +
          ', ' +
          fmtDuration(sourceMeta.duration) +
          ')'
      );
      updateStartButtonState();
    } catch (err) {
      showError(err.message || 'Could not inspect video file.');
    }
  }

  function updateStartButtonState() {
    var ready = Boolean(selectedFile && sourceMeta && !window.MTFlixFFmpeg.isProcessing());
    if (requiresConfirm && !el.largeConfirm.checked) ready = false;
    el.startBtn.disabled = !ready;
  }

  function buildInMemoryHlsPreview(result) {
    revokePreviewBlobs();
    var filesMap = result.files;
    var decoder = new TextDecoder();
    var encoder = new TextEncoder();

    var variantMasterLines = ['#EXTM3U', '#EXT-X-VERSION:3'];
    result.variants.forEach(function (v) {
      var playlistKey = v.id + '/index.m3u8';
      var rawPlaylist = decoder.decode(filesMap.get(playlistKey));
      var rewrittenLines = rawPlaylist.split('\n').map(function (line) {
        var trimmed = line.trim();
        if (!trimmed || trimmed.charAt(0) === '#') return line;
        var segBytes = filesMap.get(v.id + '/' + trimmed);
        if (!segBytes) return line;
        var segUrl = URL.createObjectURL(new Blob([segBytes], { type: 'video/mp2t' }));
        previewBlobs.push(segUrl);
        return segUrl;
      });
      var variantBlobUrl = URL.createObjectURL(
        new Blob([encoder.encode(rewrittenLines.join('\n'))], { type: 'application/vnd.apple.mpegurl' })
      );
      previewBlobs.push(variantBlobUrl);

      variantMasterLines.push(
        '#EXT-X-STREAM-INF:BANDWIDTH=' + v.bandwidth + ',RESOLUTION=' + v.width + 'x' + v.height + ',NAME="' + v.id + '"'
      );
      variantMasterLines.push(variantBlobUrl);
    });

    var masterBlobUrl = URL.createObjectURL(
      new Blob([encoder.encode(variantMasterLines.join('\n'))], { type: 'application/vnd.apple.mpegurl' })
    );
    previewBlobs.push(masterBlobUrl);

    if (window.Hls && window.Hls.isSupported()) {
      activeHls = new window.Hls();
      activeHls.on(window.Hls.Events.MANIFEST_PARSED, function (_, data) {
        el.previewQuality.innerHTML = '<option value="-1">Auto</option>';
        (data.levels || []).forEach(function (lvl, idx) {
          var opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = lvl.height ? lvl.height + 'p' : Math.round(lvl.bitrate / 1000) + ' kbps';
          el.previewQuality.appendChild(opt);
        });
      });
      activeHls.loadSource(masterBlobUrl);
      activeHls.attachMedia(el.previewVideo);
    } else if (el.previewVideo.canPlayType('application/vnd.apple.mpegurl')) {
      el.previewVideo.src = masterBlobUrl;
    }

    el.thumbs.innerHTML = '';
    result.thumbnails.forEach(function (t) {
      var imgUrl = URL.createObjectURL(new Blob([t.bytes], { type: 'image/jpeg' }));
      previewBlobs.push(imgUrl);
      var img = document.createElement('img');
      img.src = imgUrl;
      img.alt = t.name;
      el.thumbs.appendChild(img);
    });

    el.masterPre.textContent = result.masterPlaylist;
    el.outputBox.classList.add('is-open');
  }

  async function runInit() {
    el.initBtn.disabled = true;
    el.engStatus.textContent = 'Initializing...';
    el.engStatus.className = 'mf-stat-val is-warn';
    try {
      await window.MTFlixFFmpeg.init({
        baseUrl: '.',
        onStatus: function (msg) {
          el.engStatus.textContent = msg;
          appendLog('[Init] ' + msg);
        },
        onLog: appendLog
      });
      el.engStatus.textContent = 'Ready (single-thread)';
      el.engStatus.className = 'mf-stat-val is-ok';
    } catch (err) {
      el.engStatus.textContent = 'Init Failed';
      el.engStatus.className = 'mf-stat-val is-err';
      el.initBtn.disabled = false;
      showError(err.message || 'Failed to load FFmpeg.wasm');
    }
  }

  async function startProcessing() {
    if (!selectedFile || !sourceMeta) return;
    clearAlerts();
    el.retryBtn.style.display = 'none';
    el.outputBox.classList.remove('is-open');
    revokePreviewBlobs();

    var checkedQualities = [];
    el.qualities.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
      checkedQualities.push(cb.value);
    });
    if (checkedQualities.length === 0) {
      showError('Select at least one output quality (e.g., 360p).');
      return;
    }

    el.startBtn.disabled = true;
    el.cancelBtn.disabled = false;
    el.initBtn.disabled = true;
    el.progWrap.classList.add('is-open');
    el.progFill.style.width = '0%';
    el.progPct.textContent = '0%';
    el.progStage.textContent = 'Preparing FFmpeg Web Worker...';

    try {
      lastResult = await window.MTFlixFFmpeg.processVideo(selectedFile, {
        baseUrl: '.',
        sourceMeta: sourceMeta,
        qualities: checkedQualities,
        generateThumbnails: true,
        onStatus: function (msg) {
          el.progStage.textContent = msg;
          el.engStatus.textContent = msg;
          el.engStatus.className = 'mf-stat-val is-ok';
          appendLog('[Job] ' + msg);
        },
        onProgress: function (p) {
          el.progFill.style.width = p.overallPercent + '%';
          el.progPct.textContent = p.overallPercent + '%';
          if (p.stage) {
            el.progStage.textContent = 'Encoding stage: ' + p.stage + ' (' + p.stepPercent + '%)';
          }
        },
        onLog: appendLog
      });

      buildInMemoryHlsPreview(lastResult);
    } catch (err) {
      showError(err.message || 'FFmpeg processing failed.');
      el.retryBtn.style.display = 'inline-flex';
      el.engStatus.textContent = 'Stopped / Error';
      el.engStatus.className = 'mf-stat-val is-err';
    } finally {
      el.cancelBtn.disabled = true;
      updateStartButtonState();
    }
  }

  el.initBtn.addEventListener('click', runInit);
  el.fileInput.addEventListener('change', function () {
    if (el.fileInput.files && el.fileInput.files[0]) {
      handleFileSelect(el.fileInput.files[0]);
    }
  });
  el.dropzone.addEventListener('dragover', function (e) {
    e.preventDefault();
    el.dropzone.classList.add('is-dragover');
  });
  el.dropzone.addEventListener('dragleave', function () {
    el.dropzone.classList.remove('is-dragover');
  });
  el.dropzone.addEventListener('drop', function (e) {
    e.preventDefault();
    el.dropzone.classList.remove('is-dragover');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  });
  el.largeConfirm.addEventListener('change', updateStartButtonState);
  el.startBtn.addEventListener('click', startProcessing);
  el.retryBtn.addEventListener('click', startProcessing);
  el.cancelBtn.addEventListener('click', function () {
    window.MTFlixFFmpeg.cancel();
    appendLog('[Job] Cancelled by admin. Web Worker terminated.');
    el.progStage.textContent = 'Cancelled';
    el.engStatus.textContent = 'Cancelled (re-init on next run)';
    el.engStatus.className = 'mf-stat-val is-warn';
    el.cancelBtn.disabled = true;
    el.initBtn.disabled = false;
    el.retryBtn.style.display = 'inline-flex';
    updateStartButtonState();
  });

  el.previewQuality.addEventListener('change', function () {
    if (activeHls) {
      activeHls.currentLevel = parseInt(el.previewQuality.value, 10);
    }
  });

  el.zipBtn.addEventListener('click', async function () {
    if (!lastResult) return;
    el.zipBtn.disabled = true;
    el.zipBtn.textContent = 'Packaging ZIP...';
    try {
      var zipBlob = await lastResult.createZipBlob(function (pct) {
        el.zipBtn.textContent = 'Zipping ' + pct + '%...';
      });
      var url = URL.createObjectURL(zipBlob);
      var a = document.createElement('a');
      a.href = url;
      a.download = (selectedFile.name.replace(/\.[^.]+$/, '') || 'mtflix-hls') + '-hls.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    } finally {
      el.zipBtn.disabled = false;
      el.zipBtn.textContent = 'Download HLS Package (.zip)';
    }
  });

  renderEnvironment();
})();
