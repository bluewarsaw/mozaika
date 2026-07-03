(() => {
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const settingsPanel = document.getElementById('settingsPanel');
  const artisticSlider = document.getElementById('artisticSlider');
  const artisticValue = document.getElementById('artisticValue');
  const previewTag = document.getElementById('previewTag');
  const paletteGrid = document.getElementById('paletteGrid');
  const downloadBtn = document.getElementById('downloadBtn');
  const previewPlaceholder = document.getElementById('previewPlaceholder');
  const outputCanvas = document.getElementById('outputCanvas');
  const sourceCanvas = document.getElementById('sourceCanvas');
  const compareBar = document.getElementById('compareBar');
  const compareToggle = document.getElementById('compareToggle');
  const previewFrame = document.querySelector('.preview__frame');

  let currentPalette = 'natural';
  let sourceImage = null;
  let renderTimeout = null;
  let showingOriginal = false;

  function enableControls() {
    settingsPanel.classList.add('is-active');
    artisticSlider.disabled = false;
    downloadBtn.disabled = false;
    compareBar.hidden = false;
  }

  function loadImage(file) {
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        sourceImage = img;
        fitCanvasToImage(sourceCanvas, img);
        fitCanvasToImage(outputCanvas, img);
        enableControls();
        previewPlaceholder.hidden = true;
        outputCanvas.hidden = false;
        scheduleRender();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function fitCanvasToImage(canvas, img) {
    const maxDim = 1200;
    let w = img.width;
    let h = img.height;

    if (w > maxDim || h > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
  }

  function scheduleRender() {
    clearTimeout(renderTimeout);
    previewFrame.classList.add('processing');
    renderTimeout = setTimeout(() => {
      renderMosaic();
      previewFrame.classList.remove('processing');
    }, 80);
  }

  function renderMosaic() {
    if (!sourceImage) return;

    if (showingOriginal) {
      const ctx = outputCanvas.getContext('2d');
      ctx.drawImage(sourceCanvas, 0, 0);
      return;
    }

    const result = MosaicEngine.render(sourceCanvas, {
      artisticLevel: parseInt(artisticSlider.value, 10),
      paletteName: currentPalette,
    });

    const ctx = outputCanvas.getContext('2d');
    ctx.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
    ctx.drawImage(result, 0, 0);
  }

  function updateArtisticUI() {
    const val = parseInt(artisticSlider.value, 10);
    artisticValue.textContent = val;
    previewTag.textContent = MosaicEngine.getArtisticLabel(val);
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) loadImage(e.target.files[0]);
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('is-dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    if (e.dataTransfer.files[0]) loadImage(e.dataTransfer.files[0]);
  });

  artisticSlider.addEventListener('input', () => {
    updateArtisticUI();
    if (sourceImage) scheduleRender();
  });

  paletteGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.palette-btn');
    if (!btn) return;

    paletteGrid.querySelectorAll('.palette-btn').forEach((b) => {
      b.classList.remove('palette-btn--active');
    });
    btn.classList.add('palette-btn--active');
    currentPalette = btn.dataset.palette;
    if (sourceImage) scheduleRender();
  });

  compareToggle.addEventListener('change', (e) => {
    showingOriginal = e.target.checked;
    renderMosaic();
  });

  downloadBtn.addEventListener('click', () => {
    if (!sourceImage) return;

    if (showingOriginal) {
      showingOriginal = false;
      compareToggle.checked = false;
      renderMosaic();
    }

    const link = document.createElement('a');
    link.download = 'mozaika.png';
    link.href = outputCanvas.toDataURL('image/png');
    link.click();
  });

  updateArtisticUI();
})();
