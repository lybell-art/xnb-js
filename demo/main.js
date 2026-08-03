console.info("🔍 Starting xnb.js Demo...");
console.debug("📍 Current URL:", window.location.href);
console.debug("📦 Importing xnb.module.js...");

import xnb from '@lijspoop/xnb';

console.debug("✅ xnb.module.js imported successfully");
console.debug("📋 Available exports:", Object.keys(xnb).filter(k => k !== 'default').length);

// ============================================================================
// DOM элементы
// ============================================================================
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const progressSection = document.getElementById('progressSection');
const progressBar = document.getElementById('progressBar');
const progressText = document.getElementById('progressText');
const resultsSection = document.getElementById('resultsSection');
const stats = document.getElementById('stats');
const statTotal = document.getElementById('statTotal');
const statSuccess = document.getElementById('statSuccess');
const statError = document.getElementById('statError');
const statTime = document.getElementById('statTime');
const filesList = document.getElementById('filesList');
const downloadAllBtn = document.getElementById('downloadAllBtn');
const clearBtn = document.getElementById('clearBtn');

// Элементы управления сжатием
const metaFormatRadios = document.querySelectorAll('input[name="metaFormat"]');
const contentOnlyCheckbox = document.getElementById('contentOnly');
const compressionSlider = document.getElementById('compressionLevel');
const compressionValueSpan = document.getElementById('compressionValue');

let settings = {
  metaFormat: 'json',
  contentOnly: true,
  compressionLevel: 4,
};

metaFormatRadios.forEach(radio => {
  radio.addEventListener('change', () => {
    settings.metaFormat = document.querySelector('input[name="metaFormat"]:checked').value;
  });
});

contentOnlyCheckbox.addEventListener('change', () => {
  settings.contentOnly = contentOnlyCheckbox.checked;
});

// Обработчик изменения ползунка
compressionSlider.addEventListener('input', () => {
  settings.compressionLevel = parseInt(compressionSlider.value, 10);
  const descriptions = { 0: '0 (без сжатия)', 9: '9 (максимальное)' };
  compressionValueSpan.textContent = descriptions[settings.compressionLevel] || `${settings.compressionLevel} (${settings.compressionLevel < 4 ? 'минимальное' : 'среднее'})`;
});

console.debug("📋 DOM elements:", {
  dropZone: !!dropZone,
  fileInput: !!fileInput,
  resultsSection: !!resultsSection,
});

// ============================================================================
// Состояние
// ============================================================================
const results = [];

// ============================================================================
// Обработчики событий
// ============================================================================

dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  
  const files = Array.from(e.dataTransfer.files).filter(
    f => f.name.endsWith('.xnb')
  );
  
  console.debug(`📁 Dropped ${files.length} .xnb files`);
  
  if (files.length > 0) {
    await processFiles(files);
  } else {
    alert('Пожалуйста, перетащите .xnb файлы');
  }
});

fileInput.addEventListener('change', async () => {
  const files = Array.from(fileInput.files).filter(
    f => f.name.endsWith('.xnb')
  );
  
  console.debug(`📁 Selected ${files.length} .xnb files`);
  
  if (files.length > 0) {
    await processFiles(files);
  }
  fileInput.value = '';
});

clearBtn.addEventListener('click', () => {
  console.debug("🗑️ Clearing results");
  results.length = 0;
  filesList.innerHTML = '';
  resultsSection.style.display = 'none';
  stats.style.display = 'none';
  downloadAllBtn.style.display = 'none';
});

downloadAllBtn.addEventListener('click', downloadAllAsZip);

// ============================================================================
// Обработка файлов
// ============================================================================
async function processFiles(files) {
  console.debug(`\n🔧 Processing ${files.length} files...`);
  console.time("Total processing");
  
  results.length = 0;
  filesList.innerHTML = '';
  
  progressSection.style.display = 'block';
  resultsSection.style.display = 'block';
  stats.style.display = 'none';
  downloadAllBtn.style.display = 'none';
  
  const total = files.length;
  let processed = 0;
  let successCount = 0;
  let errorCount = 0;
  const startTime = performance.now();
  
  progressText.textContent = `0 / ${total}`;
  progressBar.style.width = '0%';
  
  for (const file of files) {
    console.debug(`\n📄 Processing: ${file.name} (${formatBytes(file.size)})`);
    console.time(`  ${file.name}`);
    
    try {
      const result = await processSingleFile(file);
      results.push({ ...result, success: true });
      successCount++;
      addFileCard(result, true);
      console.debug(`  ✅ Success: ${result.outputType} (${result.parseTime}ms + ${result.convertTime}ms)`);
    } catch (err) {
      errorCount++;
      console.error(`  ❌ Error:`, err);
      results.push({
        fileName: file.name,
        fileSize: file.size,
        error: err.message,
        success: false,
      });
      addFileCard({
        fileName: file.name,
        fileSize: file.size,
        error: err.message,
      }, false);
    }
    
    console.timeEnd(`  ${file.name}`);
    
    processed++;
    const percent = Math.round((processed / total) * 100);
    progressBar.style.width = `${percent}%`;
    progressText.textContent = `${processed} / ${total}`;
  }
  
  const endTime = performance.now();
  const totalTime = Math.round(endTime - startTime);
  
  console.debug(`\n📊 Summary: ${successCount} success, ${errorCount} errors, ${totalTime}ms`);
  console.timeEnd("Total processing");
  
  updateStats(total, successCount, errorCount, totalTime);
  
  if (successCount > 0) {
    downloadAllBtn.style.display = 'inline-flex';
  }
  
  setTimeout(() => {
    progressSection.style.display = 'none';
  }, 1000);
}

async function processSingleFile(file) {
  console.debug(`    Reading file...`);
  const arrayBuffer = await file.arrayBuffer();
  console.debug(`    File read: ${formatBytes(arrayBuffer.byteLength)}`);
  
  console.debug(`    Parsing XNB...`);
  const t0 = performance.now();
  const xnbData = xnb.bufferToXnb(arrayBuffer);
  const parseTime = Math.round(performance.now() - t0);
  console.debug(`    Parsed: contentType=${xnbData.contentType}, readers=${xnbData.readers.length}`);
  
  console.debug(`    Extracting data...`);
  const t1 = performance.now();
  // Передаём уровень сжатия
  
  const blobs = xnb.xnbDataToBlobData(xnbData, {
    yaml: settings.metaFormat === 'yaml',
    json: settings.contentOnly,
    pako: { deflate: { level: settings.compressionLevel } }
  });
  const convertTime = Math.round(performance.now() - t1);
  console.debug(`    Extracted: ${blobs.length} blob(s), type=${blobs[0]?.extension}`);
  
  if (!blobs || blobs.length === 0) {
    throw new Error('Не удалось извлечь данные из XNB');
  }
  
  const mainBlob = blobs[0];
  
  let downloadData;
  let outputSize = 0;
  if (mainBlob.data instanceof Uint8Array) {
    outputSize = mainBlob.data.length;
    downloadData = new Blob([mainBlob.data]);
    console.debug(`    Data: Uint8Array → Blob (${formatBytes(outputSize)})`);
  } else if (mainBlob.data instanceof Blob) {
    outputSize = mainBlob.data.size;
    downloadData = mainBlob.data;
    console.debug(`    Data: Blob (${formatBytes(mainBlob.data.size)})`);
  } else {
    // строка или другой тип
    downloadData = new Blob([mainBlob.data]);
    outputSize = downloadData.size;
    console.debug(`    Data: ${typeof mainBlob.data} → Blob (${formatBytes(outputSize)})`);
  }
  
  const url = URL.createObjectURL(downloadData);
  
  return {
    fileName: file.name,
    fileSize: file.size,
    outputSize: outputSize,
    outputType: mainBlob.extension,
    contentType: xnbData.contentType,
    data: downloadData,
    url,
    parseTime,
    convertTime,
    width: xnbData.content?.export?.width,
    height: xnbData.content?.export?.height,
  };
}

// ============================================================================
// UI функции
// ============================================================================
function addFileCard(result, success) {
  const card = document.createElement('div');
  card.className = `file-item${success ? '' : ' error'}`;
  
  if (success) {
    const icon = getFileIcon(result.outputType);
    const inputSizeStr = formatBytes(result.fileSize);
    const outputSizeStr = formatBytes(result.outputSize);
    const dims = result.width && result.height 
      ? `${result.width}×${result.height} | `
      : '';
    const outputName = getOutputName(result.fileName, result.outputType);
    const metaInfo = settings.contentOnly ? '' : `Метаданные: ${settings.metaFormat.toUpperCase()} | `;
    
    card.innerHTML = `
      ${result.outputType === 'png' ? `
        <div class="file-preview">
          <a href="${result.url}" download="${outputName}">
            <img 
              src="${result.url}" 
              alt="Preview" 
              loading="lazy"
              tabindex="0"
              role="button"
              aria-label="Открыть изображение в полном размере"
              data-full-url="${result.url}"
              data-filename="${outputName}"
              data-dimensions="${result.width || '?'}×${result.height || '?'}"
            >
          </a>
        </div>
      ` : `<div class="file-icon">${icon}</div>`}
      <div class="file-info">
        <div class="file-name">${escapeHtml(result.fileName)}</div>
        <div class="file-meta">
          ${metaInfo}${dims}Тип: ${result.contentType} → ${result.outputType} | 
          Вход: ${inputSizeStr} → Выход: ${outputSizeStr} | 
          Парсинг: ${result.parseTime}мс | 
          Конвертация: ${result.convertTime}мс
        </div>
      </div>
      <div class="file-actions">
        <button class="file-download-btn" data-url="${result.url}" data-filename="${outputName}">
          ⬇️ Скачать
        </button>
      </div>
    `;

    const link = card.querySelector('.file-preview > a');
    if (link) link.onclick = (e) => e.preventDefault();
  } else {
    card.innerHTML = `
      <div class="file-icon">❌</div>
      <div class="file-info">
        <div class="file-name">${escapeHtml(result.fileName)}</div>
        <div class="file-meta">${formatBytes(result.fileSize)}</div>
        <div class="file-error-text">${escapeHtml(result.error)}</div>
      </div>
    `;
  }
  
  filesList.appendChild(card);
  
  // Обработчики для кнопок скачивания
  card.querySelectorAll('.file-download-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      downloadFile(btn.dataset.url, btn.dataset.filename);
    });
  });

  // Обработчики для превью изображений
  card.querySelectorAll('.file-preview img').forEach(img => {
    img.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openImageModal({
        url: img.dataset.fullUrl,
        filename: img.dataset.filename,
        dimensions: img.dataset.dimensions,
      });
    });

    // Поддержка клавиатуры (Enter/Space)
    img.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        openImageModal({
          url: img.dataset.fullUrl,
          filename: img.dataset.filename,
          dimensions: img.dataset.dimensions,
        });
      }
    });
  });
}

// ============================================================================
// Модальное окно для просмотра изображений
// ============================================================================

function openImageModal({ url, filename, dimensions }) {
  if (document.querySelector('.modal-overlay')) {
    return;
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.onclick = (e) => e.preventDefault();

  const image = document.createElement('img');
  image.src = url;
  image.alt = filename;
  image.className = 'modal-image';

  link.appendChild(image);
  
  const closeBtn = document.createElement('button');
  closeBtn.className = 'modal-close-btn';
  closeBtn.innerHTML = '✕';
  closeBtn.setAttribute('aria-label', 'Закрыть');
  
  const info = document.createElement('div');
  info.className = 'modal-info';
  info.textContent = `${filename}${dimensions !== '?×?' ? ` (${dimensions})` : ''}`;
  
  overlay.appendChild(link);
  overlay.appendChild(closeBtn);
  overlay.appendChild(info);
  document.body.appendChild(overlay);
  
  document.body.style.overflow = 'hidden';
  
  const closeModal = () => {
    overlay.classList.add('closing');
    setTimeout(() => {
      overlay.remove();
      document.body.style.overflow = '';
    }, 200);
  };
  
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeModal();
    }
  });
  
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeModal();
  });
  
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      closeModal();
      document.removeEventListener('keydown', handleKeyDown);
    }
  };
  document.addEventListener('keydown', handleKeyDown);
  
  const preload = new Image();
  preload.onload = () => {
    image.src = url;
  };
  preload.src = url;
  
  console.log(`🖼️ Opened full-size preview: ${filename}`);
}

function updateStats(total, success, error, time) {
  stats.style.display = 'flex';
  statTotal.textContent = total;
  statSuccess.textContent = success;
  statError.textContent = error;
  statTime.textContent = `${time}мс`;
}

// ============================================================================
// Вспомогательные функции
// ============================================================================
function getFileIcon(ext) {
  const icons = {
    'png': '🖼️',
    'json': '📋',
    'yaml': '📄',
    'xml': '📰',
    'cso': '⚙️',
    'tbin': '🗺️',
  };
  return icons[ext] || '📎';
}

function getOutputName(fileName, ext) {
  const base = fileName.replace(/\.xnb$/i, '');
  return `${base}.${ext}`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function downloadFile(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function downloadAllAsZip() {
  console.debug("📦 Creating ZIP...");
  
  if (typeof JSZip === 'undefined') {
    console.debug("Loading JSZip...");
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    console.debug("JSZip loaded");
  }
  
  const zip = new JSZip();
  
  for (const result of results) {
    if (result.success && result.data) {
      const filename = getOutputName(result.fileName, result.outputType);
      zip.file(filename, result.data);
      console.debug(`  Added: ${filename}`);
    }
  }
  
  const content = await zip.generateAsync({ type: 'blob' });
  downloadFile(URL.createObjectURL(content), 'xnb-unpacked.zip');
  console.debug("✅ ZIP created");
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

console.info("🚀 Demo ready! Drop .xnb files to unpack.");